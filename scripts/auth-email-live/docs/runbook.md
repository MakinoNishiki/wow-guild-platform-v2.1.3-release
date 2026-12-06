# REQ-226 / REQ-227 真实邮件联调操作单

2026-12-06用户确认采用更简单方案：只补REQ-226公共邮件1封，累计4/7；不执行之前三封或五封补测。认证SMTP以已通过的注册验码/近期安全通知登记基础接入成功，旧会话完整改密和找回密码完整真实流程保持未验，生产门禁不变。

新增单文件public_only.py，复用服务器首轮冻结邮件源码和固定Node镜像，只启动一个临时Node容器，无Auth/DB/新网络，不读.env或真实Key；Key仅操作者后续隐藏输入，不进入命令参数/配置/证据，容器环境随清理销毁。一次发信自动输出Resend UUID；不在CLI录入回执，供应商Delivered与人工收件事后独立核对，未回传时保持pending_manual。共享O_EXCL预算标记防三封/单封方案叠加，失败未知不重试。

新增合成测试6/6、独立只读审查无剩余P1/P2；无真实Docker/发信，等待用户运行单封入口。不会提交、推送、部署或archive。详见[单封操作说明](public-one.md)。

2026-12-06补测准备：用户在确认认证邮件基础接入成功后要求继续。保留首轮已通过的注册验码/近期安全通知，不重发。第3封旧会话码仅补录已有投递/收件证明；新环境只发找回码、找回成功通知、REQ-226公邮3封，累计3+3=6，不超过原授权7。原先5封/累计8的完整补齐方案不采用；旧会话完整真实改密链仍未验，不因此勾选完整验收。实际补测尚未运行，未追加真实发送。

新工具修复回执格式错误：只重新输入UUID/PASS，不重发；网络/发信失败、未知结果和STOP仍停止。补测必须读取首轮安全evidence、继承3槽、单次上限3；一次性预算标记防止中断后重领，禁用整套7封重跑，旧邮件ID不得复用为新证明。仅在新Auth用原生管理接口建立不发信的合成账号，不连接生产或读取真实密钥。见[三封补测操作单](remaining.md)。

2026-12-06当前：已获本轮7封实际联调授权，真实注册验码及近期改密安全通知两类通过，认证SMTP基础接入成功；第3封回执拼写使工具停止，完整流程/公邮未验。已触发3/7，项目清理完成，剩余文件/镜像未定点删除。不得重跑或自动扩大预算，未改工具/生产/真实账号，未提交/部署/archive。最新证据见[真实联调记录](preparation.md)。

下文准备说明和初始命令留作历史/操作参考，不是当前续发授权。

2026-12-06。本轮仅准备，尚未建栈、注入真实密钥或发送邮件。最终隔离集成与清理已由运营验收，不重跑。引用《开发规范》；以下建栈和发送命令必须等本轮明确授权后执行。

## 先确认的三件事

1. 唯一收件邮箱由操作者控制，使用专门测试邮箱或已确认可收信的别名；不提供生产账号密码，不导入生产账号/数据。新Auth里的身份及密码都是新造的测试值。
2. Resend的ddctl.com域名可用，创建或选用仅允许该域发送的测试Key；人工检查当前频率/每日/月度剩余额度，至少预留7封，同时考虑REQ-226现有业务消耗。不要把Key贴入聊天、截图、命令参数或仓库。不同Key不隔离账号额度。
3. 批准运行主机VM-4-5-ubuntu、维护窗口45分钟、Auth6封+公共模块1封、不重发。授权是人工记录；CLI的AUTHORIZE/SEND文字只防误触，不能代替外部授权。

## 最短操作路径

先上传交付ZIP到/tmp，核对交付时附的SHA256。解压/只读预检不创建容器、不拉镜像、不读取Key：

```bash
req227_smtp_dir=$(mktemp -d /tmp/req227-smtp-bundle.XXXXXX) &&
unzip /tmp/req226-227-resend-live-v1.zip -d "$req227_smtp_dir" &&
cd "$req227_smtp_dir" &&
python3 -B scripts/auth-email-live/run.py --check --cohost VM-4-5-ubuntu
```

回传安全JSON，预检不通过就停止。当前没有安全远程连接，本轮没有代跑。实际运行前仍需明确授权；已有旧隔离测试授权不代替本轮真实邮件授权。

**只有收到建栈及7封真实邮件授权后**，在同一目录用交互式终端运行：

```bash
python3 -B scripts/auth-email-live/run.py --run-authorized --cohost VM-4-5-ubuntu
```

