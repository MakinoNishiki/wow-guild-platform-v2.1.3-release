# email-delivery Specification

## Purpose

为受信任的服务端业务提供统一邮件投递能力，将邮件内容与业务授权、模板及场景规则分开，集中约束配置、参数、超时、幂等和安全日志，使调用方能可靠区分供应商已受理、明确拒绝及结果未知，同时保持既有认证和站内通知业务独立运行。

## Requirements

### Requirement: Server-only delivery boundary

系统 SHALL 仅向受信任服务端调用方提供邮件发送能力；一期不提供浏览器可调用的任意邮件发送端点，不增加既有业务邮件触发器，不替代调用业务的身份和权限检查。

#### Scenario: Authorized backend composition
- **WHEN** 受信任服务端调用方完成其业务授权并提供合法邮件
- **THEN** 邮件服务仅处理发送，不自行查询账号、公会或收件人资料，也不创建新的用户身份。

#### Scenario: Browser cannot send arbitrary messages
- **WHEN** 匿名用户、普通账号或超管从浏览器尝试提交任意邮件发送请求
- **THEN** 系统没有本Change提供的HTTP发送入口，不向浏览器暴露供应商Key或服务器内部模块。

### Requirement: Server configuration and defaults

系统 SHALL 从服务端环境取得API Key、默认发件地址/名称及超时配置；未设置的发件地址和名称分别为noreply@ddctl.com、DDCTL，超时默认10000ms。Key不得为空；显式空的发件配置和非1000–30000整数毫秒超时均为配置错误。配置不得进入公开配置响应或静态资源。

#### Scenario: Use default sender
- **WHEN** Key有效，未设置发件配置，调用方省略发件人
- **THEN** 使用DDCTL作为发件人名称、noreply@ddctl.com作为发件地址发送。

#### Scenario: Invalid configuration is isolated
- **WHEN** Key缺失、发件配置非法或超时为小数/空值/越界值时调用发送
- **THEN** 发送返回EMAIL_CONFIG且标记not_sent，不发网络请求；导入或创建服务不阻断原应用启动及认证。

#### Scenario: Configuration is stable per instance
- **WHEN** 实例创建后环境变量发生变化
- **THEN** 该实例沿用创建时快照，配置说明明确重建实例或重启后生效，不运行期读取.env文件。

### Requirement: Validated message contract

系统 SHALL 接受收件人、标题、HTML和/或纯文本、可选发件人及幂等键，拒绝未知字段。收件人为单个裸邮箱或1–50项数组，邮箱trim后≤254字符且符合普通ASCII邮箱及DNS域名形式；标题trim后1–200字符；正文至少一种非空。地址、标题不得含控制字符；序列化UTF-8请求体不得超过1MiB。

#### Scenario: Reject controls before normalization
- **WHEN** 原始地址、标题、发件人名称或API Key的首尾含CR/LF、制表符等C0/C1控制字符
- **THEN** 在trim前拒绝，分别产生EMAIL_VALIDATION或EMAIL_CONFIG，不能通过规范化移除后发送；正文允许正常换行但NUL须拒绝。

#### Scenario: Supported content combinations
- **WHEN** 合法邮件分别只提供HTML、只提供纯文本或同时提供两者
- **THEN** 三种组合均可发送；保留正文原内容，不自行生成业务模板，不丢弃任何已提供的正文版本。

#### Scenario: Normalize recipients without changing intent
- **WHEN** 提供含首尾空白的合法单邮箱或多邮箱数组
- **THEN** 地址trim后发送，数组保持顺序与大小写，不隐式去重；文档说明多收件人可能相互可见。

#### Scenario: Reject malformed input before dispatch
- **WHEN** 输入含空数组、超过50项、非法邮箱、显示名邮箱/逗号列表、控制字符、空标题、无正文、显式空正文、未知字段或超过1MiB的序列化内容
- **THEN** 返回EMAIL_VALIDATION及not_sent，零网络请求，不裁剪正文或收件人后继续发送。

### Requirement: Optional sender override

系统 SHALL 支持服务端调用方用单个邮箱及可选名称覆盖发件人，未覆盖时使用配置默认值。覆盖邮箱使用收件人同等格式校验；名称若提供须trim后1–100字符且无控制字符、尖括号或双引号。覆盖不保证供应商已验证该域名，也不得绕过无效基础配置。

#### Scenario: Override without a display name
- **WHEN** 调用方提供合法覆盖邮箱但未提供名称
- **THEN** 使用该裸地址，不拼接默认DDCTL名称。

#### Scenario: Quote sender display name safely
- **WHEN** 默认或覆盖发件名称含合法逗号、分号、括号或反斜杠
- **THEN** 正确引用并转义显示名，保持单一发件邮箱，不形成多个地址；控制字符和原始双引号仍拒绝。

