# Design

2026-12-07最终裁定：运营批准G1必要受限原生审计完整邮箱/不可配置消除原生行为的有限例外，密码/验证码/令牌/Key及网站脱敏保护不放宽；G1实际审计ACL、日志传播与保留策略未知，已列明维护核查。O1–O5按风险/责任/触发/后续验收条件正式移交，不标测试通过。7.3/7.5完成验收处置，当前27/27，允许正式归档及同步三项主specs。风险接受不等于风险消除，BUG-148/历史47/原生会话边界/Turnstile既有决定不变。最终依据见docs/REQ-227-最终集成与上线技术验收.md首节；下文未批准/25或21任务状态均为历史。

2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

2026-12-06最终上线准备：REQ-226正式验收并归档到openspec/changes/archive/2026-12-06-add-email-service，主规格email-delivery已合入11条Requirement。REQ-227基础SMTP人审通过，4/7简化验收被接受，第3封/公共邮件Delivered已人工补证；不再隔离补发。47账号邮箱归属未知由运营接受风险，本期全部数据保持，不专项核验；生产入口/有效配置/RLS-RPC/IP/共享额度仍须核对。完整流程留受控上线联调，REQ-227不归档，不改生产、不提交推送或部署。执行入口：scripts/auth-email-live/docs/launch.md。下文为各阶段历史，不覆盖本裁定。

2026-12-06新阶段：REQ-227最终隔离集成及清理已获人工验收，不再重跑。已准备独立真实Resend联调工具：原生Auth SMTP6封+REQ-226公共REST1封，合计7封、逐封人工触发、不重试。当前仅工具/文档和合成护栏准备，实际建栈、Key注入、发信、投递和人工收件均未执行，等待本轮明确授权；生产/历史47门禁继续保留。不提交/推送/部署/archive。见[准备交付](../../../../scripts/auth-email-live/docs/preparation.md)及[最短操作单](../../../../scripts/auth-email-live/docs/runbook.md)。

2026-12-06最终隔离技术矩阵已通过，剩余SDK42/0及原生边界/直接入口/限流有真实回传；全局退出的Node缓存/access残留按实际读写证据记录。生产等价性、历史47归属与真实SMTP仍阻断启用，16个登记临时路径及两张新增测试镜像清理已回传completed，既有容器状态不变。详见[最终报告](../../../../docs/REQ-227-最终集成与上线技术验收.md)。旧阶段计划按当时状态保留。

## Context

基线master `5e52e3f`。遵守[开发规范](../../../../docs/开发规范.md)、[台账](../../../../docs/问题与需求清单.md)、UI工作方法及设计规范。2026-12-06准备阶段验收通过，已授权网站apply；复用四模板/交互稿和323原生HTTP核心断言，生产仍不改。代码与来源见[证据](docs/evidence.md)，[UI源码审计](docs/ui-audit.md)保留。

本地vendor声明supabase-js 2.111.0。用户已回传2026-12-05T14:44:12Z生产只读结果：声明tag/health均v2.189.0，image ID/digest见evidence；容器环境autoconfirm=true、JWT_EXP=3600、SMTP_PORT=2500，主机/地址/品牌未匹配目标。安全变量UNSET仅表示未显式注入，不等于全部默认false或已实测。14:51:49Z修正命令后聚合成功：47账号均有邮箱/确认标记、均无confirmation_sent_at，47条email身份，36账号有会籍。确认标记不证明归属，全部真实验证来源仍未证实，其他业务引用尚缺。用户仅有生产主机，4核/可用约1.7GiB/磁盘约40GiB，已准备显式同机受限候选；先只读check，创建测试资源与真实合同尚未执行。代理未连接生产，详见[核查记录](docs/read-only-checks.md)。

## Goals / Non-Goals

Auth是唯一凭证权威，Resend SMTP仅投递，项目维护模板；公共REST模块继续用于业务。注册待验证、正常登录、恢复交互分开，业务沿用Supabase/RLS、公会授权及cloudCrud。

不改Auth源码、不构建定制镜像、不新增认证网关/OTP系统；不追求每次改密OTP、恢复令牌原子一次更新或瞬时全通道撤销。不开发邮箱换绑界面，但核查原始邮箱/身份API。缺失能力只记录风险与最小缓解，不自行扩建。

## Decisions

### D1. 已收敛为原生方案A

