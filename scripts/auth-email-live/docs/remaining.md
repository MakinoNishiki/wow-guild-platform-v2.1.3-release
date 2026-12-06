# 首轮部分成功后的最小补测（v2）

2026-12-06用户确认采用更简单方案：只补REQ-226公共邮件1封，累计4/7；不执行之前三封或五封补测。认证SMTP以已通过的注册验码/近期安全通知登记基础接入成功，旧会话完整改密和找回密码完整真实流程保持未验，生产门禁不变。

新增单文件public_only.py，复用服务器首轮冻结邮件源码和固定Node镜像，只启动一个临时Node容器，无Auth/DB/新网络，不读.env或真实Key；Key仅操作者后续隐藏输入，不进入命令参数/配置/证据，容器环境随清理销毁。一次发信自动输出Resend UUID；不在CLI录入回执，供应商Delivered与人工收件事后独立核对，未回传时保持pending_manual。共享O_EXCL预算标记防三封/单封方案叠加，失败未知不重试。

新增合成测试6/6、独立只读审查无剩余P1/P2；无真实Docker/发信，等待用户运行单封入口。不会提交、推送、部署或archive。详见[单封操作说明](public-one.md)。

2026-12-06。用户确认基础接入已成功后要求“那继续吧”。沿用原VM-4-5-ubuntu、同一操作者自有测试邮箱、45分钟运行窗口、累计最多7封、失败停止不重试的授权；不重做已通过场景，不新增生产/真实用户/部署/Git/归档动作。

## 本次只新增三封

首轮已触发3封：注册码与近期改密通知已真实验收；旧会话验证码已发送，回执deliverd拼写使CLI退出。首轮随机库已删除，旧码不能再验证。基础SMTP接入成立，旧会话完整真实改密链单列未验，不能把SMTP收件和原生nonce消费混为一谈。

本轮先补录第3封已有邮件的Resend受理/delivered/实际收件及内容证明，不发新邮件、不输入旧验证码。再在全新隔离库经原生admin/users建立已确认的合成测试身份（零注册邮件，不使用生产账号），只执行：

| 授权槽 | 本次动作 | 发信数 |
|---|---|---|
| 4 | 原生recover发找回密码码，人工收件后原生verify | 1 |
| 5 | recovery会话改密、收到成功安全通知、global退出 | 1 |
| 6 | 既有REQ-226公共REST单封脚本 | 1 |

首轮3+本轮3=累计6，保留原上限7，不需追加预算。此处不复用原7封顺序中槽4的业务含义，槽编号只表示累计发信支出；每步终端会显示具体场景。旧会话完整真实改密/通知不在本次补测，不提前勾选；其原生合同证据复用，不能描述为该真实链路已全部验收。

原本提出的5封完整补齐需要累计8封，超原授权，本次不采用。这里收敛为SMTP接入验收范围，注册、近期改密和已发送的旧会话验证码不重发。

## 执行步骤

保留首轮目录和安全evidence，**不要运行旧包的--run-authorized**。新包直接拒绝完整7封重跑路径。

将req226-227-resend-remaining-v2.zip上传/tmp、核对交付SHA后：

```bash
req227_remaining_dir=$(mktemp -d /tmp/req227-smtp-remaining.XXXXXX) &&
unzip /tmp/req226-227-resend-remaining-v2.zip -d "$req227_remaining_dir" &&
cd "$req227_remaining_dir" &&
python3 -B scripts/auth-email-live/run.py --check --cohost VM-4-5-ubuntu \
  --prior-state /tmp/req227-smtp-lmcgg4wh
```

预检只读，不创建容器、拉镜像或读取Key；检查首轮安全evidence确有3个占用槽及前两封三层证明/项目清理成功。预检应为prior_spent=3、run_limit=3、mail_budget=7、created_containers=false。

预检通过后，按已确认的“继续”授权运行本补测一次：

```bash
python3 -B scripts/auth-email-live/run.py --run-remaining-authorized \
  --cohost VM-4-5-ubuntu --prior-state /tmp/req227-smtp-lmcgg4wh
req227_remaining_exit=$?
printf 'REQ227_REMAINING_EXIT=%s\n' "$req227_remaining_exit"
```