#### Scenario: Reject invalid sender locally or by provider
- **WHEN** 覆盖邮箱或名称格式非法，或合法覆盖地址被供应商因域名未验证而拒绝
- **THEN** 前者在本地返回EMAIL_VALIDATION且零请求，后者返回受控供应商拒绝错误，不报告成功或暴露供应商原文。

### Requirement: Provider acceptance result

系统 SHALL 仅在供应商返回2xx和合法JSON内UUID形式消息ID时返回provider=resend、status=accepted及messageId；ID须为8-4-4-4-12位十六进制（大小写均可），不trim。该结果仅代表受理，不表示已送达或已阅读。失败不得返回成功占位结果。

#### Scenario: Provider accepts message
- **WHEN** 上游返回2xx及符合UUID形式的字符串消息ID
- **THEN** 返回受控accepted结果，不暴露完整响应对象，不写数据库或站内通知已读状态。

#### Scenario: Invalid success response
- **WHEN** 上游返回2xx但响应为空、JSON损坏、没有消息ID或ID为非UUID（包括邮箱、Key、换行或超长文本）
- **THEN** 返回EMAIL_PROVIDER_RESPONSE与unknown，不宣称投递成功，原ID不进入错误对象或日志。

### Requirement: Explicit idempotency semantics

系统 SHALL 将可选幂等键精确传给供应商；键需为1–256个无空白可打印ASCII字符。未提供时不生成键、不承诺去重，不提供本地持久去重。调用说明 MUST 明确供应商当前24小时窗口及同一逻辑邮件重试保持键和全部内容一致，超期可能重复发送。

#### Scenario: Repeat identical logical message
- **WHEN** 调用方在有效窗口内重复提交同键同内容邮件
- **THEN** 每次按原键提交并采用供应商返回结果，由供应商执行窗口内去重；服务本身不冒充永久去重记录。

#### Scenario: Conflicting or concurrent key
- **WHEN** 供应商返回同键内容冲突或同键请求仍处理中
- **THEN** 前者返回EMAIL_IDEMPOTENCY_CONFLICT/rejected且retryable=false，后者返回EMAIL_IDEMPOTENCY_BUSY/unknown且retryable=true；均不换键或自动重试。

#### Scenario: Key omitted or invalid
- **WHEN** 调用方不提供键，或显式提供空键/超长键/含控制字符的键
- **THEN** 缺省时不发送幂等头，非法时返回EMAIL_VALIDATION且零请求，不擅自修剪或替换键。

### Requirement: Bounded execution and single completion

系统 SHALL 为每次发送设置覆盖DNS、连接、TLS、上传、响应读取的总截止，响应体限制64KiB；到期或超限终止底层请求并清理资源。不得跟随重定向、转发凭据到其他地址或内部自动重试；每次调用只完成一次。

#### Scenario: Synchronous exception and premature close
- **WHEN** 创建请求/写入同步抛错，或请求error、响应error/aborted、end前close、不完整响应出现
- **THEN** 返回EMAIL_NETWORK/unknown，不在事件回调抛出原始异常；迟到response/error仍被安全接收，主进程继续运行，调用与日志仅结束一次。

#### Scenario: Connection or response stalls
- **WHEN** 连接未建立或响应体未读完时达到配置截止
- **THEN** 返回EMAIL_TIMEOUT/unknown及retryable=true，终止请求；后续迟到事件不改变结果，也不额外输出结束日志或重发。

#### Scenario: Unexpected redirect or oversized response
- **WHEN** 上游返回重定向或响应体超过64KiB
- **THEN** 返回EMAIL_PROVIDER_RESPONSE/unknown及retryable=false，不跟随Location、不泄漏Key，不继续无界读取响应。

### Requirement: Safe classified failures

系统 SHALL 以受控错误拒绝失败调用，含安全中文提示、稳定错误码、可选HTTP状态、retryable及deliveryState。配置/参数错误为not_sent；供应商明确拒绝为rejected；网络、截止、5xx及不可判定响应为unknown。错误对象不得保留原始请求、响应、凭据或原始cause；retryable不触发重发。

#### Scenario: Explicit provider rejection
- **WHEN** 上游返回401或403已知凭据错误、403 invalid_permission、403已知域名未验证validation_error、400/422或未知403
- **THEN** 分别映射EMAIL_PROVIDER_AUTH、EMAIL_PROVIDER_PERMISSION、EMAIL_DOMAIN_UNVERIFIED、EMAIL_PROVIDER_REJECTED，deliveryState=rejected且retryable=false，不透传供应商文案。

