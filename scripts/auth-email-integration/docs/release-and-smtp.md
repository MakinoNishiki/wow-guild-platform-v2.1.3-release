# 真实SMTP与生产切换操作方案

2026-12-06最终运营裁定：REQ-226正式验收并授权归档；REQ-227认证SMTP基础链路验收通过，第3封及公共邮件Delivered已人工补证。接受4/7简化方案，不再隔离补发。47历史账号默认正常邮箱、原数据全部保留；邮箱归属未知和潜在接管风险由运营接受，不伪称已核验。其余真实完整流程转受控上线联调；生产入口/配置/权限/限流/共享额度仍须闭合。本段覆盖下文旧阶段待验/待专项归属要求，不授权生产修改、Git提交推送或部署。

最新SMTP联调入口为[独立7封操作单](../../auth-email-live/docs/runbook.md)：本轮Auth6+公共模块1，共7封，465隐式TLS，新DB/Auth/operator与投递网络；实际建栈/发信尚待明确授权。下文原6封仅指Auth部分，587示例和未就绪状态为前阶段候选，不得直接改旧internal捕获栈或用于生产。生产587的强制TLS/不降级保证尚未闭合，不能由本轮465结果推定。

当前禁止真实发信、修改生产或部署。本单是待授权操作，不是已执行验收。网站REST邮件模块继续REQ-226；Auth独立配置SMTP和四模板，共享Resend账号额度，单独Key不能视为独立额度。

## SMTP联调准备

沿用[Auth环境示例](../../../lib/auth-email/docs/auth-smtp.env.example)、[Compose映射](../../../lib/auth-email/docs/auth-compose.override.example.yml)和[网站开关示例](../../../lib/auth-email/docs/website.env.example)。发件人为魔兽管家<noreply@ddctl.com>；SMTP=smtp.resend.com:587、STARTTLS、用户名resend，密码由操作者私下注入Resend Key。网站.env中的REST API Key不会自动配置Auth SMTP；不打印docker compose config、完整inspect/env，不把秘密放命令参数或聊天。

本轮原生增量与安全联测已取得隔离证据，可以进入受控SMTP联调的准备/审批；仍须单独批准指定自有邮箱、时间窗口、最多6封以及是否允许重发：注册确认1、近期改密通知1、旧会话reauth+通知2、recovery+通知2。6封不是已有免费额度保证；先在Resend控制台核实实际每日/月度剩余额度、瞬时频控及业务公共邮件消耗，预留安全通知预算。超预算停止，不自动重发。真实账号枚举防护、垃圾箱/延迟和退信仍需验收。

当前internal捕获栈禁止外网，**不能直接塞入真实Key或改compose复用**。真实SMTP须另行提供并批准独立SMTP联调profile：独立Auth/DB、仅指定测试收件人、可控SMTP出站与严格清理，不连接生产Auth/数据库。不引入队列/平台。该profile和发信授权当前均未就绪，不提供虚构的--smtp执行选项。

非发信TLS探测可由操作者在获准联网的主机执行，核验证书/STARTTLS后只QUIT，不AUTH/MAIL/DATA：

```bash
printf 'QUIT\r\n' | openssl s_client -starttls smtp \
  -connect smtp.resend.com:587 -servername smtp.resend.com \
  -verify_hostname smtp.resend.com -verify_return_error -crlf
```

真实SMTP联调profile准备并批准后，操作顺序：核对固定四模板URL及SHA/TLS → 私下注入SMTP凭据并核对非敏感有效配置 → 用独立网站/实际SDK注册、确认、近期改密、合成旧会话reauth、recovery各主链路 → 每步人工输入收件箱验证码，不记录验证码 → 核对密码实际更新与global刷新撤销 → 查Resend事件与实际收件结果。邮件捕获通过、SMTP accepted、Resend delivered和实际收件分别记录；delivered也不保证用户已阅读。不得拿已有REST基础发送成功替代Auth SMTP验收。

