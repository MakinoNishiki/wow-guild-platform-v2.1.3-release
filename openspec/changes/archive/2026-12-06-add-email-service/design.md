# Design

## Context

本设计引用[开发规范](../../../../docs/开发规范.md)与[问题与需求清单](../../../../docs/问题与需求清单.md)，遵守密钥纪律、零前端构建和不顺手重构要求。动机见 proposal。分析基线：2026-12-05，HEAD `e724599`；仅源码和已有 SQL 核对，未读取真实 `.env`、账号后台、数据库或生产配置。

| 现状 | 证据与结论 |
|---|---|
| 应用架构 | `package.json`：Node >=18、无 npm 依赖、`node --test`；`server.js`：原生 http/https；前端 `js/app.js`/`js/cloud.js` 为 Vanilla SPA。邮件只放服务端。 |
| 配置来源 | `server.js` 的 `loadDotEnv()` 启动时补缺，系统环境优先；另有 `loadEnv()` 的 Coze 取值路径，现有 Supabase getter 有 COZE 前缀兼容。不为邮件复制解析器或自动依赖 Coze。 |
| 公开配置 | `getSupabaseConfig()` 及 GET `/api/supabase-config` 仅返回 URL/anonKey；静态服务显式白名单不含 lib、test、docs、openspec、.env。保持该边界。 |
| 认证 | `js/cloud.js` 的 cloudSignIn/cloudSignUp 使用 Supabase Auth；verifyCurrentPassword 走 GoTrue token；updatePassword 用 auth.updateUser；`js/app.js` 的 changePassword 负责改密后登出。未发现项目自建邮件验证码服务。源码不能确认线上确认邮箱开关、SMTP 提供商或模板。 |
| 服务端授权 | `server.js` 中 verifyTokenCached、hasGuildPermission 和 authorizeProxyRequest 提供已有 JWT/公会权限；资源后台检查 app_metadata.role。邮件基础模块不新增身份体系，也不从邮箱地址推导授权。 |
| 数据库 | `sql/schema_baseline_v1.sql` 的 notifications 是站内通知，绑定 user_id/guild_id；SQL55 的 housing_community_notifications 是举报回执，SQL59 调整通知权限。均不是通用邮件任务或送达记录，不复用其已读状态表示邮件已发送。未发现邮件专用表/迁移。 |
| 公共服务习惯 | `lib/wowToken.cjs` 的工厂/依赖注入、`lib/itemIcons.cjs` 及 `lib/resources/` 的独立服务模块可参考；`test/server-security.test.js` 已覆盖静态边界和通知 RPC。没有通用邮件服务或通用供应商客户端可直接复用。 |
| 工作流 | OpenSpec 2.2.0、spec-driven、中文正文/英文结构与 SHALL；主 specs 为空，资源管理为在途独立 Change。 |

## Goals / Non-Goals

目标是稳定的“已渲染邮件 → 投递受理结果”服务端边界。模块不查询用户邮箱、不判断场景是否发送、不参与业务事务。业务层负责授权、收件人选择、正文可信性、幂等键生命周期与是否重试。一期不自动挂到任何现有业务操作。

非目标见 proposal；尤其不改 Supabase SMTP、Auth hook、注册/改密行为，不建数据库表，不把发送失败回滚成既有业务保存失败。不承诺必达、永久去重或业务与邮件原子提交。

## Decisions

2026-12-05：运营已确认整体架构及D1–D6，授权本节修订后直接开发；下述“建议/待实施”指设计基线，不再是需重复请求的开发批准。真实发信仍另需授权。

### D1. REST 适配而非 SDK 或 SMTP

建议使用内置 `node:https` 调用固定 `https://api.resend.com/emails`，POST JSON，Authorization Bearer；发件人与内容按供应商字段映射。原生方案符合仓库无 npm 依赖现状，便于限制响应体、禁止重定向和销毁连接。官方 SDK 可简化映射但新增依赖且本期只用单一端点；SMTP 会混入 Auth 配置与另一套传输错误语义，因此不选。不是创建通用 HTTP 框架或多供应商策略引擎。

### D2. 文件与依赖边界（一期实现结构）