按提示输入AUTHORIZE 7、隐藏输入测试收件邮箱和Key。工具只在内存/创建新容器的环境中传递Key，Compose文件里只有`${REQ227_LIVE_RESEND_KEY:-}`引用；up结束立即清除父进程该环境变量，结束时删除容器。Key不会写入ZIP/Compose/状态文件，也不会读取现有.env。服务端管理员仍有查看容器环境的权限，不应回传完整inspect/env/config/logs。

每封都先输入SEND N才触发；发送请求前写入预算槽，超时/断流/失败也占该槽，立即停止，不自动重试、不换Key再跑、不为补记录重新发信。工具没有恢复发送功能；中断后的下一次完整运行会重新产生邮件，必须另行审批，禁止直接重跑。7个固定发信动作是本轮预算控制；原生email rate设置只是辅助，不当全局邮件硬配额。

## 七封的顺序和实际收件标准

| 槽 | 原生/公共动作 | 主题 | 人工检查 |
|---|---|---|---|
| 1 | 原生signup，pending后输入signup码确认 | 【魔兽管家】注册邮箱验证码 | 中文品牌、6位码含前导零；10分钟文案；码可被原生verify接受 |
| 2 | 近期session正确原密码改密 | 【魔兽管家】密码修改成功安全提醒 | 没有要求OTP仍收到成功提醒；不含密码或验证码 |
| 3 | 新登录后仅在本轮独立库把该session老化25h，原生reauthenticate | 【魔兽管家】修改密码验证码 | 绑定测试邮箱、独立改密模板、6位码及10分钟文案 |
| 4 | 原密码+上封nonce完成旧session改密 | 【魔兽管家】密码修改成功安全提醒 | 成功提醒，无密码/验证码；原生更新成功后global退出 |
| 5 | 原生recover | 【魔兽管家】找回密码验证码 | 独立找回模板、6位码及10分钟文案；不要求原密码 |
| 6 | verify recovery后原生更新密码 | 【魔兽管家】密码修改成功安全提醒 | 不含密码/码；原生更新成功后global退出 |
| 7 | 既有REQ-226 smoke.cjs调用公共REST模块 | 【魔兽管家】REQ-226公共邮件联调 | 单封纯文本，中文发件人，供应商UUID与工具受理结果相同 |

七封均检查From为`魔兽管家 <noreply@ddctl.com>`、唯一目标邮箱、正确主题/模板、中文无乱码、正文清楚且无默认英文回退。公共模块本次显式覆盖发件名，原模块默认DDCTL保持原契约。四模板源码/manifest指纹不改；通知模板复用三次，不是新增模板。

每次发送后打开Resend Emails，按本次测试邮箱、主题、时间定位唯一记录，复制**供应商邮件记录UUID**（不是RFC Message-ID头）。确认有受理记录和delivered事件，再到收件箱/垃圾箱实际打开邮件核对内容；若落垃圾箱，应记录该事实，不能直接宣称投递质量通过。只有内容、发件人、主题均符合，才输入`UUID delivered PASS`。

PASS表示操作者已核对：供应商记录/投递事件、实际打开邮件、From/唯一收件人/中文主题/对应模板，验证码邮件还要核对6位及有效期文案、通知没有秘密。工具把这标为人工声明，不假装自动读了收件箱。OTP另外由getpass隐藏输入，实际原生verify或密码更新接受才继续；不把有效期文案当600秒实测，本轮复用已通过的边界证据。

任一项不符合、收不到、只有sent/queued、bounce/delayed或不明状态，输入STOP并回传安全记录；不自动发送第8封或补发。不要回传验证码、密码、完整邮箱、原始邮件或未脱敏截图。

## 三层证据不能互相替代

| 层次 | 记录什么 | 不能由什么代替 |
|---|---|---|
| Resend受理 | 公邮accepted+UUID；Auth SMTP用Resend Dashboard该封记录UUID | Auth HTTP200不能证明成功通知已受理，密码成功与通知失败可分离 |
| 供应商实际投递 | 同一UUID的delivered事件及时间，人工核对 | sent/queued、SMTP250或旧REST背景测试不能代替 |
| 人工收件 | 实际打开、收件/垃圾箱、中文From/主题/模板/验证码检查 | delivered不能证明进入收件箱、正文正确或用户已读 |

当前工具不调用邮件查询API，避免需要更广Key权限或读取完整邮件正文；Dashboard和收件箱核对由操作者完成。安全evidence仅含槽/场景、HTTP状态、供应商UUID、人工声明及清理/容器状态，没有Key、邮箱、JWT、密码、验证码或正文。需要保留时间和垃圾箱情况时，用槽编号补充脱敏人工记录，不贴原件。

## 配置及资源影响

