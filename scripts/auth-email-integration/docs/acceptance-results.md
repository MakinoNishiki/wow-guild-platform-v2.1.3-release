# 最终逐项验收结果（2026-12-06）

2026-12-07最终裁定：运营批准G1必要受限原生审计完整邮箱/不可配置消除原生行为的有限例外，密码/验证码/令牌/Key及网站脱敏保护不放宽；G1实际审计ACL、日志传播与保留策略未知，已列明维护核查。O1–O5按风险/责任/触发/后续验收条件正式移交，不标测试通过。7.3/7.5完成验收处置，当前27/27，允许正式归档及同步三项主specs。风险接受不等于风险消除，BUG-148/历史47/原生会话边界/Turnstile既有决定不变。最终依据见docs/REQ-227-最终集成与上线技术验收.md首节；下文未批准/25或21任务状态均为历史。

2026-12-07归档收尾增量：六项逐Req/Scenario映射与证据已整理，新增轻量测试21项通过（恢复7、固定SDK回环HTTP1、模板/错误隐私4、临时Git/Node回退算法9）。2.2/2.4/3.3/6.2闭合，当前25/27；7.3因固定Auth原生审计保存完整邮箱与强制隐私要求冲突而未闭合，7.5待该门禁处置及最终移交批准。没有新业务代码/生产操作。源码审计不冒充原生故障实跑，Docker/健康检查替身不冒充生产回滚。详见docs/REQ-227-最终集成与上线技术验收.md的六项闭环/G1；下方21/27和更早阶段均为历史，O1–O5未补验，未自行批准维护移交。暂不archive或同步主specs。
2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

当前21条Requirement、46个Scenario、27任务；9项有完整阶段/隔离证据完成。下表逐条核对证据与未验门禁；同组证据不表示组内所有组合均已验，不把部分测试写成整条完成。

复用已接受原生323项、项目218项、Chrome34项（Auth合成HTTP）。本轮实际隔离增量含精确TTL/重发/24h/消费、direct49/0、limits4/0、599补测10/0及第五轮SDK42/0；新增Chrome6项为合成HTTP。各轮重复前置不累加场景总数，所有SMTP均本地捕获。

[当前实测报告](../../../docs/REQ-227-最终集成与上线技术验收.md)和[历史原生证据](../../../openspec/changes/archive/2026-12-07-integrate-auth-email/docs/evidence.md)记录来源与限制；网站阶段逐项/按钮证据见[网站报告](../../../docs/REQ-227-网站认证实现与验收.md)。

global即时Auth403、Node读写可200、REST/RPC200；等待61秒后Node401而REST200；JWT exp+35秒全部拒绝。180秒隔离JWT不外推生产3600秒精确上界。

## Requirement核对