```text
lib/email/
├── index.cjs                  createEmailService 工厂、sendEmail 编排与安全结果
├── config.cjs                 只读环境配置及默认发件人
├── validation.cjs             规范化与字段/大小边界
├── resend.cjs                 固定上游请求、截止与响应处理
├── errors.cjs                 安全错误及供应商分类
└── docs/README.md             模块树、责任与配置/调用约定
test/email/
├── service.test.cjs           输入、结果、幂等与日志契约
├── transport.test.cjs         请求/响应、断流、硬超时与单次结束
└── docs/README.md             测试范围、运行命令与禁止真实发送
scripts/email/
├── smoke.cjs                  人工授权后才可执行的单封真实联调
├── example.cjs                离线业务调用示例
└── docs/README.md             命令、授权门槛与结果判定
```

index → config/validation/resend；resend 不依赖 server.js、Supabase、前端或数据库。服务端调用方 → index；后续通知中心 → 渲染/规则层 → index。每个目录控制文件规模，文件目标 <800 行。模块导入不读文件、不启动服务、不发送请求；工厂注入 env（默认 process.env）、request（默认 https.request）、logger、计时依赖以离线测试。工厂创建时捕获配置快照，环境变更需重建实例/重启；不引入运行期配置中心。业务路由未来在现有 loadDotEnv 后创建实例，不改环境解析器，不导入 server.js 避免启动副作用。

### D3. 统一调用契约

`createEmailService(options).sendEmail(message)` 返回 Promise；调用方不接触供应商响应对象。message 仅允许 `to, subject, html, text, from, idempotencyKey`，未知字段拒绝。

| 字段 | 一期约束 |
|---|---|
| to | 必填，单个裸邮箱字符串或非空数组，1–50 个；trim 后校验，每地址最长254字符；保留顺序与原大小写，不默默去重；不支持显示名、逗号列表、CR/LF/NUL/控制字符、Unicode 邮箱或地址组；域名须为普通 DNS 形式。 |
| subject | 必填非空字符串，trim 后1–200字符；拒绝控制字符。 |
| html / text | 至少一个 trim 后非空字符串，可同时提供；传输保留原内容，不自动模板渲染/转义/裁剪；可选字段显式空字符串拒绝；未提供的字段不传。 |
| from | 可选对象 `{email, name?}`；email 使用同一裸邮箱校验，name 若提供需 trim 后非空且≤100字符、无控制字符/尖括号/双引号；省略整个 from 使用默认，覆盖 email 且省略 name 则只发裸地址，不拼接默认名字。 |
| idempotencyKey | 可选字符串，1–256个可打印 ASCII 字符且不含空白；精确透传，不trim、不自动生成；不得含邮箱/令牌等个人或秘密信息。 |

JSON 序列化后的 UTF-8 请求体上限1 MiB（项目自定保守上限，非供应商额度）；上游响应体上限64 KiB。以上为明确的一期 API 子集，不实现完整 RFC 邮箱解析器。收件人数组共用一封邮件，地址彼此可能可见；示例使用单收件人，业务须逐人构造单独邮件才能隔离收件人。

合法发件名称中的逗号、分号、括号、反斜杠等地址语法标点须使用quoted display-name，反斜杠正确转义；默认配置与单次覆盖使用同一格式函数，不能把合法名称拼成多个地址。

对原始邮箱、subject、from.name、API Key等头部相关字段，先拒绝C0/C1控制字符，再trim或任何规范化，不能把首尾CR/LF悄悄删掉后放行。正文允许正常换行，但禁止NUL；正文不入日志。

成功返回 `{provider:'resend', status:'accepted', messageId}`，messageId须匹配UUID形式（8-4-4-4-12位十六进制，忽略大小写，不trim），不满足则返回EMAIL_PROVIDER_RESPONSE/unknown，且不记录原ID。此限制保护允许进入日志的ID字段，不是供应商完整响应格式的断言；供应商未来更改ID格式须先评审再调整。只表示请求已受理，不表示已到达邮箱。非2xx或2xx缺ID、无效JSON均不得返回accepted。

失败统一拒绝 Promise，抛受控 EmailDeliveryError，仅含安全中文 message、code、可选 httpStatus、retryable、deliveryState（`not_sent|rejected|unknown`）。不附供应商原文、请求体、原始 cause 或凭据。retryable 是人工/上层决策提示，不触发自动重试，也不等于允许无键重发。

