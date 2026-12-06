# 邮件模块（REQ-226）

```text
lib/email/
├── index.cjs       服务工厂与发送编排
├── config.cjs      进程环境快照与默认值
├── validation.cjs  原始控制字符、格式与大小校验
├── errors.cjs      安全错误及供应商错误分类
├── resend.cjs      独立Resend HTTPS Provider
└── docs/
    ├── README.md          配置、调用、结果与职责说明
    └── email.env.example  不含实值的服务端环境模板
```

index依赖config/validation/resend/errors；无前端、数据库或Auth依赖。模块不读取.env、不导入server.js，启动组合层先用既有配置加载器再创建服务。Node >=18、CommonJS、零npm新增依赖。所有文件均为小型源码/文档，不存密钥或真实邮件；默认不注册路由，不触发任何现有业务发信。

## 配置

配置模板：[email.env.example](email.env.example)。Key必须由服务端运行环境注入，不写入前端、公开配置、命令行参数或Git；复制模板不等于可发送。模块只消费process.env（或工厂注入env），不重复解析.env。现有server.js按系统环境优先、.env补缺加载；未来业务组合层应在加载完成后创建实例。独立命令只读其启动时环境，不调用server.js加载器。实例创建时快照，变更需重建/重启；缺配置不影响导入和主站启动，只在发送时报EMAIL_CONFIG。

| 变量 | 默认/规则 |
|---|---|
| RESEND_API_KEY | 必填，先拒绝原始控制字符，再trim，必须为无空白可打印ASCII；不检查固定前缀/长度 |
| EMAIL_FROM_ADDRESS | noreply@ddctl.com；设置后不得为空，必须为裸邮箱 |
| EMAIL_FROM_NAME | DDCTL；设置后trim非空、≤100字符，无控制字符/尖括号/双引号 |
| EMAIL_TIMEOUT_MS | 10000；1000–30000十进制整数字符串，不接受首尾空白、小数或控制字符 |

Provider固定Resend，API根地址固定 `https://api.resend.com`，调用POST `/emails`，不提供任意上游URL环境变量，不跟随重定向；无SMTP配置。默认发件域名已由运营验证；覆盖地址所属域名仍需在Resend验证。

## 业务调用

以下函数由已经完成业务权限校验的服务端调用，不能暴露为“登录即可任意发信”的HTTP端点；不在本期接入现有业务。

```js
const { createEmailService, EmailDeliveryError } = require('./lib/email/index.cjs');
// 在既有环境加载完成后创建；创建不发信，缺Key不阻断启动。
const email = createEmailService();

async function sendApprovedNotice(recipient, operationId) {
  try {
    return await email.sendEmail({
      to: recipient,
      subject: '业务通知',
      html: '<p>已渲染的通知内容。</p>',
      text: '已渲染的通知内容。',
      // 可省略整个from以使用默认发件人；覆盖email但省略name时发裸地址。
      from: { email: 'noreply@ddctl.com', name: 'DDCTL' },
      idempotencyKey: `approved-notice/${operationId}`,
    });
  } catch (error) {
    if (!(error instanceof EmailDeliveryError)) throw error;
    // 只交付安全字段；不要打印邮件、验证码、Key或原始异常。
    return { status: 'failed', code: error.code, deliveryState: error.deliveryState, retryable: error.retryable };
  }
}
```

可立即运行的离线示例：`node scripts/email/example.cjs`。该脚本注入替身网络，不连接Resend，输出accepted只证明本地契约。`createEmailService({env, request, logger, now, setTimeout, clearTimeout})` 可用于隔离测试；生产用默认https.request，注入只应来自受信任组合层，不能来自HTTP输入。

仅支持to/subject/html/text/from/idempotencyKey，未知字段拒绝。邮箱采用ASCII裸邮箱子集（最长254字符、本地部分≤64、DNS域标签），先查C0/C1控制字符再trim；不支持Unicode邮箱、显示名收件人或逗号列表。to为单个字符串或1–50项数组，保留顺序/大小写/重复地址，多地址可能互见，隐私通知逐人发送。subject为trim后1–200字符。正文至少一种非空字符串，保留原文，允许换行、禁止NUL；本服务不转义模板变量，调用方负责可信内容和变量转义。from名称限制见配置。幂等键1–256个无空白可打印ASCII字符，精确透传，不得含个人资料或密钥。序列化UTF-8请求体≤1MiB，响应≤64KiB。

合法发件显示名中的逗号、分号、括号、反斜杠等语法标点会统一引用/转义；默认配置与单次覆盖一致，不将显示名误解析为多个地址。非2xx错误即使返回HTML或空体，仍按HTTP状态安全fallback；2xx坏JSON返回响应异常。

## 结果与恢复

成功：`{provider:'resend',status:'accepted',messageId:'供应商UUID'}`。仅表示供应商受理，不能显示为“已到达/已阅读”。成功ID需通过UUID格式校验才可进入结果与日志。

失败拒绝Promise，EmailDeliveryError只保留安全本地中文message、code、deliveryState、retryable及可选httpStatus，无上游message、原文或cause。not_sent表示本地配置/参数拒绝；rejected表示供应商明确拒绝；unknown表示可能已受理，不可换键盲重发。错误码与精确映射见[设计D5](../../../openspec/changes/archive/2026-12-06-add-email-service/design.md)。频率限制是EMAIL_RATE_LIMIT；日/月额度分别EMAIL_DAILY_QUOTA/EMAIL_MONTHLY_QUOTA，不是短暂限流，需等待重置/调整额度后再决策；未知429为EMAIL_LIMIT_UNKNOWN。凭据、权限、域名分别分类；共享validation_error的域名错误只识别已知官方文案，未知403保守归拒绝。

无自动重试/队列/持久去重。相同逻辑邮件在Resend目前24小时幂等窗口内应使用相同键、相同完整请求；未提供键不保证去重，超期可能重复，同键不同内容报冲突。unknown需人工核对供应商，或窗口内以原键同内容恢复；retryable只提示可能恢复，不会触发发送。

每次至多一条JSON诊断日志，仅关联ID、provider、outcome、durationMs、recipientCount、安全errorCode/httpStatus/成功messageId。无收发地址、标题、正文、验证码、Key/JWT、幂等键、原始响应或堆栈。logger失败不改变投递结果；诊断不是邮件发送记录表或业务埋点。

## Auth与后续边界

Supabase Auth继续生成、存储、验证认证验证码及链接并管理注册/登录/改密/重置密码，本期不改Auth流程、SMTP或hook。未来由Auth接入Resend，可另评[Send Email Hook](https://supabase.com/docs/guides/auth/auth-hooks/send-email-hook)，不建平行验证码机制。

未来模板、业务场景、启停及收发件人规则由项目管理，Resend只负责投递；通知中心可渲染/选择后调用本接口。站内notifications与举报回执用途不变。无新增SQL、outbox、队列、微服务或邮件接收功能。

真实联调步骤见[scripts说明](../../../scripts/email/docs/README.md)，必须先获明确授权；本期未执行真实邮件发送或实际到达验证。