| 决策 | 已确认的保证及边界 |
|---|---|
| 注册 | signUp/resend/verifyOtp；未确认新用户不能密码登录或正常初始化 |
| 普通改密 | 有密码的普通用户最终PUT /user验证current_password；recovery原生例外，SSO/无密码群体单列 |
| OTP | 启用原生重新认证；当前session创建后24小时内允许无nonce，超过窗口要求有效nonce；不是最近refresh时间 |
| 恢复 | 接受recovery JWT的真实认证权限及原生复用；前端仅内存隔离 |
| 成功通知 | 启用原生PASSWORD_CHANGED_NOTIFICATION，覆盖近期免OTP与recovery；不等于实际送达 |
| 退出 | 更新成功后显式global signOut包含当前refresh；有限access残留实测，不承诺原子退出 |
| 历史 | 保留user.id/确认状态/业务关联，不批量重验或补标；恢复开放前审邮箱归属风险 |
| 模板 | 四份项目文件、固定版本URL、既有静态托管，无后台 |

B（Auth扩展/定制镜像）、C（独立网关/BFF）已排除，不保留为开发分支。目标原生版本缺能力时阻断并单独评审官方升级/配置或范围，不回到B/C。

### D2. 能力证据与有效配置

固定v2.189.0源码确认：最终原密码检查受GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD控制，对有密码且非recovery的会话生效；GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION对超过24小时session检查nonce。成功通知有独立开关/主题/模板；邮件失败被记录，不直接使整次改密失败。字段存在不等于生产已开启。

本轮核对verify.go与models/factor.go：email接受confirmation或recovery家族，recovery/magiclink共享部分验证；POST verify签发otp AMR，原生IsRecovery把OTP/MagicLink/Recovery归为恢复类。因此最终原密码保证限定password grant且非原生恢复类会话，不能泛化为所有有密码用户的OTP会话。前端场景上下文不改变原生授权；合同记录POST码/POST hash/GET hash、AMR及更新例外，不修改Auth源码。

本地SDK的_updateUser将attributes展开进PUT /user；仍需隔离HTTP验证current_password/nonce和错误，不能因minify无字面量断言不支持。不借机升级latest。网站.env、Compose插值与容器最终值分层，见operations；核查不导出秘密/用户行。

### D3. 注册与业务初始化

register-input → submitting → pending-email → verifying → verified-session → 正常初始化。Auth用户/资料触发器存在不等于业务授权；pending不用data.user或另一账号getSession补成登录，不触发onUserSignedIn/ensureTagNum/loadUserGuilds。确认后user与上下文匹配，资料初始化幂等。

网站注册显式用signup验证/重发，不以signInWithOtp替代其交互；email是通用类型，不当作严格用途隔离。换邮箱/换号清临时输入及迟到结果，不持久化密码/码。主事件、页面恢复、登录注册结果统一正常/待确认/恢复状态判断，PASSWORD_RECOVERY不走普通初始化；保留异步回调不await长链路、竞态守卫和埋点去重。

### D4. 普通改密与成功通知

保留原密码/新密码/确认及现有强度规则；current_password随最终updateUser由Auth验证，不把独立token登录调用当证明，可收口额外验证以免产生无必要session。UI不凭可篡改时间判安全豁免：先提交原生请求，收到确定的reauthentication_needed再进入绑定邮箱发码/nonce补交，发码由用户操作触发。已知校验拒绝可补码重提，未知超时不自动重试。

近期正确原密码可无OTP成功；超过窗口要求nonce；重登可取得新近期窗口，是已接受行为。原密码缺/错无论年龄均拒绝（recovery例外另测）；metadata或用户id参数不能改变权威身份。

普通改密及recovery更新均启用原生成功通知，覆盖免OTP操作。它是事后提醒，不含密码/验证码/令牌或自动消费链接，不替代原密码。以Auth更新成功响应确认结果，资料回读不能证明密码已改；通知受理/查收另计，网页不假称送达。通知失败/额度耗尽不能显示密码未修改或自动再改；隔离验证安全告警，沿用现有运维，不新增队列/重试平台。

### D5. 原生recovery与复用边界

忘记密码 → 注册邮箱 → 通用发码提示 → verifyOtp(recovery) → 内存恢复会话 → 新密码 → global退出 → 登录。无需原密码，不用admin重置或普通OTP登录替代。临时客户端persistSession=false、autoRefreshToken=false、detectSessionInUrl=false，不覆盖主SDK存储wow_raid_supabase或公会上下文，正常会话存储保留。

接受恢复JWT可直接调用Auth/RLS允许的业务；内存隔离仅保护客户端，码也不保证绑定发码浏览器。原生码消费不等于恢复session只能更新一次。验证第二次改密、刷新、取消/页面刷新、跳过退出、退出后重复请求及exp边界；允许有效会话内的原生复用，不改Auth强行单次化。跨账号、global退出成功后refresh仍有效或超出已实测残留边界才是真实阻断。