### D4. 配置与退化

| 环境变量 | 默认 / 校验 |
|---|---|
| RESEND_API_KEY | 无默认；trim 后必须非空且无控制字符，不校验固定前缀/长度，不在文档填写实值。 |
| EMAIL_FROM_ADDRESS | 未设置时 noreply@ddctl.com；显式空值或非法邮箱为配置错误。 |
| EMAIL_FROM_NAME | 未设置时 DDCTL；显式空值或非法显示名为配置错误。 |
| EMAIL_TIMEOUT_MS | 未设置时10000；仅允许1000–30000的十进制整数字符串，空/小数/NaN/负值拒绝。 |

沿用启动脚本/系统环境或项目现有 `.env` 读取路径；模块不再打开 `.env`，不扩公开配置 API。缺失/非法配置在调用发送时返回 EMAIL_CONFIG，零网络请求；模块导入与实例创建不会使主站启动失败。无邮件调用的环境无需配置 Key，不能静默假成功或打印 Key。配置优先于输入校验；然后校验输入再发请求。可选 from 不能绕过无效基础配置。默认发件地址来自用户已验证域；覆盖地址仍须由运营在 Resend 完成域验证，供应商拒绝按上游错误处理，一期不建发件人数据库。

### D5. 超时、幂等与错误表

从发起请求前启动单一硬截止，涵盖 DNS/TCP/TLS、上传、响应头及响应体；到期 destroy 请求/响应，清理计时器与监听，保证 Promise/日志只结束一次。不是仅 req.setTimeout 的空闲超时。禁止跟随3xx，不把 Bearer 转发到其他地址；无重试、无发送队列。

request创建、end写入、响应解析/数据处理等同步抛错也转换受控错误。请求和响应均保留error接收器直到对象生命周期结束（不能清掉后让迟到error成为未捕获异常）；结束后停止数据处理并清除截止计时器。请求error、响应error/aborted、未end提前close和不完整响应均按EMAIL_NETWORK/unknown处理；迟到response仍须装error接收器并安全销毁，迟到事件不得二次settle或日志。传输操作不把异常抛出事件回调，不允许发送异常导致主进程退出。

| 条件 | code / deliveryState / retryable |
|---|---|
| 配置失败 | EMAIL_CONFIG / not_sent / false |
| 参数/大小失败 | EMAIL_VALIDATION / not_sent / false |
| 401；403 restricted_api_key/suspended_api_key | EMAIL_PROVIDER_AUTH / rejected / false |
| 403 invalid_permission | EMAIL_PROVIDER_PERMISSION / rejected / false |
| 403 validation_error且已知域名未验证/测试域限制文案 | EMAIL_DOMAIN_UNVERIFIED / rejected / false |
| 其他403 | EMAIL_PROVIDER_REJECTED / rejected / false |
| 400/422 | EMAIL_PROVIDER_REJECTED / rejected / false |
| 409 invalid_idempotent_request | EMAIL_IDEMPOTENCY_CONFLICT / rejected / false |
| 409 concurrent_idempotent_requests | EMAIL_IDEMPOTENCY_BUSY / unknown / true |
| 429 rate_limit_exceeded | EMAIL_RATE_LIMIT / rejected / true |
| 429 daily_quota_exceeded | EMAIL_DAILY_QUOTA / rejected / false |
| 429 monthly_quota_exceeded | EMAIL_MONTHLY_QUOTA / rejected / false |
| 其他429 | EMAIL_LIMIT_UNKNOWN / rejected / false |
| 5xx | EMAIL_PROVIDER_UNAVAILABLE / unknown / true |
| 网络异常/断流 | EMAIL_NETWORK / unknown / true |
| 硬截止 | EMAIL_TIMEOUT / unknown / true |
| 重定向、其他状态、超大响应、2xx坏JSON或缺ID | EMAIL_PROVIDER_RESPONSE / unknown / false |

