# password-credential-management Specification

## Purpose

采用原生Auth方案A保障普通用户最终原密码校验、接受近期会话OTP豁免与recovery权限，明确成功通知、全局退出、有限残留及原始邮箱变更风险，不以网页替代服务端保证，不新增定制认证设施。

## Requirements

### Requirement: Enforce native password change policy

系统 SHALL 对有密码的password grant普通会话（非Auth原生IsRecovery类）在最终更新入口验证current_password，启用原生重新认证；接受session创建后24小时内nonce豁免，超过窗口要求有效nonce。固定版本OTP/MagicLink/Recovery会话属于原生恢复类，不能承诺所有OTP会话也必验原密码；其范围及风险必须实测记录。不修改Auth源码、定制镜像或新增认证网关强制每次OTP。

#### Scenario: Incorrect current password at any session age
- **WHEN** 近期或超过24小时的有密码password grant、非原生恢复类会话直接PUT /user缺少或提供错误current_password
- **THEN** Auth拒绝更新；先前独立原密码请求或网页布尔标记不能代替最终校验，recovery原生例外另测。

#### Scenario: Recent session changes without OTP
- **WHEN** 当前普通session在原生近期窗口内，提交正确原密码和合规新密码但无nonce
- **THEN** 原生允许更新属于预期；重登取得近期窗口亦不判绕过，触发原生成功通知及网站全局退出流程。

#### Scenario: Older session requires reauthentication
- **WHEN** 普通session超过24小时并请求改密，包含刷新同一session及窗口边界样本
- **THEN** 无效/缺失nonce被拒绝；正确原密码和有效绑定邮箱nonce才成功，刷新不会被页面误当重新登录。

#### Scenario: Authoritative success and unknown response
- **WHEN** Auth明确更新成功，或更新请求超时未确认
- **THEN** 前者才显示密码成功并退出；后者显示结果未知，不以资料回读、额外登录或自动重复改密推测结果。

### Requirement: Challenge bound email only when native policy requires it

系统 SHALL 保留原密码/新密码/确认表单，由Auth安全响应驱动需要时的reauth发码及nonce补交，不对所有近期会话强制OTP；邮件目标由Auth当前用户派生，不接受任意目标覆盖。密码/码不持久化、不进URL/日志。

#### Scenario: Native challenge requested
- **WHEN** 提交收到确定的reauthentication_needed并由用户选择发码
- **THEN** Auth向绑定邮箱发码，界面提供冷却、错误及补交；缺码/错码不绕过旧session策略，未知结果不自动重试改密。

#### Scenario: Arbitrary target or foreign proof
- **WHEN** 客户端替换邮箱/user.id或提交另一用户nonce
- **THEN** 不能改变已认证目标或更新其他用户，失败不修改现有密码/业务权限。

### Requirement: Recover using native authenticated session

系统 SHALL 使用原生recovery发码/验码及签发会话更新对应用户密码，无须原密码；接受该JWT的实际认证权限，不宣称仅可改密、同浏览器绑定或天然只能更新一次，不用admin能力/公共邮件OTP替代。

#### Scenario: Valid recovery updates the owner
- **WHEN** 邮箱持有者完成recovery验码并提交合规密码
- **THEN** 更新该会话用户，新密码可登录、旧密码被拒绝，触发原生成功通知，并执行网站global退出。

#### Scenario: Forged recovery or mismatched account
- **WHEN** 普通会话伪造recovery metadata，或A凭证搭配B邮箱/user.id
- **THEN** 不能伪造原生恢复例外或更新B；不靠前端状态判定恢复身份。

#### Scenario: Native recovery reuse is measured
- **WHEN** 持有者跳过网站退出、刷新会话或用有效恢复JWT再次请求更新/业务API
- **THEN** 记录原生许可及豁免/消费边界；有效期内的原生复用不要求定制单次化，跨账号或超出实测有效边界则阻断。

### Requirement: Isolate recovery interaction from normal session

系统 SHALL 使用仅内存的临时恢复客户端，保持主SDK正常登录存储与业务初始化隔离；取消/刷新清理临时秘密，不将本地清理冒称服务器已撤销。

