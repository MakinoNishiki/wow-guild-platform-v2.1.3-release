# 四份原生Auth邮件模板

```text
auth-email/
├── manifest.json                    版本、品牌、OTP合同、独立槽位与主题
├── templates/
│   ├── confirmation.html            注册确认，原生Token
│   ├── reauthentication.html        改密重新认证，原生Token
│   ├── recovery.html                找回密码，原生Token
│   └── password-changed-notification.html 事后安全提醒，无Token
└── docs/README.md                   配置、预览和版本边界
```

发件人为魔兽管家<noreply@ddctl.com>，由Auth SMTP配置。前三模板6位/10分钟，60秒同类冷却由Auth执行；第四模板是事后提醒，不证明请求者已做reauth，也不保证实际查收。无metadata插值、外链字体/图片、携密链接或真实收件人，只有已核对Token变量。

槽位及GOTRUE映射见当前Change operations。本地capture提供只读URL，已随323核心合同验证原生渲染，不是生产托管。生产使用固定版本URL并保存四HTML/manifest SHA-256，发布不可原地覆盖；当前req227-v1仅本机候选，尚未生产发布/真实SMTP验收。修改任一内容先更新候选清单，获准发布后固定新版本。

直接打开HTML可看布局，Token占位符是模板源码；准备323原生合同已经在受限独立栈通过，SMTP仅本地捕获。2026-12-06主站新增清单四文件固定路由 `/auth-email/req227-v1/`，SHA不符503，不公开源码目录；尚未发布到生产/Auth真实URL。发布后不覆盖原版本，后续新版本须保留旧URL可回退。无真实发信，不修改公共REST邮件模块默认DDCTL。