1. 输入 `AUTHORIZE REMAINING 3`，不再输入AUTHORIZE 7。
2. 先核对首轮第3封记录 `01a24aef-14ea-74ac-94ce-129524f80841`，若确认Resend Delivered且实际收件/品牌/主题/正文都正确，仅输入PASS；否则STOP，不发新邮件。
3. 隐藏输入**同一个操作者自有测试邮箱**及测试专用Resend Key。仅内存/新容器环境传递，不读原.env、不保存Key、不贴到聊天。合成身份和随机密码属于新库，不导入生产用户。
4. 依提示输入SEND 4、SEND 5、SEND 6。认证邮件只粘贴供应商记录UUID，再输入PASS；公共邮件已知UUID会直接显示供核对，只输入PASS。复制错ID或格式拼写错仅重新录入回执，不重新发送；STOP、真实网络/原生拒绝/未知发信结果仍停止，不自动重试。
5. 收到找回码时按提示隐藏输入6位码，不能发回聊天。原生verify与更新成功才继续；通知不输入验证码。7封的三层收件/品牌标准继续见[原操作单](runbook.md)。

## 预算、失败与证据

补测前会创建0600的一次性预算标记 `/tmp/req227-smtp-continuation-92f7bdb27b17.json`，只含首轮安全证据指纹、占用3/总额7/追加上限3和第三封补录声明，不含Key/地址/密码/码/JWT。O_EXCL防止同一补测被再次领取；即使中断也不自动删除标记、重置额度或重新运行。失败回传安全结果，由实际已发数决定后续，不手工删标记规避门槛。

原生合成fixture使用新生成的JWT secret签发短期service_role token，只在固定私有 `http://auth:9999/admin/users` 建立新测试用户，不是生产service key，不发送signup/invite邮件。旧生产与首轮库均不连接。新profile/固定镜像/SMTP465/模板/576MiB与1.05CPU上限沿用本轮已准备设置，启动前重查资源、运行监测和45分钟上限保留。

新evidence携带priorSpent=3、additionalLimit=3、plannedCumulative=6、首轮证据SHA与第3封补录；新mail槽仅4/5/6。旧邮件ID不能被复用为本轮回执。所有providerDelivered/humanInbox字段仍是操作者的Dashboard/邮箱声明，不假装自动读了收件箱。

当前补测工具只通过合成测试，尚未创建新环境或发送这3封。成功需看到remaining_three_human_receipts_passed、projectCleanup=completed、existingContainerIdentityStateUnchanged=true、退出0，以及每封实际收件证明；不能把准备结果写成已真实通过。

## 最后清理

本轮自动清自己的随机项目；首轮project清理已确认，不重复旧安全测试。失败恢复仍用本轮输出state_directory和本包--cleanup，不建新环境或发信。

在安全回传核对完成后，冻结清理范围包含：首轮state `/tmp/req227-smtp-lmcgg4wh`、本轮实际新state、首轮bundle.Pq6Lok、本轮实际remaining解压目录、两份ZIP及本次一次性标记/辅助文件。保留**首轮**state中的images_before，不能拿第二轮基线覆盖首轮；只考虑首次新增且实时无容器引用的Node/Postgres精确ID，保留生产Auth/共享镜像和0B锁，使用--no-prune，不force/通配/prune。未知文件保留；尚未生成的新state不猜路径、不提前清。

47历史账号归属、全部原始入口及绕行、生产有效配置/RLS/RPC/会话边界/IP防刷/额度/模板发布/回滚等门禁仍待签核。不提交、不推送、不部署、不archive。

固定版本源码依据：[adminUserCreate](https://github.com/supabase/auth/blob/v2.189.0/internal/api/admin.go#L303)创建/确认新用户后返回200，没有调用发信路径；与既有隔离合同的admin合成fixture一致。本轮只在新Auth使用，不执行生产批量确认。该源码核查不能替代本次尚未运行的真实补测。