每封记录场景/脱敏目标标识/时间/provider message ID/SMTP接受/供应商状态/人工收件结论，正文和验证码不进报告。HTML中文品牌、移动邮箱可读性、纯文本退化、有效期/重发和通知不含密码均检查。失败通知与已生效密码分开处理，不为重发通知再次改密码。Resend原始日志隐私及异常返回需人工检查。

## 生产上线顺序（另行授权）

1. 本轮原生/跨通道隔离已通过；闭合生产等价性、47归属及所有直接入口、IP信任/限流/多副本、额度/防刷负责人等门禁。记录固定Auth image ID/digest及有效配置；生产有效RLS/RPC与仓库基线的差异单独核查，不读取用户行。网站四个APPROVED变量是签核记录，不是自动安全检查。
2. 维护窗口先落实经验证的敏感Auth入口暂停，保留现有密码登录，明确PUT user相关功能受限；确认没有Kong/容器端口绕行。私有备份现有Auth/反代/网站配置和版本清单；需要数据库变更必须另行审核，本期没有生产SQL迁移。
3. 先发布四份不可变模板URL `/auth-email/req227-v1/{confirmation,reauthentication,recovery,password-changed-notification}.html`，核对manifest、每份SHA256、外部HTTPS证书及Auth容器能访问。旧版本仍保留，不原地覆盖模板。当前网站路由实现不等于已上线。
4. 发布网站候选且AUTH_EMAIL_MODE=off。按示例显式设置Auth确认、最终current_password、reauth、成功通知、secure email change、6位/600秒/60秒及限流参数，再映射SMTP/四模板；生产secret仅操作者私有配置。不得AUTOCONFIRM=true回避验证。逐个回读白名单非敏感有效值（含GOTRUE_JWT_DEFAULT_GROUP_NAME/GOTRUE_JWT_AUD均为预期authenticated，区别于业务app_metadata.role）和实际镜像ID，不dump环境。
5. 完成授权的真实SMTP和已核历史群体抽样；当前47确认状态/ID/业务关联不得批量改写。确认默认模板回退、TLS失败及密码成功/通知失败的处理，保留日志隐私检查结果。
6. 由负责人签核四个网站门禁，再协调开放Auth敏感入口与网站功能开关，避免网站可见而原生verify仍被暂停。先指定人员点验三主链路和跨标签退出，再观察拒绝率、额度、退信；这些未来生产操作本轮未执行。

## 回滚

- 先关闭网站邮箱新流程并暂停实际Auth敏感入口，确认所有绕行入口同样收敛；仅关闭网站开关无法撤销原生能力。保留正常密码登录，向运营说明改密/资料更新可能随PUT user暂停。
- 模板/SMTP故障回到已验不可变模板URL和上一份私有SMTP映射，保留确认/current_password/reauth等安全设置；不得为恢复体验开启自动确认或禁用原密码校验。
- 网站回到已验兼容版本前先确认原始入口仍安全；Auth镜像只能回到已演练且迁移兼容的版本，不盲目降级或还原整库覆盖上线后数据。
- 已改密码/邮箱、已撤销refresh不随代码回滚恢复；受影响用户按正常已批准恢复流程处理。access JWT及Node缓存残留以实测通道上界为准，不承诺瞬时全失效，必要单账号撤销另批。
- 回读镜像/非敏感配置、模板SHA、登录/权限/限流和原有用户ID关联，记录回滚时间与未恢复项。生产回滚尚未演练；当前新隔离栈只验证开关/入口暂停恢复原理。

依据：[Resend SMTP](https://resend.com/docs/send-with-smtp)、[自托管Auth配置](https://supabase.com/docs/guides/self-hosting/auth/config)、固定[v2.189.0源码](https://github.com/supabase/auth/tree/v2.189.0)。实际配额/支持配置以目标服务和本项目固定版本证据为准，不使用当前云产品默认值推定自托管保证。
