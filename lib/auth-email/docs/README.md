# 网站认证配置边界

```text
lib/auth-email/
├── config.cjs       白名单公开开关、已验真 JWT 的缓存到期上界
├── templates.cjs    四份固定版本模板只读路由，SHA-256 漂移时拒绝
└── docs/
    ├── README.md   本说明
    ├── website.env.example   网站开关与四项签核
    ├── auth-smtp.env.example Auth 专用 SMTP 参数，无实值
    └── auth-compose.override.example.yml 现有 Compose 安全参数候选
```

server.js 消费配置；默认关闭，isolated 仅 loopback，production 要求四项人工签核声明。声明不验证邮箱归属、Auth 参数、反代或 RLS，也不拦截直接 Auth 请求。禁止以开启网站开关替代生产审计。JWT payload 只用于缩短缓存，不取代 Auth /user 验真，不保证 global 后瞬时失效。

SMTP 选 587/STARTTLS；Auth 当前客户端的 TLS 升级/证书校验与真实 Resend 连通尚未验证，不得仅凭端口配置宣布加密投递成功。供应商参数来源：[Resend SMTP 文档](https://resend.com/docs/send-with-smtp)。通知/验证码与 REQ-226 REST 共享同账号额度，独立 Key 只隔离凭据；预算保留给关键认证与安全提醒，耗尽先暂停非关键业务邮件，不降低 Auth 安全参数。

固定模板路径为 `/auth-email/req227-v1/{confirmation,reauthentication,recovery,password-changed-notification}.html`。本轮未部署，生产 Auth 可达性/回退/缓存必须发布前再验；HTML 指纹变化即 503，版本发布后不得替换原内容，改文案须新版本并保留旧版本路由/资源作为回退。
