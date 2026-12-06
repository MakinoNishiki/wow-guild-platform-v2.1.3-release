# REQ-226 / REQ-227 真实邮件联调报告

2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

2026-12-06最终采集核对完成：六函数正文与仓库最终SQL规范化后词法一致（字符串精确），owner/path/ACL已有附件支持；DOTENV_ENABLED+READABLE、无AUTH_EMAIL_*注入，宿主.env+restart可加载。部署脚本快进/检查/重启/OLD_REVISION回退逻辑已人工审阅，但仅代码回退、实际未演练。BUG-148继续延期，不改历史账号。本轮仅文档提交；origin/master仍138e20c，无需重复回归。发现既有Deploy任务31123501294当前queued（旧head beecfd615fdf05b2ca70c44753fc7e9e9d5829fc），按用户条件停止推送；未取消、触发或执行部署。上线现场IP/模板/SMTP生效和受控流程仍待正式授权。

2026-12-06补充：生产ACL已支持关闭SQL59公会/通知关键撤权与非BYPASSRLS门禁；六函数owner/path/ACL吻合、hash未变，正文仍需最小查询，不标同源已验证。网站无AUTH_EMAIL_*注入，宿主/app/.env+restart可加载新开关，须排除skip-dotenv/不可读。部署脚本完整rollback语义未验证。BUG-148 world_boss_loot匿名可写由运营暂缓，不在本期修复。最终按R/W/现场标记的[上线命令](launch.md)已更新，本轮未提交推送、生产修改或发信，也未重复原测试。

## 最终人工验收（2026-12-06，覆盖下文待核对状态）

运营确认REQ-226公共邮件及REQ-227旧会话改密验证码对应邮件均已在Resend Dashboard确认Delivered。公共邮件已同时具有accepted、Dashboard Delivered及实际收件截图三层证据，REQ-226正式验收通过，授权归档。第3封供应商Delivered证明已补齐；验证码消费、该次改密及其成功通知未实测，不能代填通过。

REQ-227认证SMTP基础链路验收通过，接受4/7封简化方案，不再建隔离栈或补发。剩余完整流程转受控上线联调，须上线授权另定邮件预算。47历史账号本期默认按正常邮箱处理，不专项核验、不修改任何账号/邮箱/确认状态/业务关联；这是运营接受邮箱归属未知及潜在恢复接管风险，不是邮箱归属验证证据。REQ-227暂不归档。

最终上线门禁与命令见[上线操作单](launch.md)，生产采集/可信头/限流/ACL最小方案见[整改差异](production.md)。本轮已保存6d09583并通过01bafd2合并origin/master=138e20c；未推送。合并后Node239通过/3可选SQL测试跳过/0失败、蓝帖Python19/19、OpenSpec6/6和归档1/1；双轴独立审查无新增已证实P1/P2。此前234项及远端未合并状态为上一轮记录，已由本段合并后结果替代。以下为逐封原始采样和执行历史；其中pending_manual只表示工具当时状态，不覆盖本节人工补证。


记录日期：2026-12-06。依据操作者回传的实际运行输出、Resend/邮箱人工回执及收件、清理截图；不是生产上线验收。未提供独立UTC完成时间，不补造时间。

## 结论

Supabase Auth → Resend SMTP → 实际收件箱的基础链路成功，注册验证码已完成原生验证，近期改密已收到原生成功通知。REQ-226公共模块 → Resend REST → 实际收件箱的基础链路也成功。

累计触发4封，未超过原授权7封；按运营确认的简化方案停止发信。旧会话完整真实改密、完整真实找回密码及全部四模板的真实邮件验收尚未完成。公共邮件的Resend Dashboard独立Delivered记录仍待核对，不能由收件截图代填。

## 授权、环境与隐私

- 操作者明确授权在VM-4-5-ubuntu创建独立联调环境，45分钟窗口、本人控制的唯一测试邮箱、认证6封与公共1封上限，失败停止、不自动重试；后续确认只补公共邮件1封。
- 原生Auth固定v2.189.0，独立Auth/DB及合成账号；未使用生产数据库、真实业务账号或生产数据，未修改生产Supabase Auth配置。
- 沿用四份项目中文模板；发件人为魔兽管家，地址noreply@ddctl.com。认证邮件由Auth投递，公共邮件由原有REQ-226模块投递。
- Key由操作者隐藏输入，不记录、输出或提交；报告不保存收件人完整地址、验证码、口令、会话或邮件全文。
- 未提交、推送、部署或archive；原有323项原生、218项项目、34项浏览器及后续已通过的隔离增量证据复用，未重跑，也不计作本轮真实邮件结果。

## 逐封证据

| 实际顺序 | 场景 | 供应商受理 | 供应商Delivered | 实际收件与内容 | 后续业务验证 |
|---|---|---|---|---|---|
| 1 | 注册邮箱验证码 | Auth请求200，操作者核对Resend后录入PASS | 操作者核对并录入PASS | 操作者确认品牌、标题、正文；有收件截图 | 已提交收件验证码，原生验证成功，流程进入近期改密 |
| 2 | 近期改密成功通知 | Auth请求200，操作者核对Resend后录入PASS | 操作者核对并录入PASS | 操作者确认品牌、标题、正文 | 正确原密码改密成功，近期会话无需reauth验证码，通知由Auth发出 |
| 3 | 旧会话改密验证码 | Auth请求200；候选邮件ID由操作者输入，尚无工具确认的独立受理回执 | 未确认 | 回执将delivered写为deliverd，工具未保存PASS证明 | 未提交nonce，未完成该次改密及成功通知 |
| 4 | REQ-226公共邮件 | 原模块返回accepted与合法messageId | 待补Dashboard独立记录 | 实际收件截图确认中文发件人、主题与固定正文正确 | 公共模块单封真实发送链路成功 |

