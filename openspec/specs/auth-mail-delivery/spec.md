# auth-mail-delivery Specification

## Purpose

以原生Auth和Resend SMTP投递四类独立中文认证邮件，明确版本配置、成功通知、防刷实际保证、共用额度及分层验收/回滚，不把网站REST配置误当认证已接入。

## Requirements

### Requirement: Use native Auth and independent business mail

系统 SHALL 由Auth生成、存储、验证验证码，通过Resend SMTP发送；项目维护模板，Resend只投递。保留已正式验收并获授权归档的REQ-226公共REST邮件服务，不改Auth源码/定制镜像/新增认证网关或OTP系统。

#### Scenario: Authentication mail is requested
- **WHEN** 注册、reauth、recovery或密码更新成功触发邮件
- **THEN** 使用Auth原生流程与SMTP；不让公共sendEmail创建身份凭证，成功通知不另走网页触发器。

#### Scenario: Existing REST business mail is used
- **WHEN** 业务继续调用add-email-service
- **THEN** 原契约及默认DDCTL保留，认证发件名独立配置；REQ-226按独立人工验收授权归档，不由本Change代验。

### Requirement: Verify effective self-hosted configuration

系统 SHALL 在启用前核对实际Auth tag/digest、非敏感有效配置和脱敏账号聚合，区分网站.env、Compose映射和Auth容器；必要原生能力缺失时阻断并单独评审官方升级，不用前端替代或补丁。不得读取/输出真实密钥。

网站新认证入口 SHALL 默认关闭；生产签核分别覆盖历史归属、原始Auth入口、跨通道会话、SMTP及限流。配置签核只作为人工发布门禁，不得冒称自动关闭直接Auth API或证明历史邮箱归属。

#### Scenario: Rollout facts are not approved
- **WHEN** 未配置启用模式、生产签核不完整，或isolated指向非loopback地址
- **THEN** 网站不启用本期新流程；公开配置不泄漏凭据，生产原始入口风险继续记录，不能把网页关闭当Auth已安全封禁。

#### Scenario: Only website mail variables are known
- **WHEN** 仅知网站邮件环境已配置而Auth SMTP/安全开关未核查
- **THEN** 不宣称认证已就绪、不直接启用邮箱确认试错。

#### Scenario: Production facts remain unavailable
- **WHEN** 只有历史v2.189.0/41账号等记录且无安全连接
- **THEN** 提供只读白名单命令，保持未知/阻断，不导出完整环境、真实用户资料或索取密钥。

### Requirement: Host four independent Chinese templates

系统 SHALL 提供confirmation、reauthentication、recovery、password_changed_notification四份独立中文模板/主题，统一魔兽管家<noreply@ddctl.com>；源码在项目内，固定版本URL由现有只读静态设施托管，发布后不可原地覆盖，无管理后台。

#### Scenario: All four template slots render
- **WHEN** 隔离Auth触发四类邮件
- **THEN** 槽位/中文主题/品牌正确；三类验证码邮件使用原生Token及10分钟文案，成功通知不含Token、密码或验证码时限。

#### Scenario: Template URL fails
- **WHEN** 模板不可达、变量错误、缓存旧版或回退默认英文
- **THEN** 标为模板验收失败并恢复已验证固定版本，不以SMTP受理证明模板正确，不关闭确认放行新账号。

### Requirement: Enable native password change security notice

系统 SHALL 启用原生密码修改成功通知，覆盖近期免OTP普通改密、旧session改密及recovery密码更新。通知是事后提醒、尽力投递，不能替代原密码检查，不将受理/通知失败混同密码更新结果。

#### Scenario: Recent change needs no OTP
- **WHEN** 近期普通会话正确原密码改密成功且未触发reauth邮件
- **THEN** Auth仍触发独立中文成功通知，网页不自行宣称实际查收。

#### Scenario: Notice delivery fails after password update
- **WHEN** SMTP超时、限额或模板问题导致通知失败而Auth确认密码更新
- **THEN** 密码结果按Auth事实显示、仍执行global退出，安全告警/脱敏记录可核查；不假称密码未改、不重复改密或另建自动重试平台。

### Requirement: Preserve OTP contract and report native limits

系统 SHALL 配置6位验证码、600秒有效期、60秒同类重发，优先使用目标版本原生限流；记录账号/用途/来源、单位/burst、转发头和副本/重启边界。旧建议账号3封/15分钟及挑战5次错误不作为已保证阈值，不虚构参数。

