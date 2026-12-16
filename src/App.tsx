import { providers, emailOptions, notice } from './access';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Membership = {
  user_id: string;
  role: 'admin' | 'member';
  status: 'active';
  created_at: string;
};

type Access =
  | { state: 'loading' }
  | { state: 'guest' }
  | { state: 'error'; message: string }
  | { state: 'member'; user: User; membership: Membership }
  | { state: 'registered'; user: User };

function authError(code?: string): string {
  if (code === 'otp_expired') return '验证码无效或已过期，请重新获取。';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return '请求过于频繁，请稍后再试。';
  }
  if (code === 'signup_disabled' || code === 'user_not_found' || code === 'otp_disabled') {
    return '邮箱注册服务暂时不可用，请稍后再试。';
  }
  return '暂时无法完成请求，请稍后重试。';
}

const socialProviders = providers(import.meta.env.VITE_GOOGLE_AUTH_ENABLED, import.meta.env.VITE_GITHUB_AUTH_ENABLED);
const applicationsEnabled = import.meta.env.VITE_VJ_APPLICATIONS_ENABLED === 'true';
const identityLinkingEnabled = import.meta.env.VITE_IDENTITY_LINKING_ENABLED === 'true';

function SignIn() {
  const [socialError, setSocialError] = useState('');
  async function signInSocial(provider: 'google' | 'github') {
    if (!supabase) return;
    setSocialError('');
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider, options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) setSocialError('此登录方式暂时无法使用，请使用邮箱验证码登录。');
    } catch {
      setSocialError('连接第三方登录失败，请稍后重试。');
    }
  }
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryAt, setRetryAt] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const codeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!retryAt) return;
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [retryAt]);

  useEffect(() => {
    if (sentTo) codeInput.current?.focus();
  }, [sentTo]);

  async function sendCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy || secondsLeft > 0 || !supabase) return;
    const address = (sentTo || email).trim().toLowerCase();
    setError('');
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: address,
        options: emailOptions(window.location.origin),
      });
      if (error) {
        setError(authError(error.code));
        return;
      }
      setSentTo(address);
      setToken('');
      setRetryAt(Date.now() + 60_000);
      codeInput.current?.focus();
    } catch {
      setError('网络连接失败，请检查连接后重试。');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !supabase) return;
    setError('');
    setBusy(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: sentTo,
        token,
        type: 'email',
      });
      if (error) setError(authError(error.code));
    } catch {
      setError('网络连接失败，请检查连接后重试。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="eyebrow">VIRTURA ID <span>/</span> 账号登录</p>
      <h1>{sentTo ? '查看你的邮箱。' : socialProviders.length > 0 ? '进入纬图空间。' : '注册或登录。'}</h1>
      <p className="intro">
        {sentTo
          ? <>输入发送至 <strong>{sentTo}</strong> 的六位验证码。</>
          : '输入邮箱即可继续。首次验证后自动创建 VIRTURA ID，已有账号会直接登录。'}
      </p>

      {socialProviders.length > 0 && !sentTo && (
        <div className="social-auth" aria-label="其他登录方式">
          <p className="field-help">首次使用第三方登录也会创建个人账号。</p>
          <div className="social-actions">
            {socialProviders.map((provider) => (
              <button key={provider} type="button" className="social-button"
                onClick={() => void signInSocial(provider)}>
                通过 {provider === 'google' ? 'Google' : 'GitHub'} 继续
              </button>
            ))}
          </div>
          {socialError && <p role="alert" className="error">{socialError}</p>}
        </div>
      )}
      {sentTo ? (
        <form onSubmit={verifyCode} className="auth-form">
          <label htmlFor="otp">六位验证码</label>
          <div className="input-row">
            <input
              ref={codeInput}
              id="otp"
              name="otp"
              className="otp-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              minLength={6}
              maxLength={6}
              value={token}
              onChange={(event) => setToken(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              aria-describedby={error ? 'auth-error' : 'code-help'}
              aria-invalid={Boolean(error)}
              disabled={busy}
              required
            />
            <button className="primary" type="submit" disabled={busy || token.length !== 6}>
              {busy ? '正在验证…' : '验证并登录'}<span aria-hidden="true">↗</span>
            </button>
          </div>
          <p className="field-help" id="code-help">请以最新一封邮件为准，也请检查垃圾邮件文件夹。</p>
          {error && <p id="auth-error" className="error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="text-button" disabled={busy} onClick={() => {
              setSentTo('');
              setToken('');
              setError('');
            }}>更换邮箱</button>
            <button type="button" className="text-button" disabled={busy || secondsLeft > 0} onClick={() => void sendCode()}>
              {secondsLeft > 0 ? `${secondsLeft} 秒后可重发` : '重新发送验证码'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={sendCode} className="auth-form">
          <label htmlFor="email">邮箱</label>
          <div className="input-row">
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              aria-describedby={error ? 'auth-error' : 'email-help'}
              aria-invalid={Boolean(error)}
              disabled={busy}
              maxLength={254}
              required
            />
            <button className="primary" type="submit" disabled={busy || secondsLeft > 0}>
              {busy ? '正在发送…' : secondsLeft > 0 ? `${secondsLeft} 秒后可重发` : '获取验证码'}<span aria-hidden="true">↗</span>
            </button>
          </div>
          <p id="email-help" className="field-help">无需邀请。邮箱用来验证身份，注册成功后可在个人面板查看通知。</p>
          {error && <p id="auth-error" className="error" role="alert">{error}</p>}
        </form>
      )}

    </>
  );
}

function Activity({user}: {user: User}) {
  const [receiptError, setReceiptError] = useState(false);
  useEffect(() => {
    if (!supabase || import.meta.env.VITE_REGISTRATION_RECEIPT_ENABLED !== 'true') return;
    const age = Date.now() - Date.parse(user.created_at);
    if (age < 0 || age > 3600000 || !user.email_confirmed_at) return;
    let active = true;
    void supabase.functions.invoke('registration-receipt', {body:{}}).then(({error}) => {
      if (active && error) setReceiptError(true);
    }).catch(() => { if (active) setReceiptError(true); });
    return () => { active = false; };
  }, [user.id, user.created_at, user.email_confirmed_at]);
  const [application, setApplication] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!applicationsEnabled || !supabase) return;
    let mounted = true;
    void supabase.from('vj_applications').select('status').eq('user_id',user.id)
      .maybeSingle().then(({data,error}) => {
        if (mounted) setApplication(error ? 'error' : data?.status ?? 'empty');
      });
    return () => { mounted = false; };
  }, [user.id]);
  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || saving || application !== 'empty') return;
    const data = new FormData(event.currentTarget);
    const portfolio = String(data.get('portfolio') || '').trim();
    const goals = String(data.get('goals') || '').trim();
    if (!/^https:\/\/[^\s]+$/i.test(portfolio) || !goals) {
      setMessage('请提供 https 作品链接和练习目标。'); return;
    }
    setSaving(true); setMessage('');
    try {
      const { error } = await supabase.from('vj_applications')
        .insert({user_id: user.id, portfolio, goals});
      if (!error) setApplication('submitted');
      else if (error.code === '23505') setApplication('duplicate');
      else setMessage('报名没有保存，请稍后重试。');
    } catch { setMessage('网络异常，请刷新面板确认报名状态。'); }
    finally { setSaving(false); }
  }
  const labels: Record<string,string> = {
    submitted: '已提交，等待团队审核', reviewing: '审核中', invited: '已通过初审，请留意场次通知',
    declined: '本轮暂未通过', withdrawn: '已撤回', duplicate: '已提交过，请刷新查看最新状态',
    error: '暂时无法读取报名状态，请稍后重试', '': '正在读取报名记录…'
  };
  return <section className="account-links" aria-label="通知与活动">
    <h2>我的通知</h2>
    <p className="field-help" role="status">{notice(user.created_at)}</p>
    {receiptError && <p role="status">注册已完成。邮件回执暂时无法确认。</p>}
    <h2>VJ Driver License</h2>
    {!applicationsEnabled ? <p className="field-help">内测报名独立开放。<a href="https://virtura.space/#license">查看参与流程 ↗</a></p> :
      application === 'empty' ? <form className="apply-form" onSubmit={apply}>
        <label>作品链接<input name="portfolio" type="url" placeholder="https://" maxLength={500} required /></label>
        <label>个人分工和练习目标<textarea name="goals" required maxLength={1000} /></label>
        <p>材料仅供本次审核。报名不会自动获得证书或团队权限。</p>
        <button type="submit" className="primary" disabled={saving}>{saving?'保存中…':'提交内测申请'}</button>
      </form> : <p role="status">{labels[application] || '状态待核对'}</p>}
    {message && <p role="alert" className="error">{message}</p>}
  </section>;
}