### D6. 全局退出及有限残留

普通/恢复改密成功后，由对应客户端调用signOut({scope:'global'})并核对结果，撤销该账号全部refresh（含当前/recovery）、清秘密、回登录。恢复A时不能用B主客户端退出，避免错撤B。

更新与退出是两次原生请求，不承诺原子性；跳过退出可能保留原生当前session，记录真实行为，不声称Auth更新天然全部撤销。网络失败单独提示密码已更新、退出未确认，可重试退出但不重复改密，不标全局撤销成功。

现有access可能到exp前仍被部分通道接受；Node身份缓存60秒，其与exp检查关系也需测量。对Auth /user、原始PUT /user、Node、REST/RPC、旧refresh逐通道记录JWT TTL/时钟容差/缓存和实测上界。先按现有配置测，不擅自缩短TTL、改RLS或加会话网关；接受有限残留，不承诺瞬时失效，无实测上界不得启用。

### D7. 历史邮箱可信度与邮箱变更

保留所有历史身份/确认状态/资产，已确认群体按原凭据登录，不统一重验。未确认/邀请/SSO/匿名/无邮箱仅聚合分类，不擅自补email_confirmed_at；缺当前聚合/兼容证据阻止生产切换。

email_confirmed_at非空可能源自自动确认/管理迁移；identity_data.email_verified也不当然证明真实收件人。错填、他人地址、回收或共享邮箱的持有者在开放recovery后可能获得原账号和公会/个人权限。按自动确认区间、导入/管理来源及可用原生验证审计分层可信度；无证据标未知，不导出用户清单，不把未知归为已验证。

保留历史登录与开放邮箱认证是不同门禁。无可信度/处置结论时暂停新的生产开放；审计覆盖recover、otp、magiclink、GET/POST verify及邮箱/身份变更，不只关闭网页或/recover。若现已可达，记录暴露及群体，给出既有反代/原生配置的最小备选，另获生产批准后执行；不新增认证网关、不自动禁用账号/改数据。不假定有“只关闭历史账号恢复”开关，也不能未经分析阻断verify破坏正常确认。

直接PUT /user改email不一定要求本期原密码字段；核查SecureEmailChangeEnabled、新旧邮箱确认、autoconfirm组合、recovery请求、email+password组合事务、并发/重发。保持原生secure email change开启并验证旧/新邮箱证明，隐藏换绑界面不阻止API。核对app_metadata不可由普通用户改权、identity链接/SSO/匿名转换等已开放入口。换绑界面及第五份中文模板不在本期；可达的原生换绑默认模板、邮件量和风险须记录，若形成接管旁路则阻断另审，四模板不代表覆盖所有Auth动作。

### D8. 原生OTP、防刷及共享额度

确定6位、600秒、60秒同类重发。原生SMTP_MAX_FREQUENCY按用途发送时间约束，不是跨用途账号配额；网页计时仅辅助。原生邮件总量、OTP/verify请求限流不是“每挑战错5次锁定”或“每账号3封/15分钟”；旧建议阈值不再是强制验收，不虚构参数。

作用域/单位/burst、真实IP、缺header是否跳过、进程重启/多副本差异见operations，按目标实测填写保证表。分布式来源、经/user验证的reauth nonce不受/verify限速完全覆盖。最小措施优先原生设置、现有反代/边缘规则和容量告警；不足则明确风险接受或暂停开放，不加Redis/共享计数服务。

评估原生Turnstile、Vanilla JS传参、真实网络可用性/隐私/可访问性及登录/注册/重发/恢复覆盖。它不覆盖全部/verify、/reauthenticate或/user，不是邮箱证明/限流替代。是否启用及公开sitekey/服务端secret注入另确认；缺码/重放/失败必须由Auth拒绝，不只显示widget，不新增npm依赖。

Auth SMTP、成功通知、可能的邮箱变更邮件和REQ-226 REST若同一Resend账号，共用日/月/吞吐预算；不同Key不自动隔离账号额度。套餐/余量未知。按四模板实际触发数预留通知预算，优先限制/暂停非关键业务发信的运维方案，不关闭原密码/新注册确认省邮件，不新建调度系统。

### D9. 模板与回退

四份项目文件、主题、版本清单/docs，经现有只读静态服务固定版本URL，发布不可原地覆盖；具体基址/路由待核实。Auth SMTP与网站REST配置独立，隔离演练模板加载/缓存/回退。成功通知无Token和验证码有效期文案。