#### Scenario: Timer bypass and expiry
- **WHEN** 绕过网页计时连续发码、在600秒边界验码或切换用途
- **THEN** 原生同类冷却和过期实际生效，跨用途计数与令牌轮换按实测说明，不以UI限制作为服务端证明。

#### Scenario: Missing native account lockout or distributed protection
- **WHEN** 目标原生不支持建议账号错误阈值，或分布式IP/多副本削弱请求限速
- **THEN** 列真实保证/剩余风险和最小原生或既有边缘措施，取得风险/暂停开放决定，不自建共享计数基础设施。

### Requirement: Evaluate native Turnstile and shared Resend budget

系统 SHALL 评估Turnstile原生接入、端点覆盖、网络/隐私/可访问性与失败行为，记录是否采用；同时核对REST和SMTP同账号Resend共享额度及通知预算，不将不同Key视为额度隔离。

#### Scenario: Turnstile is selected or deferred
- **WHEN** 评估是否启用原生CAPTCHA
- **THEN** 记录选择与风险；启用时由Auth校验缺失/无效/重放token，原始verify/reauth/user覆盖缺口明确，不新增认证网关或npm库。

#### Scenario: Common mail quota is exhausted
- **WHEN** REST业务、验证码及成功通知共用账号额度，发生吞吐/日/月不足
- **THEN** 区分受理错误与到达，按预留/告警及暂停非关键发信方案处理，不关闭原密码/新用户确认省邮件，不承诺Key间独立预算。

### Requirement: Minimize enumeration and secret exposure

系统 SHALL 发码使用通用反馈，不声称绝对不可枚举；原始API/SMTP状态、耗时及已知差异按已有证据和维护观察记录，不把未测差异写成通过。网站业务日志、埋点、URL、通用业务缓存、公开配置及非必要日志不得含密码、验证码、令牌、Key、完整邮箱或正文；正常会话保留既有SDK存储，恢复仅内存。

经运营2026-12-07批准，系统 MAY 对必要且受访问控制的官方原生内部审计保留必要完整邮箱，以及无法由现有官方配置消除的原生上游错误和账号枚举差异保留有限例外。例外 SHALL 记录范围、风险评级、依据、审计权限/日志传播/保留策略的核查结论和未知项、维护责任及复核条件；未知不表示已验证受限。例外不允许密码、验证码、令牌或密钥泄漏，不放宽网站脱敏、不向网站用户暴露内部错误，不修改Auth源码、关闭必要安全审计或引入日志治理基础设施。发现秘密泄漏或未经批准公开传播 SHALL 作为实质缺陷处理，不能用维护移交关闭。

#### Scenario: Existing versus nonexistent mailbox
- **WHEN** 存在/不存在邮箱发起注册重发或恢复，含SMTP失败/限流
- **THEN** UI统一、不预查用户清单；复用原始响应证据，未执行的时序/差异样本如实移交；已知原生差异按批准风险记录，保留现有防刷，不声称完全消除枚举。

#### Scenario: Upstream echoes sensitive content
- **WHEN** Auth/SMTP错误或调试输出包含请求响应
- **THEN** 网站不回传/记录原文，只保留安全类别、场景、关联ID、耗时和聚合；新增OTP状态不持久化凭据。必要原生受限审计仅按上述批准边界保留完整邮箱及不可配置消除的原生错误；权限/传播/保留未知须列明待核查和责任。密码、验证码、令牌及密钥保护不受例外影响，实际秘密泄漏不得以风险接受替代整改。

### Requirement: Separate tests delivery and safe rollback

系统 SHALL 先隔离Auth/SMTP与直调验收，再单独授权真实邮件和生产操作；回滚依据方案A，不将近期免OTP当缺陷。不批量确认新用户、重验历史用户、恢复旧密码/会话或盲目降级schema，不归档未真实验收Change。

#### Scenario: Only documentation or SMTP capture passes
- **WHEN** 仅严格校验、Mock或本地SMTP捕获成功
- **THEN** 不标真实查收/业务验收，不自动发信/部署或生产开放；本轮apply仅基于明确的人工开发授权。

#### Scenario: Native security regression requires pause
- **WHEN** 普通最终原密码校验、新注册确认、恢复归属或有限会话边界失效
- **THEN** 在授权的权威端/既有反代暂停受影响操作并直调复验，不只隐藏网页；近期免OTP仍是正常行为，通知失败与密码结果分别处理。