function RegisteredPanel({ user }: { user: User }) {
  const [message, setMessage] = useState('');
  return <>
    <p className="eyebrow">VIRTURA ID <span>/</span> ACCOUNT</p>
    <h1>个人面板</h1>
    <section className="identity-panel"><div className="identity-top">个人账号 · 已登录</div>
      <p className="member-email">{user.email || '已验证的第三方账号'}</p></section>
    <Activity key={user.id} user={user} />
    <div className="form-actions">
      <a href="https://virtura.space/#work">浏览项目</a>
      <button className="text-button" type="button" onClick={async () => {
        try { const {error} = await supabase!.auth.signOut({scope:'local'}); if(error) throw error; }
        catch { setMessage('退出失败，请重试。'); }
      }}>退出登录</button>
    </div>{message && <p role="alert">{message}</p>}
  </>;
}

function MemberPanel({ access }: { access: Extract<Access, { state: 'member' }> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [identities, setIdentities] = useState<string[]>([]);
  const [identityError, setIdentityError] = useState('');
  useEffect(() => {
    if (!supabase || socialProviders.length === 0 || !identityLinkingEnabled) return;
    void supabase.auth.getUserIdentities().then(({data,error}) => {
      if (error) setIdentityError('暂时无法读取关联的登录方式。');
      else setIdentities(data.identities.map((identity) => identity.provider));
    });
  }, []);
  async function linkProvider(provider: 'google' | 'github') {
    if (!supabase) return;
    setIdentityError('');
    const {error} = await supabase.auth.linkIdentity({provider, options: {
      redirectTo: `${window.location.origin}/auth/callback`,
    }});
    if (error) setIdentityError('此登录方式暂时无法关联，请检查账户和授权配置。');
  }

  async function signOut() {
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) setError('退出失败，请重试。');
    } catch {
      setError('网络连接失败，请重试退出。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="eyebrow">VIRTURA ID <span>/</span> 个人面板</p>
      <h1>欢迎进入，纬图空间。</h1>
      <p className="intro">你的身份已验证，团队权限已生效。</p>
      <section className="identity-panel" aria-label="账号信息">
        <div className="identity-top"><span>VIRTURA ID</span><span className="access-label">团队成员</span></div>
        <p className="member-email">{access.user.email}</p>
        <dl>
          <div><dt>身份</dt><dd>{access.membership.role === 'admin' ? '管理员' : '团队成员'}</dd></div>
          <div><dt>加入日期</dt><dd>{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium' }).format(new Date(access.membership.created_at))}</dd></div>
        </dl>
        <p className="member-id">{access.membership.user_id}</p>
      </section>
      <p className="field-help">体验内容将按测试进度陆续开放。</p>
      <Activity key={access.user.id} user={access.user} />
      {socialProviders.length > 0 && identityLinkingEnabled && (
        <section className="account-links" aria-label="关联登录方式">
          <h2>账号安全与登录方式</h2>
          <p className="field-help">已关联：{identities.length ? identities.join('、') : '正在确认'}</p>
          <div className="social-actions">
            {socialProviders.filter((provider) => !identities.includes(provider)).map((provider) => (
              <button className="social-button" key={provider} type="button"
                onClick={() => void linkProvider(provider)}>
                绑定 {provider === 'google' ? 'Google' : 'GitHub'}
              </button>
            ))}
          </div>
          {identityError && <p className="error" role="alert">{identityError}</p>}
        </section>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="form-actions member-actions">
        <a href="https://virtura.space">浏览公开内容 <span aria-hidden="true">↗</span></a>
        <button type="button" className="text-button" onClick={() => void signOut()} disabled={busy}>{busy ? '正在退出…' : '退出登录'}</button>
      </div>
    </>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [callbackError, setCallbackError] = useState('');
  const [initialized, setInitialized] = useState(false);
  const [access, setAccess] = useState<Access>({ state: 'loading' });

  useEffect(() => {
    const client = supabase;
    if (!client) {
      setAccess({ state: 'error', message: '登录服务尚未配置，请联系团队。' });
      return;
    }
    let cancelled = false;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (cancelled) return;
      if (nextSession) setAccess(old => ('user' in old && old.user.id !== nextSession.user.id) ? {state:'loading'} : old);
      else setAccess({state:'guest'});
      setSession(nextSession);
    });

    async function initialize() {
      try {
        const url = new URL(window.location.href);
        if (url.pathname === '/auth/callback' && (url.searchParams.has('error') || url.hash.includes('error='))) {
          window.history.replaceState(null, '', '/sign-in');
          throw new Error('授权未完成');
        }
        const hash = url.searchParams.get('token_hash');
        const type = url.searchParams.get('type');
        if (hash) {
          window.history.replaceState(null, '', window.location.pathname);
          if (type !== 'email' && type !== 'invite' && type !== 'magiclink' && type !== 'signup') {
            throw new Error('验证链接无效，请使用邮箱验证码登录。');
          }
          const { error } = await client!.auth.verifyOtp({ token_hash: hash, type });
          if (error) throw new Error('验证链接已失效，请使用邮箱验证码登录。');
        }
        const { data, error } = await client!.auth.getSession();
        if (error) throw error;
        if (!cancelled) {
          setSession(data.session);
          setInitialized(true);
        }
      } catch {
        if (!cancelled) {
          setCallbackError('验证或授权未完成，请重新登录。');
          setSession(null);
          setInitialized(true);
          setAccess({ state: 'guest' });
        }
      }
    }
    void initialize();
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!initialized) return;
    if (!session) {
      setAccess({ state: 'guest' });
      document.title = 'VIRTURA ID · 注册与登录';
      window.history.replaceState(null, '', '/sign-in');
      return;
    }
    let cancelled = false;
    setAccess({ state: 'loading' });

    async function loadMembership() {
      try {
        const { data: { user }, error: userError } = await supabase!.auth.getUser();
        if (cancelled) return;
        if (userError || !user) {
          await supabase!.auth.signOut({ scope: 'local' });
          return;
        }
        const { data, error } = await supabase!
          .from('virtura_memberships')
          .select('user_id, role, status, created_at')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .maybeSingle();
        if (cancelled) return;
        if (error) throw error;
        if (!data) {
          setAccess({state:'registered',user});
          document.title = 'VIRTURA ID · 个人面板';
          window.history.replaceState(null, '', '/id');
          return;
        }
        setAccess({ state: 'member', user, membership: data as Membership });
        document.title = 'VIRTURA ID · 个人面板';
        window.history.replaceState(null, '', '/id');
      } catch {
        if (!cancelled) {
          setAccess({ state: 'error', message: '暂时无法读取账号权限，请重试。' });
        }
      }
    }
    void loadMembership();
    return () => { cancelled = true; };
  }, [initialized, session]);


  return (
    <div className="site-shell">
      <a className="skip-link" href="#main">跳至登录</a>
      <header className="site-header">
        <a className="wordmark" href="https://virtura.space">VIRTURA SPACE</a>
        <span>{access.state === 'member' || access.state === 'registered' ? 'VIRTURA ID' : '注册与登录'}</span>
      </header>
      <main id="main" className="access-layout">
        <section className="access-main" aria-busy={access.state === 'loading'}>
          {access.state === 'guest' && <>{callbackError && <p role="alert">{callbackError}</p>}<SignIn /></>}
          {access.state === 'member' && <MemberPanel access={access} />}
          {access.state === 'registered' && <RegisteredPanel key={access.user.id} user={access.user} />}
          {access.state === 'loading' && <><p className="eyebrow">VIRTURA ID</p><h1>正在读取账号…</h1><p className="intro" role="status">正在核验账号与权限。</p></>}
          {access.state === 'error' && <>
            <p className="eyebrow">VIRTURA ID</p>
            <h1>暂时无法登录。</h1>
            <p className="intro" role="alert">{access.message}</p>
            {supabase && <div className="form-actions"><button className="text-button" type="button" onClick={() => window.location.reload()}>重新读取</button><button className="text-button" type="button" onClick={() => void supabase?.auth.signOut({ scope: 'local' })}>返回登录</button></div>}
          </>}
        </section>
        <aside className="access-aside" aria-label="登录说明">
          <h2>你的 VIRTURA ID</h2>
          <p>一个 VIRTURA ID，连接纬图空间里的参与。</p>
          <div className="aside-row"><span>登录方式</span><span>邮箱验证码{socialProviders.includes('google')?' / Google':''}{socialProviders.includes('github')?' / GitHub':''}</span></div>
          <div className="aside-row"><span>账号注册</span><span>公开，无需邀请</span></div>
          <p className="aside-note">注册完成后即可查看个人面板。VJ 活动需要单独报名，团队成员与管理员权限由团队授权。</p>
        </aside>
      </main>
      <footer className="site-footer"><span>© {new Date().getFullYear()} VIRTURA</span><a href="https://virtura.space">返回纬图空间 <span aria-hidden="true">↗</span></a></footer>
    </div>
  );
}