安全关联ID（不是验证码）：

| 实际顺序 | Resend邮件ID | 证据来源 |
|---|---|---|
| 1 | 01a24aea-c5ba-72c0-9d98-063b1fc851d9 | 首轮human_dashboard_and_mailbox回执 |
| 2 | 01a24aee-9128-72b4-b617-0089df0ce9f4 | 首轮human_dashboard_and_mailbox回执 |
| 3 | 01a24aef-14ea-74ac-94ce-129524f80841 | 操作者输入的候选ID，未入账为通过 |
| 4 | 01a24b1b-7658-787b-b611-3024417c76eb | 单封工具输出及收件截图，runLabel=925234e023974fe9 |

实际第4封对应原计划的公共邮件项，不表示原计划第4至第6封认证邮件已发送。旧会话改密成功通知、找回密码验证码、找回成功通知均未发送。

## 中断与TLS证据边界

首轮在第3封回执格式检查处停止，返回receipt_not_approved_stop_without_resend、stopped_no_retry及REQ227_SMTP_EXIT=1；没有据此认定SMTP故障或自动重发。首轮独立栈随后清理，不能继续使用原数据库中的挑战或恢复旧流程。

smtpTLSVerified=true来自operator对smtp.resend.com:465的证书握手探测；前两封实际投递由操作者Resend与收件回执支持。该探测不是Auth进程握手原始日志，也不证明生产SMTP配置已生效。固定模板在隔离私网托管，不证明生产固定版本URL、缓存与回退已验收。

## 实际清理

原Auth项目req227smtp_92f7bdb27b17与公共单封临时容器均已回传cleanup=completed，既有容器身份/状态未变。

操作者校验清理脚本SHA256=c7d2cfd78d77f559bf1b545faf04970548ec5c1d6779ad66e9a106e8a060a312为OK，依次预检和--apply，最终回传completed及existing_container_identity_state_unchanged=true。删除以下6项：

1. /tmp/req227-smtp-lmcgg4wh
2. /tmp/req226-227-resend-live-v1.zip
3. /tmp/req226-public-check.py
4. /tmp/req227-smtp-continuation-92f7bdb27b17.json
5. /tmp/req227-smtp-bundle.Pq6Lok
6. /tmp/cleanup-req226-227-live.py

postgres:17.6-alpine、node:22.16.0-alpine均返回preexisting，因此保留。生产Auth镜像及/tmp/req227-auth-cohost.lock保留。仅确认已登记范围清理完成，不宣称全服务器无残留或生产功能、性能已验收。

## 剩余验收与生产门禁

| 项目 | 当前状态与下一步 |
|---|---|
| 公共邮件独立Delivered | 待操作者在Resend核对上述同一UUID的Delivered事件；不需要重发 |
| 旧会话完整改密、recovery完整真实流程 | 仍未验；本轮停止，不自动补测或重领额度 |
| 四模板完整真实验收 | 注册与成功通知已验；旧会话码证明不完整，recovery未真实发送 |
| 47个历史自动确认账号 | 邮箱归属缺可靠证明；不得仅凭email_confirmed_at放行恢复，不批量改账号；按[历史账号操作方案](../../auth-email-integration/docs/history-operations.md)逐个核实原身份与邮箱控制权 |
| 原始Auth入口与生产有效安全配置 | recover、otp、magiclink、verify及邮箱/身份变更入口、生产RLS/RPC、原密码/reauth/通知有效值仍需生产等价核对；网站开关不能阻断原始API |
| 防刷与共享额度 | 生产真实IP/代理信任、多副本限流、Turnstile决定与Auth/公共模块共用Resend额度仍需签核 |
| 发布与回滚 | 固定模板URL、Auth配置与网站开关的启用顺序、备份、回退及授权仍需闭合；方案见[发布与SMTP操作单](../../auth-email-integration/docs/release-and-smtp.md) |

## Change状态与验证

- [add-email-service/tasks.md](../../../openspec/changes/archive/2026-12-06-add-email-service/tasks.md)：22/22开发任务；本轮真实公共邮件受理与收件已记录，独立Delivered待核对。开发任务完成不代表所有生产验收完成。
- [integrate-auth-email/tasks.md](../../../openspec/changes/archive/2026-12-07-integrate-auth-email/tasks.md)：9/27整项任务完成；其余组合项含生产事实、真实邮件完整流程或未覆盖故障场景，继续保留未勾选，不以局部成功代替整项完成。
- 本轮仅整理脱敏报告、修正tasks清理状态并同步目录索引，不修改业务代码或任务勾选。OpenSpec严格校验及文档检查结果以本次交付输出为准。

详细分阶段记录保留在[准备与执行记录](preparation.md)、[单封与清理记录](public-one.md)。本报告提供最终状态，历史记录中的旧预算、待授权或待清理描述不作为当前操作指令。