供应商name用于白名单分类；域名错误因共享validation_error而仅在403下识别官方已知文案，不保留/透传message，未知403不猜域名故障。其他409归入EMAIL_PROVIDER_REJECTED/rejected/false。日/月额度需等重置或调整套餐后由人工决定恢复，不做短期重试；未知429不冒称频率限制。所有失败均无内部自动重发。超时或网络错误即使实际未发出，也保守使用unknown。上层对unknown的恢复必须人工核对或在供应商有效期内携带完全相同请求和同一键，不得换键盲重发。

非2xx的响应即使不是JSON，仍用HTTP状态作上述安全fallback（401凭据、403拒绝、429未知限制、5xx不可用），不因代理HTML错误页丢失状态语义；2xx坏JSON才归响应异常。

幂等键透传 `Idempotency-Key`，缺省不发送该头，不伪造跨请求去重。供应商目前保留24小时，超期可能再次发送；同键不同内容冲突不改键重发。一期无本地持久去重、跨业务原子性、持久重试或到达跟踪。官方来源见 References，实施时重新核对供应商约束。

### D6. 日志与认证隔离

每次 sendEmail 最终输出至多一条白名单结构日志：本地随机 correlationId、provider、outcome、durationMs、recipientCount、errorCode、httpStatus、成功 messageId（字段缺失则省略）。禁止记录完整或部分收发地址、标题、HTML/text、Key/JWT、请求/响应原文、幂等键、原始错误堆栈。优先不记录地址而非掩码；logger 抛错不改变投递结果，也不再打印原始对象。日志是运行诊断，不是持久发送记录或 WBTrack 业务埋点，不新增 analytics 事件。

无通用 HTTP 发信端点，匿名/普通账号/超管均不能从浏览器提交任意邮件。未来接入业务路由时复用 JWT + 该业务的权限，不用“已登录”替代业务授权；不为服务内部调用伪造用户 JWT。不触碰 Auth 密码、验证码、确认邮箱或 SMTP 配置；即便 Auth 未来也选 Resend SMTP，仍由 Auth 生成认证邮件，本模块不得重复发送。

### D7. 扩展方向只留组合边界

后续独立 Change 可增加：模板持久化与变量转义 → 预览/测试发送授权；场景到模板的绑定与启用规则；发件人验证规则与按账号隐私选择收件人；发送记录/outbox、补偿与webhook。它们构造相同 message 并消费 accepted/受控错误；一期不增加 templateId、sceneKey、userId 参数，不创建空表、基类或插件注册表。历史站内 notifications 原样沿用，不因邮件基础模块出现第二份业务真源。

未来邮件模板、业务场景及发送规则由项目自身管理，不使用Resend模板管理作为产品真源；Resend只负责投递。认证邮件后续由Supabase Auth接入Resend，验证码的生成、存储、有效期及校验始终归Auth；Send Email Hook是未来专项候选，不在本期实现，不能创建平行验证码服务。

### D8. 独立联调门槛

新增scripts/email/smoke.cjs，只消费进程环境，不自动读取.env。无`--send-authorized`必须在创建邮件服务前退出且零请求；即便配置Key也不例外。获人工明确授权后，人工提供EMAIL_SMOKE_TO、EMAIL_SMOKE_SUBJECT、EMAIL_SMOKE_TEXT、EMAIL_SMOKE_IDEMPOTENCY_KEY及显式开关；仅支持单收件人、一封纯文本，无自动循环/重试。脚本只输出accepted与消息ID或受控错误code/state，不输出地址、正文、Key或原始异常。授权标志是防误触门槛，不代替实际人工授权记录。默认npm test不运行真实发送路径；测试以子进程验证无授权/参数不全不发信及导入零副作用。离线example另用注入传输运行。实际投递/到达/垃圾箱情况本次未验证。

以下为API调用示意，email由受信任组合层注入，收件地址为保留示例域，不能作为真实发送目标。可运行离线示例见scripts/email/example.cjs，配置及真实联调门槛见scripts/email/docs。

```js
// ---- 服务端调用示意：调用前已完成具体业务权限检查 ----
async function exampleNotice(email) {
  try {
    return await email.sendEmail({
      to: 'reviewer@example.com',
      subject: '业务通知示例',
      html: '<p>这是一封已渲染的示例邮件。</p>',
      text: '这是一封已渲染的示例邮件。',
      idempotencyKey: 'example-notice/operation-001',
    });
  } catch (error) {
    // 交由业务处理安全错误码；unknown不得换键盲重发。
    return { status: 'failed', code: error.code, deliveryState: error.deliveryState };
  }
}
```