#### Scenario: Recover A while B is logged in
- **WHEN** B在主客户端登录，用户进入A恢复流程
- **THEN** 不覆盖B存储/公会，不触发A普通初始化，更新/退出均由A客户端执行，不错撤B；A完成后清理已完成编排，B仍能继续普通改密。

#### Scenario: Browser cannot coordinate shared sessions
- **WHEN** 浏览器缺少WebLocks，无法安全协调不同标签的主SDK会话写入
- **THEN** 新增邮箱验证、修改和找回密码操作在发出Auth请求前明确拒绝并提示升级浏览器；保留已有密码登录，不以不安全降级宣称相同隔离保证，也不回退到省略最终原密码的修改流程。

#### Scenario: Cancel or reload recovery
- **WHEN** 恢复被取消、刷新或交互超时
- **THEN** 内存凭据清除、不会自动进入主站；取消尝试撤销自己的恢复session，失败单独提示；已提交的改密请求不得因取消重置而丢失成功结果或退出步骤。刷新不等于服务端撤销，剩余有效性按实测边界说明。

### Requirement: Measure native OTP replay and concurrency

系统 SHALL 验证signup、email、recovery、magiclink及reauth的邮箱、令牌家族、过期、重发、消费、会话AMR和并发语义，保留Auth真源；接受固定原生类型兼容关系，不宣称跨type必然拒绝；不得将码一次消费扩大为session只能改一次密码，不新增锁/OTP库或修改Auth源码。

#### Scenario: Interleaved purposes and concurrent changes
- **WHEN** 多种发码交错，错原密码后重用nonce、同码并发验码或恢复会话并发更新
- **THEN** 记录原生实际接受矩阵、消费/失败结果、签发AMR及安全中文反馈；兼容类型的接受不是漏洞修复指令，跨账号或不满足实际权威策略的更新不可通过，不要求额外原子化/用途隔离。

### Requirement: Perform native global logout with finite access bounds

系统 SHALL 在网站普通/恢复改密成功后显式执行原生global signOut并核对结果，撤销该账号全部refresh（含当前）后回登录。接受经实测的access有限残留；更新与退出非原子，跳过退出不宣称已完成撤销，不承诺即时全通道失效。

#### Scenario: Global logout completes
- **WHEN** 两浏览器及恢复会话在更新后完成global退出，再使用旧refresh/access
- **THEN** 旧refresh均拒绝；Auth读写、Node、REST/RPC的旧access按记录的TTL/缓存/容差上界验证，不无限期保留权限。
- **AND** 只读本人通知RPC在Node验真与本人参数白名单校验后保留调用者JWT，真实SQL的auth.uid与用户一致；表写代理继续既有服务身份和授权，不扩展任意RPC/跨账号访问。

#### Scenario: Update succeeds but logout fails or is skipped
- **WHEN** 密码更新已确认而退出网络失败，或原始API调用者不执行退出
- **THEN** 分别记录密码与退出结果及原生剩余会话；网站仅重试退出、不重复改密，不将此伪装为原子全局撤销保证。

### Requirement: Audit direct email and identity changes

系统 SHALL 核查原始Auth邮箱/身份变更入口及其与恢复权限的组合，保持经验证的原生secure email change策略；隐藏界面不构成禁止API。存在接管旁路且处置未定时阻断生产开放，不自行增加换绑后台或第五份中文模板。

#### Scenario: Direct email update with active session
- **WHEN** 普通或recovery会话直接改email，含email+password组合、仅新邮箱证明、并发或autoconfirm差异
- **THEN** 验证旧/新邮箱确认要求、事务/通知目标和失败边界；不能在没有证据时宣称原密码策略也保护所有邮箱更新。

#### Scenario: Other exposed identity routes
- **WHEN** 已开启的identity链接、匿名转换、SSO或metadata更新被直接调用
- **THEN** 记录真实权限、邮件与风险，普通用户不能自升权限；超出已接受原生边界的风险有批准处置，不能只测网站按钮。