回滚以方案A保证为标准：近期免OTP是预期，不再触发“安全失败”。原密码最终检查、新注册确认、恢复归属或有限残留边界失效才阻断。通知故障单独告警与恢复，不冒充密码未改；必要暂停覆盖原始API，不只隐藏网页。生产回退另需授权，不批量确认/恢复旧密码。

## Risks / Trade-offs

- 近期会话与原密码均泄漏可免OTP改密：接受窗口，以最终原密码、通知及全局退出降低风险。
- 历史邮箱不属原用户：恢复转化为接管权限，未知群体仍阻断恢复开放，不靠批量重验解决。
- recovery复用和access有限残留：接受原生边界并实测，不虚称一次/立即失效。
- 原生限流缺账号错误锁定、来源/副本可削弱保护：说明真实保证及最小措施，不扩建。
- 共享额度/SMTP故障可缺通知：密码结果与发信分开，额度/监控不等于到达保证。
- 当前版本/配置、邮箱变更旁路未知：安全只读和隔离直调前置，不按历史推定。

## Remaining Blockers

1. Auth tag/health、image ID/digest及部分容器环境已回传；原密码/reauth/通知有效行为、SMTP目标/模板仍未闭合，JWT_EXP=3600不是全部通道残留的实测上界。缺能力单独评审官方升级，禁止定制补丁。
2. 47账号/36会籍账号的基本聚合已取得；其他业务引用、真实邮箱归属来源及接管风险处置仍未闭合，保留登录但阻断未经证明的恢复开放/切换。
3. 原始/recover、/otp、邮箱变更及身份入口可达性/行为未知；危害超出接受边界须先处理。
4. 限流/IP信任/副本拓扑、Turnstile是否启用、Resend预算、模板基址与告警负责人待核实。
5. 当前session保留、global退出、各通道有限access残留及通知失败需隔离实证。

这些是生产事实/启用门禁，不阻断已授权的网站实现；不重开技术选型。主站代码已接入但默认关闭，进度见tasks、preparation-plan及网站实施报告。上文历史“尚未执行”按当时采样理解，当前323核心合同已通过，其余门禁未自动完成。

## Migration Plan

已完成准备/人审及apply授权 → 网站实现和新增验证（与生产事实核查并行）→ 独立审查 → 补齐原生增量/业务会话门禁与历史处置 → 单独授权真实邮件 → 单独授权生产切换/回退及运营验收。真实预算包含改密成功通知，见acceptance；本Change和add-email-service均不归档。

## Website implementation decisions (2026-12-06)

service/view/CloudSync分责，临时客户端无持久化/自动刷新且不处理URL会话；普通改密也用主session快照的临时客户端，最终current_password/nonce原生校验，避免换号期间更新错误对象。主SDK转交/登录/清理按同名WebLock串行，锁内查询实际session；最终集成真实浏览器已复现无WebLocks时跨标签迟到转交覆盖，因此无该能力时在新增邮箱认证请求前明确拒绝，保留现有密码登录，提示升级浏览器；不实现第二套锁。业务初始化合并同用户成功状态，失败释放，不缓存失败。

密码更新进行中不允许丢弃编排；明确成功后才global，退出失败只重试退出。恢复A完成清编排状态，B继续正常使用/改密。Node缓存只缩短到JWT.exp，不改变Auth权威或RLS授权。

网站 `/api/auth-email-config` 白名单返回开关/6/600/60，默认false；isolated仅loopback；production要求历史归属/入口/会话/SMTP限流四项人工签核。签核是发布记录，不是自动安全验证，也不限制直接Auth API。模板URL `/auth-email/req227-v1/` 仅清单四文件，SHA不符503，固定版本发布后不得覆盖。配置与验收详见[实施报告](../../../../docs/REQ-227-网站认证实现与验收.md)。

## Open Questions

最终集成补充：只读通知RPC必须保留已验证调用者JWT，使仓库SQL的auth.uid为本人；仅该白名单函数使用用户身份，表写服务身份不变。新七服务隔离栈、精确边界、实际SDK/Node/REST/RLS/RPC及直接入口见[最终验收](../../../../docs/REQ-227-最终集成与上线技术验收.md)。仓库基线不是生产策略副本；47历史归属、生产原始入口/限流/SMTP尚未闭合。资源预检回传不是新增容器授权。

安全访问通道、历史可信度来源、模板基址/维护方、Turnstile可用性与是否采用、套餐余量及告警接收方。只收脱敏结论，不索取真实密钥、码或完整用户资料。
