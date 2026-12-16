export type Provider = 'google' | 'github';

export function providers(google?: string, github?: string): Provider[] {
  const enabled: Provider[] = [];
  if (google === 'true') enabled.push('google');
  if (github === 'true') enabled.push('github');
  return enabled;
}

export function emailOptions(origin: string) {
  return { shouldCreateUser: true, emailRedirectTo: new URL('/auth/callback', origin).href };
}

export function notice(createdAt: string) {
  return '注册成功 · ' + new Intl.DateTimeFormat('zh-CN', {dateStyle:'medium'}).format(new Date(createdAt)) +
    ' 已创建 VIRTURA ID。你可以随时回来查看活动和报名进度。';
}