| # | Requirement | Scenario数 | 已有证据 | 保留限制 |
|---|---|---|---|---|
| 1 | Use native Auth and independent business mail | 2 | 原生四类邮件捕获；REQ-226相关回归复用 | 真实Resend SMTP与REQ-226自身真实验收仍待 |
| 2 | Verify effective self-hosted configuration | 3 | 默认off/isolated地址/签核白名单已验；镜像与47聚合已有回传 | 生产有效配置/入口/签核未知继续阻断 |
| 3 | Host four independent Chinese templates | 2 | 四HTML/manifest复用，原生渲染与固定路由SHA漂移503已验 | 生产固定URL发布及缓存/变量错误/回退故障组合未完整验 |
| 4 | Enable native password change security notice | 2 | 近期/旧会话/recovery成功原生通知；451通知失败密码仍更新 | 真实收件、SMTP超时/日月额度/告警未验 |
| 5 | Preserve OTP contract and report native limits | 2 | 599接受/600和601拒绝；59拒绝/60后和61重发成功；verify40312/42928 | 生产IP信任/多副本/每账号阈值与风险签核未闭合 |
| 6 | Evaluate native Turnstile and shared Resend budget | 2 | 评估覆盖缺口；共享额度/6封预算/暂停非关键邮件方案已写 | Turnstile最终决定、真实token/额度与告警未验 |
| 7 | Minimize enumeration and secret exposure | 2 | UI通用反馈/错误白名单/不持久化新增凭据已验 | 原始状态/时序枚举、生产Auth/SMTP日志隐私仍待 |
| 8 | Separate tests delivery and safe rollback | 2 | 分层证据；隔离受控反代暂停/恢复原始入口，保留密码登录 | 生产所有域名/绕行及生产回滚未验，真实邮件未授权 |
| 9 | Confirm new email before normal access | 2 | 原生注册pending无session/未确认密码登录拒绝；网站初始化门禁 | 生产确认配置/正式站点验待；原生Auth驱动真实浏览器整链未验 |
| 10 | Native registration verification and resend | 3 | 网站验码/编辑/倒计时；原生到期/轮换/串行重放已验 | 并发同码接受2次如实记录，不保证原子消费 |
| 11 | Session-gated application initialization | 2 | CloudSync/SDK/浏览器换号与迟到事件；WebLocks串行及无锁拒绝 | 浏览器Auth为合成HTTP；原生浏览器/生产初始化整链未验 |
| 12 | Preserve legacy account access | 2 | 合成自动确认账号正常登录/原ID恢复，真实47账号未改 | 47真实资产兼容/来源与归属未验；无当前会籍不等于无资产 |
| 13 | Review legacy mailbox ownership before recovery exposure | 2 | 合成未证明邮箱可通过recover获得原ID；off不挡原始recover/otp/magiclink | 47独立归属证明及生产所有入口审计未闭合 |
| 14 | Review registration interaction before implementation | 1 | 交互稿已批准；主站Chrome34与两档桌面复用，增量6项 | 原生Auth驱动浏览器/生产正式页点验未验 |
| 15 | Enforce native password change policy | 4 | password grant最终原密码检查；近期免nonce；旧会话nonce；24h邻近/refresh已验 | 生产安全配置未签核；不扩大到原生恢复类；未知响应故障组合未穷尽 |
| 16 | Challenge bound email only when native policy requires it | 2 | 原生reauthentication_needed及nonce补交，网站安全反馈 | 任意目标/foreign nonce全部交叉组合未逐格补验，真实收件未验 |
| 17 | Recover using native authenticated session | 3 | recovery实际改密/复用/业务权限，A/B隔离，global后A不能更新 | 不声称仅可改密/单次化；伪造AMR与所有组合未穷尽 |
| 18 | Isolate recovery interaction from normal session | 3 | 真实SDK内存A保持B、global不撤B；浏览器取消/刷新/锁内会话检查 | 取消/刷新/网络失败的原生浏览器故障组合未完整实测 |
| 19 | Measure native OTP replay and concurrency | 1 | 48格type/通道矩阵、重发轮换、串行重放及并发同码接受2 | 交错用途/并发改密所有调度未穷尽，不加强用途/原子保证 |
| 20 | Perform native global logout with finite access bounds | 2 | SDK42：旧refresh拒绝，Auth/Node/REST读写/RPC三时点矩阵及本人RPC身份通过 | 生产TTL/缓存/容差/策略等价性待；退出失败不保证原子撤销 |
| 21 | Audit direct email and identity changes | 2 | direct49：双邮箱证明、组合原密码/恢复例外、metadata/identity/匿名/SSO | 生产实际provider/入口/autoconfirm及所有并发换绑组合未验 |

## Scenario核对

每行引用其Requirement的具体证据/限制；额外场景限制在同列注明。整项状态含生产/真实收件者保持未通过。

