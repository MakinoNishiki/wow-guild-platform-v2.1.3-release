# 邮件示例与人工联调

2026-12-06：REQ-226真实发送验收已纳入[独立7封联调](../../auth-email-live/docs/runbook.md)第7封，复用本目录smoke.cjs；本轮仅准备，不运行真实分支。测试时显式覆盖中文发件名魔兽管家，模块默认DDCTL不改。真实受理/投递/人工收件分别留证，预算1封、不重试，实际启动/发信仍待明确授权。

```text
scripts/email/
├── example.cjs      离线业务调用示例，仅替身网络
├── smoke.cjs        独立真实单封联调，人工授权后显式启用
└── docs/README.md   使用步骤与结果界限
```

两个脚本不导入即运行，不读取.env。默认测试不执行真实发送路径。运行环境使用[配置模板](../../../lib/email/docs/email.env.example)；示例不得放真实Key。

## 离线业务示例

运行 `node scripts/email/example.cjs`。模块本体的校验/编排/响应解析均为真实实现，只有外部HTTPS边界替换为合成受理响应。无网络、无.env读取、无数据库，无需Key。输出accepted不能作为真实邮件联调证据。

## 真实联调（本次未执行）

1. 人工明确批准运行环境、运营控制的唯一收件人、标题、纯文本内容及数量一封，记录授权；现有Resend账号测试背景不等于本脚本的发送授权。
2. 在受控服务端进程环境注入RESEND_API_KEY及可选EMAIL_FROM_ADDRESS/NAME/TIMEOUT_MS（见模板），禁止放入CLI参数或聊天记录。独立脚本不读取.env；不要使用`node server.js`代替此步骤。
3. 设置下列测试变量，收件人仅一个裸邮箱；键为无个人资料的稳定操作ID，同次恢复保持全部字段不变。下面仅是PowerShell参数模板，不包含密钥，不应未经授权直接执行：

```powershell
$env:EMAIL_SMOKE_TO = '<人工授权的单个邮箱>'
$env:EMAIL_SMOKE_SUBJECT = '<人工授权的标题>'
$env:EMAIL_SMOKE_TEXT = '<人工授权的纯文本内容>'
$env:EMAIL_SMOKE_IDEMPOTENCY_KEY = 'manual-smoke/<唯一操作ID>'
# 仅在已经取得本次人工授权后运行一次：
node scripts/email/smoke.cjs --send-authorized
```

不带`--send-authorized`返回退出码2和EMAIL_SMOKE_AUTHORIZATION_REQUIRED，即使Key存在也不发送。缺少任一测试参数返回2和EMAIL_SMOKE_INPUT_REQUIRED。标志不是远程鉴权，不会替操作者取得授权；禁止把此命令接入自动任务、CI或启动脚本。脚本只发送一个收件人、一封纯文本，没有循环或自动重试。

4. 退出码0输出accepted及供应商UUID：仅表示供应商受理。人工在收件箱/垃圾箱核对实际到达，按操作ID/供应商ID记录时间与到达结论，禁止把原始邮件、验证码或Key贴入仓库。
5. 退出码1仅输出安全错误code/state/retryable。unknown可能已发出，先人工核对；如获准重试，在供应商窗口内用同键同完整内容，禁止新键盲重发。频率限制可稍后核对，日/月额度等待重置或调整额度。原生HTTPS仅调用固定Resend地址，不跟随重定向。

本次只验证无授权、参数不足、导入零副作用和离线示例；供应商真实受理、服务端实际出口、送达率及Auth/SMTP接入均未验证。Auth继续负责验证码生命周期，项目未来负责模板/业务规则，Resend只投递。