## Risks / Trade-offs

- [国内出口访问供应商波动] → 有界截止与unknown语义；上线前核对实际服务进程出口，不以运营个人发送测试替代服务端联验。
- [受理不等于送达、超时可能已发送] → 明确accepted/unknown；使用稳定业务幂等键，不自动重试；必达及事务一致性另立outbox方案。
- [配置错误拖垮主站] → 导入零副作用、发送时受控失败、无新增业务触发；回归认证和公开配置白名单。
- [任意from未验证、配额/限流] → 上游受控错误；一期不承诺覆盖地址均可发送，不写死套餐额度。
- [日志泄露与测试误发] → 日志白名单、注入离线transport、禁止测试读取真实.env；文档示例不可导入即发送。
- [现有环境读取职责集中且有两条来源] → 邮件只消费env，不扩大重构；是否统一配置模块记为候选待审核，收益是统一优先级，依赖是跨服务兼容评审，本次不实施。
- [现有密钥钩子没有专门识别Resend Key] → 不能宣称钩子已覆盖；一期文档/交付人工核对无实值。通用密钥扫描增强另行评审，不修改现有钩子。

## Migration Plan

本次没有部署或迁移。人工已授权一期开发：实现模块和离线测试 → 补充配置/示例与安全回归 → 独立审查并修复 → 交付。无SQL、无数据转换、无需前端缓存号变化。未来获部署授权时配置进程环境并重启，先验证旧功能仍可用；真实发送只能使用当次明确授权的测试收件人、内容与数量，不能把现有测试背景视为新发送授权。回退可撤销模块使用方/配置并恢复代码，已被Resend受理的邮件无法撤回；一期无业务使用方，无历史数据迁移。

## Open Questions

以下是可延后核对的运行事实，不改变一期规格或任务边界：

1. 实施/发布时进程由什么入口注入环境，实际出口能否连接api.resend.com？只需脱敏结论，不索取Key。
2. 当前自托管/托管Auth的确认邮箱开关、SMTP提供商与自定义模板是什么？仅在未来获授权认证专项时检查，不以未知为由新增认证邮件逻辑。
3. 首次真实服务端联验使用哪个运营控制的邮箱、标题与发送数量？未明确授权前只跑离线测试。

已获确认：D1原生REST、D3一期参数子集/大小限制、D4环境变量命名、D5无自动重试、D6仅内部接口。若未来要求HTTP入口或认证邮件接管，必须另行修订规格和任务；本期不做。

## Verification

| 验收组 | 必须提供的证据 |
|---|---|
| 配置 | 缺Key、空覆盖值、非法timeout、默认from、实例快照、导入/创建零请求；失败不影响主站。 |
| 输入 | 单/多收件人、空列表、非法邮箱、控制字符、标题边界、两种正文及组合、from覆盖、未知字段、1MiB边界；失败零请求。 |
| 协议 | 固定URL/POST/Bearer/JSON字段、可选幂等头、2xx+UUID、非UUID的ID（邮箱/Key/换行/超长文本）拒绝且不入日志、同键重复交给替身供应商、冲突/并发409、401/403/422/429/5xx。 |
| 故障 | DNS/连接不回调、TLS停滞、响应体停滞、socket错误、超大/坏JSON/缺ID、晚到回调；截止清理、单次结束、无重试。 |
| 安全 | 注入恶意响应含Key/地址/正文验证日志及Error无泄露；logger失败不覆盖发送结果；lib/.env不可静态访问、公开配置字段不增。 |
| 兼容 | npm test及server安全测试；实施涉及认证时须在隔离环境真浏览器核对登录/注册/改密/登出，不触发新邮件；不得将本次静态分析说成实测。 |

## References

2026-12-05只读核对：[发送端点及字段](https://resend.com/docs/api-reference/emails/send-email)、[幂等窗口与请求头](https://resend.com/docs/dashboard/emails/idempotency-keys)、[错误类型](https://resend.com/docs/api-reference/errors)。这些资料支持协议选择；1MiB、timeout范围、邮箱语法子集与日志字段是本项目建议，不是供应商限制。
