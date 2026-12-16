# VIRTURA ID 公开注册

2026-12-16 · WEB-03 / 04 / 08。以下是部署候选。旧的受邀限制与自动加入候补逻辑已从这个版本移除。现有成员、邀请和历史申请不作覆盖。官网与身份预览仍是两个部署。

- 同一邮箱入口执行 signInWithOtp。新用户完成验证后建立 ID，已注册用户登录原账号。个人面板根据已验证账号的 created_at 展示注册确认通知，刷新仍可查。验证码只用于验证。独立注册回执默认关闭。
- 在 Supabase Auth 检查开放注册、邮箱验证、六位 OTP、频率限制、外部 SMTP 和发件域名。确认注册与登录两种邮件模板都显示 {{ .Token }}。用团队外的全新邮箱和旧账号各验证一次，检查失效、重发、退出、换号。不要用成员邮箱收信成功代替外部收信测试。
- 在 Google Auth Platform 中选择 Web 应用。名称 VIRTURA ID。站点来源 https://virtura-space-preview.pages.dev 。已确定的 Google 授权重定向为 https://cqevzwttlvqzgqztmwcy.supabase.co/auth/v1/callback 。Supabase 的返回地址单独允许 https://virtura-space-preview.pages.dev/auth/callback 。只在身份应用迁入正式域名时补相应的来源和精确回调。使用基本身份与邮箱范围。
- Client Secret 仅存 Supabase 的 Google Provider 配置。前端只有 publishable key。Google 与 GitHub 分别用 VITE_GOOGLE_AUTH_ENABLED 和 VITE_GITHUB_AUTH_ENABLED 控制。默认均关。隔离预览先验证授权成功、取消、跨账号、账号关联关闭和新用户权限，再开放相应服务。不要将真实密钥放入 Git 或聊天。
- 登录不自动授予成员资格、报名或发证。需要在线报名时先执行增量迁移 vj_applications 和权限测试，再在预览设 VITE_VJ_APPLICATIONS_ENABLED=true。只有显式提交作品链接和目标后才写入。默认使用官网邮件申请入口。线上与邮件申请不要重复算人。
- npm ci / npm run check / npm test / npm run build。部署沿用现有 virtura-space-preview 项目，不改正式域名。检查成功后再将官网 SITE.registrationReady 设置为 true 并重新生成公开页。失败则退回上一预览部署，保留新账号和申请。

[邮箱验证](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [邮件投递](https://supabase.com/docs/guides/auth/auth-smtp) · [Google 接入](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)


## 注册确认邮件

邮件回执沿用 closed-test 的 Resend 适配方式，独立函数 registration-receipt 不改变原有申请逻辑。上线前核实 EMAIL_FROM 发件域名、EMAIL_API_KEY 配置及发信额度。只有在检查完成后才部署此函数、设置服务端 VIRTURA_CONFIRMATION_ENABLED=true 和预览端 VITE_REGISTRATION_RECEIPT_ENABLED=true。函数在服务端拿当前会话向 Auth 验证用户，只给已验证的新账号本人发送注册确认。有效期为账号建立后一小时，使用账号级幂等键。发送故障不撤销注册。若暂未启用，保留站内通知。SMTP 验证码和这份独立回执是两条链路。禁止以公开表单参数作为收件地址。