| # | Scenario | 对应Requirement编号 | 已验/未验边界 |
|---|---|---|---|
| 1 | Authentication mail is requested | 1 | 原生四类邮件捕获；REQ-226相关回归复用；真实Resend SMTP与REQ-226自身真实验收仍待 |
| 2 | Existing REST business mail is used | 1 | 原生四类邮件捕获；REQ-226相关回归复用；真实Resend SMTP与REQ-226自身真实验收仍待 |
| 3 | Rollout facts are not approved | 2 | 默认off/isolated地址/签核白名单已验；镜像与47聚合已有回传；生产有效配置/入口/签核未知继续阻断 |
| 4 | Only website mail variables are known | 2 | 默认off/isolated地址/签核白名单已验；镜像与47聚合已有回传；生产有效配置/入口/签核未知继续阻断 |
| 5 | Production facts remain unavailable | 2 | 默认off/isolated地址/签核白名单已验；镜像与47聚合已有回传；生产有效配置/入口/签核未知继续阻断 |
| 6 | All four template slots render | 3 | 四HTML/manifest复用，原生渲染与固定路由SHA漂移503已验；生产固定URL发布及缓存/变量错误/回退故障组合未完整验 |
| 7 | Template URL fails | 3 | 固定路由SHA漂移503已验；原生URL失败、缓存旧版和默认回退全部组合仍未完整验证。 |
| 8 | Recent change needs no OTP | 4 | 近期/旧会话/recovery成功原生通知；451通知失败密码仍更新；真实收件、SMTP超时/日月额度/告警未验 |
| 9 | Notice delivery fails after password update | 4 | 近期/旧会话/recovery成功原生通知；451通知失败密码仍更新；真实收件、SMTP超时/日月额度/告警未验 |
| 10 | Timer bypass and expiry | 5 | 599接受/600和601拒绝；59拒绝/60后和61重发成功；verify40312/42928；生产IP信任/多副本/每账号阈值与风险签核未闭合 |
| 11 | Missing native account lockout or distributed protection | 5 | 599接受/600和601拒绝；59拒绝/60后和61重发成功；verify40312/42928；生产IP信任/多副本/每账号阈值与风险签核未闭合 |
| 12 | Turnstile is selected or deferred | 6 | 评估覆盖缺口；共享额度/6封预算/暂停非关键邮件方案已写；Turnstile最终决定、真实token/额度与告警未验 |
| 13 | Common mail quota is exhausted | 6 | 评估覆盖缺口；共享额度/6封预算/暂停非关键邮件方案已写；Turnstile最终决定、真实token/额度与告警未验 |
| 14 | Existing versus nonexistent mailbox | 7 | UI通用反馈/错误白名单/不持久化新增凭据已验；原始状态/时序枚举、生产Auth/SMTP日志隐私仍待 |
| 15 | Upstream echoes sensitive content | 7 | UI通用反馈/错误白名单/不持久化新增凭据已验；原始状态/时序枚举、生产Auth/SMTP日志隐私仍待 |
| 16 | Only documentation or SMTP capture passes | 8 | 分层证据；隔离受控反代暂停/恢复原始入口，保留密码登录；生产所有域名/绕行及生产回滚未验，真实邮件未授权 |
| 17 | Native security regression requires pause | 8 | 隔离暂停原始敏感路径再恢复已验；生产绕行和真实回滚未演练。 |
| 18 | Registration pending email confirmation | 9 | 原生注册pending无session/未确认密码登录拒绝；网站初始化门禁；生产确认配置/正式站点验待；原生Auth驱动真实浏览器整链未验 |
| 19 | Direct sign-in before verification | 9 | 原生注册pending无session/未确认密码登录拒绝；网站初始化门禁；生产确认配置/正式站点验待；原生Auth驱动真实浏览器整链未验 |
| 20 | Correct code establishes matching session | 10 | 网站验码/编辑/倒计时；原生到期/轮换/串行重放已验；并发同码接受2次如实记录，不保证原子消费 |
| 21 | Invalid expired or replayed code | 10 | 网站验码/编辑/倒计时；原生到期/轮换/串行重放已验；并发同码接受2次如实记录，不保证原子消费 |
| 22 | Resend and email edit | 10 | 网站验码/编辑/倒计时；原生到期/轮换/串行重放已验；并发同码接受2次如实记录，不保证原子消费 |
| 23 | No session but a user object exists | 11 | CloudSync/SDK/浏览器换号与迟到事件；WebLocks串行及无锁拒绝；浏览器Auth为合成HTTP；原生浏览器/生产初始化整链未验 |
| 24 | Account switch and delayed authentication event | 11 | CloudSync/SDK/浏览器换号与迟到事件；WebLocks串行及无锁拒绝；浏览器Auth为合成HTTP；原生浏览器/生产初始化整链未验 |
| 25 | Historically confirmed account logs in | 12 | 合成自动确认账号正常登录/原ID恢复，真实47账号未改；47真实资产兼容/来源与归属未验；无当前会籍不等于无资产 |
| 26 | Unconfirmed legacy cohort is unknown | 12 | 合成自动确认账号正常登录/原ID恢复，真实47账号未改；47真实资产兼容/来源与归属未验；无当前会籍不等于无资产 |
| 27 | Confirmed marker lacks ownership evidence | 13 | 合成未证明邮箱可通过recover获得原ID；off不挡原始recover/otp/magiclink；47独立归属证明及生产所有入口审计未闭合 |
| 28 | Recovery APIs are already reachable | 13 | 合成未证明邮箱可通过recover获得原ID；off不挡原始recover/otp/magiclink；47独立归属证明及生产所有入口审计未闭合 |
| 29 | Pending verification is recoverable | 14 | 交互稿已批准；主站Chrome34与两档桌面复用，增量6项；原生Auth驱动浏览器/生产正式页点验未验 |
| 30 | Incorrect current password at any session age | 15 | password grant最终原密码检查；近期免nonce；旧会话nonce；24h邻近/refresh已验；生产安全配置未签核；不扩大到原生恢复类；未知响应故障组合未穷尽 |
| 31 | Recent session changes without OTP | 15 | password grant最终原密码检查；近期免nonce；旧会话nonce；24h邻近/refresh已验；生产安全配置未签核；不扩大到原生恢复类；未知响应故障组合未穷尽 |
| 32 | Older session requires reauthentication | 15 | 86399秒豁免、86400之后及86401要求nonce；等号样本含传输延迟，不宣称数学瞬时。 |
| 33 | Authoritative success and unknown response | 15 | 网站明确成功/未知分开且不自动重试改密；真实网络故障组合未全部实测。 |
| 34 | Native challenge requested | 16 | 原生reauthentication_needed及nonce补交，网站安全反馈；任意目标/foreign nonce全部交叉组合未逐格补验，真实收件未验 |
| 35 | Arbitrary target or foreign proof | 16 | 跨账号资料/RPC拒绝已有真实证据；foreign nonce等全部证明组合尚未逐格穷尽。 |
| 36 | Valid recovery updates the owner | 17 | recovery实际改密/复用/业务权限，A/B隔离，global后A不能更新；不声称仅可改密/单次化；伪造AMR与所有组合未穷尽 |
| 37 | Forged recovery or mismatched account | 17 | recovery实际改密/复用/业务权限，A/B隔离，global后A不能更新；不声称仅可改密/单次化；伪造AMR与所有组合未穷尽 |
| 38 | Native recovery reuse is measured | 17 | 原生恢复会话退出前可重复改密并有真实RLS权限；global后拒绝更新。 |
| 39 | Recover A while B is logged in | 18 | 真实SDK内存A保持B、global不撤B；浏览器取消/刷新/锁内会话检查；取消/刷新/网络失败的原生浏览器故障组合未完整实测 |
| 40 | Browser cannot coordinate shared sessions | 18 | Chrome真实复现无锁迟到转交；修后新流程Auth请求为0，保留已有密码登录，提示升级。无等效功能降级。 |
| 41 | Cancel or reload recovery | 18 | 本地清内存不等于服务端撤销；取消失败及刷新残留原生浏览器故障组合未补齐。 |
| 42 | Interleaved purposes and concurrent changes | 19 | 48格type/通道矩阵、重发轮换、串行重放及并发同码接受2；交错用途/并发改密所有调度未穷尽，不加强用途/原子保证 |
| 43 | Global logout completes | 20 | Auth/Node/REST真实读写及RPC、旧refresh撤销已验，REST成功写均独立回读；生产等价性未验。 |
| 44 | Update succeeds but logout fails or is skipped | 20 | 接受退出前原生会话权限，UI仅重试退出；不承诺改密与退出原子化。 |
| 45 | Direct email update with active session | 21 | direct49：双邮箱证明、组合原密码/恢复例外、metadata/identity/匿名/SSO；生产实际provider/入口/autoconfirm及所有并发换绑组合未验 |
| 46 | Other exposed identity routes | 21 | direct49：双邮箱证明、组合原密码/恢复例外、metadata/identity/匿名/SSO；生产实际provider/入口/autoconfirm及所有并发换绑组合未验 |

## 下一阶段边界

隔离技术前置已通过，可以准备受控真实SMTP联调。先另备独立SMTP profile，明确自有收件邮箱、窗口、最多6封与重发授权，再按[SMTP操作单](release-and-smtp.md)执行。47账号归属与生产安全门禁可独立推进；不由自有邮箱SMTP结果自动关闭。本次没有真实发信、生产写入、提交/推送、部署或归档。

最终收尾：操作方回传定点清理completed，16个登记路径及新增Node/Postgres镜像均已删除，既有容器身份/状态未变，生产Auth与0B锁保留。该结果只闭合本轮清理，不关闭上表生产/历史账号/真实收件门禁。