| 项目 | 本轮独立环境 |
|---|---|
| Auth / DB / Node | 官方固定Auth v2.189.0、Postgres17.6-alpine、Node22.16.0-alpine的既有已核image ID/digest；只在授权后拉取缺失副本 |
| SMTP | smtp.resend.com:465，隐式TLS、证书校验；用户名resend，密码为操作者隐藏输入Key |
| 公共REST | 既有固定https://api.resend.com；sendEmail单次发送，供应商幂等键为本次run ID派生值 |
| 模板URL | http://operator:8025/auth-email/req227-v1/{四文件}.html；仅新Docker私有网络，启动核SHA，不需要生产发布 |
| 安全配置 | 注册确认、最终current_password、原生reauth/24h豁免、成功通知、secure email change；6位/600秒/60秒 |
| 网络 | DB仅internal；新Auth/operator另有delivery出口，无宿主端口/生产卷/共享生产网络；不是网络级域名白名单 |
| 上限 | DB256MiB/0.15核、Auth192MiB/0.75核、operator128MiB/0.15核，共576MiB/1.05核，swap=内存 |
| 预检/监控 | 复用原主机与资源护栏，启动可用至少1536MiB，运行低于768MiB中止；建栈紧前重查，45分钟中断上限 |

新环境仍与生产共享宿主资源，有限额不代表零竞争。只发这7封，所有生产配置保持不动。本轮没有SMTP实际出口/镜像启动/网络或收件验证；首次运行失败如实修复后另定剩余预算，不自动重试。

SMTP465由官方Resend支持，固定gomail对465启用SSL。工具不重试Auth或REST发信请求；原生库在MAIL命令遇EOF时存在连接级重连，发生在投递DATA之前，不能承诺修改第三方库内部连接行为，也不将其扩成业务重发。本轮不改Auth源码/镜像，不加SMTP代理或调度服务。

依据：[Key权限与域限制](https://resend.com/docs/dashboard/api-keys/introduction)、[Resend SMTP配置与共享频控](https://resend.com/docs/send-with-smtp)、[发送记录](https://resend.com/docs/dashboard/emails/introduction)、[投递状态查询示例](https://resend.com/docs/api-reference/emails/retrieve-email)、[固定Auth依赖](https://github.com/supabase/auth/blob/v2.189.0/go.mod)、[固定gomail连接实现](https://github.com/go-gomail/gomail/blob/81ebce5c23df/smtp.go)。

## 结束与定点清理

正常结束、错误或一次Ctrl+C后等待finally：只down本次随机req227smtp项目的容器/卷/网络，并核对项目资源为空、既有容器身份/状态未变；不自动重启生产。成功后Key随新容器销毁，父进程变量已清除。SIGKILL/主机崩溃不能保证finally；禁止反复Ctrl+C打断清理。

如果未看到projectCleanup=completed，保留解压目录，用本轮输出的**实际state_directory**运行下列恢复命令；不自行猜路径，不用已结束旧轮清理脚本：

```bash
python3 -B scripts/auth-email-live/run.py --cleanup /tmp/req227-smtp-实际目录 --cohost VM-4-5-ubuntu
```

这只清项目，不重建环境或发送邮件。状态文件需匹配原Compose SHA、固定镜像ID和当前bundle根，私有状态保持0700/0600，不回传compose或完整state。

完整回传安全JSON/退出码后，最后定点删除本轮新state、bundle解压目录、上传ZIP和清理辅助文件；根据本次images_before与实时引用，只考虑新拉取且无任何容器引用的DB/Node精确ID，image rm --no-prune，保留Auth/原有共享镜像及0B锁。**实际路径/指纹/镜像差集还不存在，不能提前伪造冻结清理命令**；收到本轮输出后沿用已验收的冻结范围清理流程提供一条操作命令。未知/改动文件保留，不全局prune、通配或force删除。

## 剩余生产门禁

真实SMTP7封通过也不关闭生产门禁：47个历史账号独立归属证据、所有recover/otp/magiclink/GET和POST verify及email/identity入口和绕行、有效Auth安全/默认role/aud配置、生产RLS/RPC/TTL缓存等价性、IP信任/多副本限流、Turnstile最终决定、共享额度和告警负责人、固定模板正式发布与回滚演练仍待签核。

沿用[47账号最小操作单](../../auth-email-integration/docs/history-operations.md)：运营私有编号台账分别核验原账号控制与当前邮箱归属，证据互相独立；确认时间不能证明归属；保留ID/确认状态/资产，不批量重验。争议/失去邮箱逐账号授权处置；未闭合时仅经批准在已有权威入口整体暂停敏感路径，保留密码登录，并核对所有绕行；网页开关或前端名单无法只给新账号开放恢复。已有access/refresh的权限不因此自动撤销。生产具体动作仍需另行授权，不操作真实账号。

生产启用/回滚沿用[既有方案](../../auth-email-integration/docs/release-and-smtp.md)。本轮不提交、推送、部署或archive两个Change。
