# 当前采用：只补REQ-226公共邮件一封

2026-12-06真实单封回传：REQ-226公共模块已获Resend真实受理，messageId=01a24b1b-7658-787b-b611-3024417c76eb；用户提供实际收件截图，开发侧视觉核对中文From魔兽管家<noreply@ddctl.com>、主题与固定中文正文均符合预期，不保存完整收件地址/邮件原文。可登记公共模块基础接入成功。供应商Dashboard独立Delivered事件未回传，仍待核对；不由QQ截图推定该事件已独立取证。

累计实际触发4/7，不再发信。单封临时容器cleanup=completed、existingContainerIdentityStateUnchanged=true，runLabel=925234e023974fe9。认证SMTP基础成功继续保留；旧会话完整真实改密和找回密码完整真实流程未验，47历史归属/生产安全门禁不变。2026-12-06操作方回传定点清理completed：已删除本轮5个登记路径及清理脚本自身；Node/Postgres镜像均为preexisting，按原有资源保留，生产Auth和安全锁保留；existing_container_identity_state_unchanged=true。仅确认登记范围清理完成，不宣称全服务器无残留，不提交/推送/部署/archive。

2026-12-06用户要求更简单的验证办法，并确认“可以，那就这样吧”。认证SMTP以真实注册验码和近期改密安全通知登记基础接入成功；现在只补公共模块1封，累计4/7。三封/五封补测方案均不执行，旧会话完整改密、找回密码完整真实流程继续未验，不借基础成功开放生产。

交付独立req226-public-check.py到服务器/tmp，在已有首轮bundle.Pq6Lok上运行一次--send-authorized。仅隐藏输入原测试邮箱、Resend测试Key，没有邮件ID或回执格式输入。工具复用原smoke.cjs，只创建一个128MiB/0.15CPU临时Node容器；不创建Auth/DB/新网络，不读.env，不使用生产用户或数据库。

工具默认零操作。执行时核对首轮安全evidence的3/7支出、首轮模块及stack固定SHA、精确本机Docker/既有官方Node image ID、资源控制器/可用内存和同机互斥。只挂lib/email与scripts/email只读代码，拒绝额外文件/符号链接；不拉镜像、无宿主端口，网络仅用Docker默认bridge供固定Resend HTTPS请求。默认bridge不是网络级域名防火墙，不承诺被攻陷容器无任意出站。

Key只由操作者在私有交互终端隐藏输入，通过Docker进程环境按名称传递，不放命令参数、文件、日志或聊天。Key随临时容器清理，父进程环境也清除；宿主管理员可检查容器环境，不假称对root保密。发件人测试覆盖为魔兽管家<noreply@ddctl.com>，模块默认DDCTL不改。

与三封补测共用一次性预算标记/tmp/req227-smtp-continuation-92f7bdb27b17.json，两种方案互斥，不能中断后重置额度。先记占用1槽再启动容器；同一操作用固定幂等键，最多一次start，无自动重发。失败/未知立即停止，不手工删标记或重新运行。标记仅安全场景/ID/结果/容器标签，无Key/邮箱/正文/码。

返回accepted和messageId只表示Resend受理。操作者实际收到后回报发件人、主题和正文是否正确；Resend同一UUID的Delivered随后核对。两项未回传前providerDelivered/humanInbox仍为pending_manual，不因简化而伪造三层证据或勾选未验任务。

正常或异常时按本次随机label/CID定点删除临时容器，核对无该容器及既有容器状态未变。SIGKILL/断电无法保证finally；若没有cleanup=completed就保留现场回传，不自动重试。最后核对收件后冻结删除原state/bundle/ZIP、此辅助脚本和一次性标记，镜像沿用首轮images_before与实时引用，保留生产/共享镜像及0B锁，不全局prune。

本轮不修改生产配置、不处理真实账号、不提交推送、不部署、不archive；单封真实受理、收件及定点清理已有回传，独立Dashboard Delivered记录仍待核对。


## 本轮最后清理

cleanup_live.py为本轮冻结范围，复用此前已验收的路径/树指纹/挂载/独占锁/主机与Docker上下文/检查点/device+inode护栏，默认只检查，--apply才执行。只检查并删除：state lmcgg4wh的3个已知文件、bundle.Pq6Lok原30文件、原v1 ZIP、公共单封脚本、公共预算安全记录；v2 ZIP若存在且SHA匹配也删除。未知v2解压目录及其他文件不碰，不做全服务器清理。

compose仅流式哈希不解析；状态仅读取无Key的marker/evidence。Docker只查指定项目/单封label是否已无容器/卷/网络；任一残留则保留文件。镜像只考虑首轮images_before未有、当前无任何容器引用的固定Node/Postgres ID，非强制rm --no-prune，生产Auth及原有/共享镜像保留。0B锁保留。

执行前写0600检查点/tmp/req226-227-live-cleanup-state.json，只存文件指纹/inode/公开镜像及容器元数据；中断后安全续清，变更或重建同名目录拒绝。成功删除检查点，并仅自删精确路径/tmp/cleanup-req226-227-live.py。先切到/tmp，不在将删除的bundle内运行。

新增4/4合成清理测试及独立只读审查，无P1/P2；完整原v1包/可选v2 ZIP/单封辅助脚本与合成state/公共回执的默认预览→apply烟测通过，6个自有临时路径及2次Docker镜像替身删除，真实Docker操作0。这些仅为本地护栏证据；服务器实际清理结果另见下方回传。

## 2026-12-06定点清理实际回传

操作方在VM-4-5-ubuntu切换至/tmp，核对cleanup-req226-227-live.py的SHA256=c7d2cfd78d77f559bf1b545faf04970548ec5c1d6779ad66e9a106e8a060a312为OK，依次执行默认预检与--apply，回传checked_only及completed。未提供独立UTC完成时间，不补造时间。

removed_paths为/tmp/req227-smtp-lmcgg4wh、/tmp/req226-227-resend-live-v1.zip、/tmp/req226-public-check.py、/tmp/req227-smtp-continuation-92f7bdb27b17.json、/tmp/req227-smtp-bundle.Pq6Lok以及/tmp/cleanup-req226-227-live.py，共6项。可选v2 ZIP未列入本次清理范围；不推断未知解压目录或其他服务器文件已清除。

postgres:17.6-alpine和node:22.16.0-alpine均返回preexisting，未删除；生产Auth image ID sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7及/tmp/req227-auth-cohost.lock保留。existing_container_identity_state_unchanged=true，不将容器标识/状态相同扩大为生产功能或性能验收。

本轮累计发送4/7，停止发送；认证SMTP和公共REST基础接入成功。公共邮件独立Delivered取证、旧会话完整真实改密、完整真实recovery和47历史邮箱归属/生产门禁继续保留，不新增验收勾选、不自动启用生产。
