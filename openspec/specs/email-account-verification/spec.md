# email-account-verification Specification

## Purpose

让新注册账号通过Supabase Auth原生邮箱验证码确认后再取得正常登录与私有业务能力，同时将待验证账号、游客和已登录用户清晰区分，保留历史账号及其公会和个人资产，并防止缺少会话或异步换号时提前初始化业务状态。

## Requirements

### Requirement: Confirm new email before normal access

系统 SHALL 使用Auth生成、存储、校验注册验证码，新注册未确认邮箱前不得密码登录或取得私有业务权限；公开页面与既有游客功能继续可用。data.user或客户端“已验证”标志不得代替有效认证会话。

#### Scenario: Registration pending email confirmation
- **WHEN** 新邮箱完成注册请求，Auth返回用户但无有效确认session
- **THEN** 展示待验证步骤，不进入个人/公会登录初始化，不从另一账号旧session补成注册成功。

#### Scenario: Direct sign-in before verification
- **WHEN** 未确认新账号绕过页面直接请求密码登录或伪造前端登录状态
- **THEN** Auth拒绝密码登录，私有资源仍由既有服务端授权/RLS拒绝，公开内容不受影响。

### Requirement: Native registration verification and resend

系统 SHALL 在网站注册交互使用对应signup发码/重发与显式signup验证，保持待验证邮箱上下文；错误、过期、重复及并发消费按固定Auth实际契约处理。email通用类型可验证confirmation或recovery类令牌，recovery/magiclink共享部分原生验证语义；不得宣称type参数实现严格用途隔离，也不得改Auth源码强制隔离。网站不以普通OTP登录替代其注册交互，不另建验证码真源。

#### Scenario: Correct code establishes matching session
- **WHEN** 用户提交当前注册邮箱对应的有效注册码
- **THEN** Auth确认并签发匹配该用户的session，系统验证结果后才执行正常初始化，重试不重复创建资料。

#### Scenario: Invalid expired or replayed code
- **WHEN** 提交错码、过期码、已消费码、不匹配邮箱的码或固定版本明确不接受的令牌类型组合
- **THEN** 不进入正常登录态，提供安全中文错误及可行重发入口，不泄漏码的匹配前缀。

#### Scenario: Resend and email edit
- **WHEN** 用户重发或编辑邮箱，且上一请求迟到
- **THEN** 遵守服务端冷却与令牌轮换规则；邮箱切换清理旧输入/请求上下文，旧响应不能确认新邮箱。

### Requirement: Session-gated application initialization

系统 SHALL 对注册返回、普通登录、会话恢复和Auth事件统一判断身份阶段；只有有效且与当前用户一致的正常session才初始化会籍、个人数字ID、私有缓存与权限。恢复中会话走独立恢复状态，不触发普通初始化。

#### Scenario: No session but a user object exists
- **WHEN** 注册返回user，或页面仅存在缓存user对象而Auth没有有效session
- **THEN** 不调用普通onUserSignedIn业务链、不写正常登录状态；Auth内部自动资料触发器不被误称为已授予业务权限。

#### Scenario: Account switch and delayed authentication event
- **WHEN** A的确认回调未结束时切换B、退出登录或多标签改变会话
- **THEN** 迟到回调不能覆盖新账号/已退出状态；转交在串行会话边界核对SDK实际session，不只依赖广播缓存。业务初始化失败可重试，缓存和公会上下文遵循既有账号隔离。

### Requirement: Preserve legacy account access

系统 SHALL 在启用确认前取得新鲜的脱敏账号聚合和兼容方案；保留既有Auth确认状态、user.id及业务关联，不清空历史确认时间、不批量要求重验、不未经批准全量补标。自动确认历史标记不被宣传为已实证邮箱控制权。

#### Scenario: Historically confirmed account logs in
- **WHEN** 历史已有确认标记的账号在新确认策略生效后登录
- **THEN** 保留原身份和业务关联，按原凭据正常登录，不因本期统一强制重验造成批量锁出。

#### Scenario: Unconfirmed legacy cohort is unknown
- **WHEN** 存量未确认账号数量/用途尚未核对，或已有账号抽样异常
- **THEN** 阻止生产确认开关切换，先分类并取得批准，不执行旧任务书中的全表补标。

### Requirement: Review legacy mailbox ownership before recovery exposure

系统 SHALL 在开放或保留原生邮箱认证入口前评估历史自动确认、导入、管理员创建及未知来源账号的邮箱归属可信度与接管风险，覆盖recover、otp、magiclink、GET/POST verify及邮箱/身份变更。email_confirmed_at或identity邮箱标记非空不得单独作为真实验证证据；只回传聚合与来源结论，不输出用户清单，不擅自修改账号。

#### Scenario: Confirmed marker lacks ownership evidence
- **WHEN** 历史账号有确认时间但无原生验证证据，邮箱可能错填、属于他人、共享或被回收
- **THEN** 标为可信度未知，分析真实邮箱持有者通过恢复取得原身份及业务权限的风险；保留原登录/资产，恢复生产开放须先有批准处置或明确运营风险接受，不自动重验或补标；本期47账号按运营风险接受正常处理，不宣称邮箱归属已验证。

#### Scenario: Recovery APIs are already reachable
- **WHEN** 网页尚无相应按钮但原始/recover、/otp、/magiclink、GET/POST /verify或邮箱/身份变更入口已开放
- **THEN** 不宣称未展示按钮即安全关闭，记录现有暴露和最小原生/既有反代措施供批准；只读分析不授权生产阻断，风险未知继续作为启用门禁。

### Requirement: Review registration interaction before implementation

系统 SHALL 沿用现有暗色表单、按钮、字段错误和密码强度约定，提供待验证、重发、编辑邮箱及返回登录状态；新增交互先提供可点击稿评审，实际主链路通过真浏览器验收后才声明交付完成。

#### Scenario: Pending verification is recoverable
- **WHEN** 用户遇到发码限流、网络失败、错码或刷新返回待验证流程
- **THEN** 显示当前状态和安全下一步，不白屏、不显示假登录成功，不持久保存密码/验证码。