#### Scenario: Distinguish request rate and quota limits
- **WHEN** 429响应name为rate_limit_exceeded、daily_quota_exceeded、monthly_quota_exceeded或未知类型
- **THEN** 分别返回EMAIL_RATE_LIMIT、EMAIL_DAILY_QUOTA、EMAIL_MONTHLY_QUOTA、EMAIL_LIMIT_UNKNOWN，均rejected；仅频率限制retryable=true，日/月额度须人工等待重置或调整额度，均不自动重试。

#### Scenario: Uncertain delivery outcome
- **WHEN** 出现网络异常、连接中断或上游5xx
- **THEN** 分别返回EMAIL_NETWORK或EMAIL_PROVIDER_UNAVAILABLE，deliveryState=unknown且retryable=true；说明先核对或用原键同内容在窗口内恢复，不能判定未发送后换键重发。

#### Scenario: Other provider failures
- **WHEN** 上游返回未知409或其他未列明HTTP状态
- **THEN** 未知409映射EMAIL_PROVIDER_REJECTED/rejected/false，其他状态映射EMAIL_PROVIDER_RESPONSE/unknown/false，不透传供应商错误message。

#### Scenario: Non-JSON HTTP errors retain status meaning
- **WHEN** 401、403、429或5xx上游响应是HTML、空体或损坏JSON
- **THEN** 仍按状态fallback为凭据错误、明确拒绝、未知限制或供应商不可用，不保留响应内容；仅2xx坏JSON按成功响应异常处理。

### Requirement: Privacy-preserving operational logs

系统 SHALL 每次调用至多记录一条白名单结束日志，仅含关联ID、供应商、结果、耗时、收件人数、安全错误码/HTTP状态及成功消息ID。不得记录收发地址、标题、正文、API Key/JWT、幂等键、原始请求/响应或堆栈；日志输出失败不得改变发送结果，不创建业务埋点或持久发送记录。

#### Scenario: Provider echoes private content
- **WHEN** 供应商错误或底层异常含邮箱、正文、Key、令牌等资料
- **THEN** 日志及返回错误均只含允许的安全字段，不打印或附加原始异常。

#### Scenario: Logger fails
- **WHEN** 邮件发送已成功或受控失败但日志输出抛错
- **THEN** 调用方仍收到原投递结果，不因日志失败重发或报告相反结果。

### Requirement: Preserve authentication and notification ownership

系统 SHALL 保留Supabase Auth对登录、注册、密码和认证邮件的管理，不新增验证码、确认链接或密码重置实现，不改SMTP配置。站内notifications及家宅举报回执继续其原用途，不充当邮件发送记录；一期不新增数据库表、模板/场景规则中心或业务发送触发点。

#### Scenario: Existing authentication with email unavailable
- **WHEN** 邮件Key未配置或供应商不可达时用户使用既有认证流程
- **THEN** 原Auth调用路径保持独立，不因本服务触发重复邮件、登录失败或会话变化。

#### Scenario: Future notification composition
- **WHEN** 后续获批的通知中心需要渲染模板或决定场景是否发送
- **THEN** 模板、场景及规则由项目管理，独立业务层生成已渲染邮件后调用仅负责投递的Resend适配，不要求本期提前实现模板、开关、收件人查询或持久发送队列。

#### Scenario: Future authentication email integration
- **WHEN** 后续获批由Supabase Auth接入Resend（可另评Send Email Hook）
- **THEN** 验证码生成、存储、有效期与校验继续由Auth负责，本期无hook、SMTP配置或平行验证码机制。

### Requirement: Offline tests and usage documentation

系统 SHALL 提供可替换传输的离线测试，覆盖配置、输入、协议、幂等透传、截止、错误与日志；默认测试不得连接真实Resend、读取真实.env或修改数据库。配置说明与业务示例须说明默认值、权限责任、accepted/unknown区别、Key保密及无自动重试。

#### Scenario: Explicitly authorized real smoke command
- **WHEN** 开发者未取得人工对收件人/内容/一封数量的明确授权，或未显式启用真实发送标志，或所需测试参数不全
- **THEN** 独立真实联调命令不得发送；Key存在也不构成授权。授权后仅单收件人单封发送，输出仅安全受理/失败结果，真实到达须人工邮箱检查并独立记录，默认测试不执行真实发送。

#### Scenario: Run test suite without credentials
- **WHEN** 在没有Key且禁止外网的环境运行邮件测试
- **THEN** 用合成配置及替身传输验证正常和故障行为，不产生真实邮件或业务数据。

#### Scenario: Developer follows example
- **WHEN** 开发者按文档运行替身传输调用示例
- **THEN** 能观察单收件人邮件的受理或受控失败，示例不导入即发送、不修改任何现有业务触发器，并说明真实联验另需明确授权。
