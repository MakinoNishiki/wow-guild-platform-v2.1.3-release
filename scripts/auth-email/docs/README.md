# REQ-227隔离合同工具：同机候选v2

仅合成Auth/DB/SMTP验证，零新增npm依赖。用户只有VM-4-5-ubuntu，回传4核、MemAvailable约1.7GiB、Docker/临时盘约40GiB可用；这些是采样值，运行前须重查。本机无Docker，真实容器/合同仍未运行。

```text
scripts/auth-email/
├── stack.py          主机/资源护栏、固定镜像、同机互斥、生命周期及清理
├── capture.cjs       仅.test合成收件人、内存SMTP/模板服务，无上游转发
├── contracts.cjs     官方Auth真实HTTP合同，固定内部地址，不读生产配置
├── preview.cjs       loopback窄白名单交互稿/模板预览
├── browser-check.cjs 独立稿浏览器检查，不等于正式Auth验收
├── production-readonly.sh 无凭据的生产镜像/配置/基本聚合核查
├── fixtures/
│   ├── init.sh       仅新建隔离DB角色/schema初始化
│   └── docs/README.md fixture边界
└── docs/README.md    本说明
```

## 先解压并只读检查

上传新包为/tmp/req227-cohost-v2.zip，旧ZIP保留，不覆盖生产代码。在VM-4-5-ubuntu执行：

```bash
req227_dir=$(mktemp -d /tmp/req227-cohost.XXXXXX)
unzip /tmp/req227-cohost-v2.zip -d "$req227_dir" \
  && cd "$req227_dir" \
  && python3 -B scripts/auth-email/stack.py --check --cohost VM-4-5-ubuntu
```

check不拉镜像、不建容器/卷/网络、不创建互斥文件；只窄字段核对本地主机/daemon/Compose、已核查Auth image ID、资源控制器及可用资源。输出checked_only才是完整预检通过；采样preflight不是合同通过。用户已确认继续同机测试，check成功后可按下一节执行run，失败即停。只回传安全JSON，勿回传.env/私有Compose/邮件或token。

## 同机运行候选及中止

同机运行会新增临时容器/卷/内部网络，缺失测试镜像时会下载；共享宿主仍可能有CPU/内存/磁盘I/O影响。当前只交付本地准备，不等于已运行或修改生产配置。操作方确认接受上述范围且只读检查通过后，在新包解压根目录运行：

```bash
python3 -B scripts/auth-email/stack.py --run --cohost VM-4-5-ubuntu
```

- 默认--run仍拒绝生产hostname/daemon/容器名；仅精确cohost选项允许此已核对Linux主机，本地Unix daemon，不能换任意URL/账号/SQL目标。
- 启动门槛：MemAvailable至少1536MiB、CPU至少2核、load1不超过核数一半、Docker盘至少6GiB/临时盘至少4GiB；控制器须支持CPU/内存/swap限额。
- 四服务内存上限DB256/Auth192/capture64/contracts128MiB，合计640MiB；各0.25CPU，合计1核；memswap_limit等于mem_limit，不给测试容器额外swap。DB用小型测试参数，不改生产DB。
- Linux非阻塞flock覆盖预检至清理后核对，一次只跑一套；有旧req227项目容器时拒绝启动。锁文件在/tmp，仅同机run创建，不删除锁文件绕过。
- 复用已回传Auth digest/image ID；DB/Node已有指定tag时用实际ID，不重新pull移动已有tag；仅缺失镜像才下载。运行固定image ID并记录digest，期间不要并行发布/重打tag，测试不能证明所有平台同构建。
- 随机req227auth项目、新DB/状态卷、internal网络、无宿主端口/生产网络、无socket或生产卷挂载；仅只读挂载本工具/四模板。随机合成DB/JWT配置只在0700临时目录，配置0600，勿分享/提交。
- 每个长Docker调用每约2秒检查内存/负载/空间；MemAvailable低于768MiB、load1超过核数、Docker盘低于2GiB或临时盘低于1GiB即中止。Docker命令通常300秒，合同阶段最多600秒；这不是生产性能SLA或实时OOM预防保证。
- 超时/资源不足/单次Ctrl+C/SIGTERM/SIGHUP：终止独立Docker客户端进程组，最多5秒回收，finally对本轮随机项目down，90秒清理超时；核对带本轮Compose标签的容器/卷/网络确实为空，未清干净不能报成功。请不要连续多次中断清理。
- 运行前后比较既有非测试容器的ID/image/state；有变化只报告，不自动重启/修复。此比较不证明业务无抖动、RLS正确或宿主零影响。

中途需停止，在运行终端按一次Ctrl+C，等待cleanup结果。若SSH断连/kill -9/宿主重启造成未清理，在同一份解压源码中使用启动JSON打印的state_directory：

```bash
python3 -B scripts/auth-email/stack.py --cleanup /tmp/req227-auth-这里替换为本轮状态目录
```

cleanup校验临时目录、项目名、compose SHA及完整生成配置，拒绝外部生产卷/改写配置，仅down该项目；不提供prune/全局删除。勿删除状态文件、改compose或把示例目录照抄。镜像和私有临时配置不会自动删除，须保留到结果诊断；不读生产凭据补救。

用户要求本期结束清理无效内容，限本次测试/核查产物。运行前在解压目录保存docker image ls --no-trunc --quiet | sort -u的images-before.txt，结束后保存images-after.txt，仅包含镜像ID；据此与本轮JSON选用的测试镜像ID交集、全部容器引用核对，只考虑本次新增且未被引用的测试镜像。原有/共享Auth和其他生产镜像不删除，不使用image/system/volume prune或-f。

cleanup完成及结果诊断后，再按实际state_directory、解压目录和上传ZIP清单定点删除本期临时文件；旧/tmp/req227-audit.OfMlwE及旧ZIP亦先确认属于已完成核查。不能以/tmp/req227-*通配删除，不在运行中删除lock文件。若需手工cleanup，必须先保留源码/状态目录；将实际路径与脱敏结果回传后生成精确清理命令，不能先删诊断依据。当前没有执行服务器删除。

两轮合同现已结束，v3为323/0、TEST_EXIT=0，容器/卷/网络清理均已确认。最终临时清理工具已按实际路径/项目/镜像ID固定范围，先验证本地VM daemon与同机锁、两项目无资源、目录标记及ZIP指纹、首次镜像清单；只允许新增无引用且单一原tag的两个测试镜像使用image rm --no-prune。检查/删除异常非零退出，保留公开镜像ID/目录inode检查点以便继续；快照目录最后清，全部成功再删检查点/辅助脚本，0B锁保留。该工具在系统临时交付区，11个本机合成安全测试通过，真实文件/镜像清理待回传。

## 合同范围和未验证项

base注册/原密码/近期改密/成功通知/global；新库合成old会话固定SQL老化25h后aged做nonce/recovery/通知失败/复用/退出/独立access到期；matrix最后做48格来源/type/POST码/POST hash/GET hash接受及AMR矩阵。base失败则aged blocked，matrix仍尝试，任何失败整体not_passed。

固定源码email类型可接受confirmation或recovery家族，recovery/magiclink共享令牌；POST verify签发otp AMR，OTP/MagicLink/Recovery原生视为恢复类。不能把所有跨用途接受判失败或承诺所有OTP会话都要原密码。magiclink仅隔离夹具复用recovery正文呈现原生Token，不是第五份产品模板。

SMTP仅内存接收.example.test，不具备上游投递能力；无Resend Key/SMTP密码、无真实用户。日志driver none，输出只安全JSON，不含邮件/密码/码/token。高邮件测试限速和60秒测试JWT不是生产配置。

真实Docker启动、资源执行效果、Linux信号/互斥、SMTP渲染及Auth合同须该主机实际运行。离线通过不证明这些；Node/RLS/业务初始化、历史邮箱归属/原始入口、生产TLS/投递、生产防刷及access残留仍是后续门禁。主站和REQ-226不变。

## 本机验证与预览

```bash
python3 -B test/auth-email/stack_test.py
node --test test/auth-email/harness.test.cjs
node scripts/auth-email/preview.cjs
```

预览http://127.0.0.1:18227/，演示码654321/原密码Oldpass123，只填合成资料。Chrome34项为独立稿演示；AdGuard注入尝试单独阻断，不放宽邮件iframe sandbox。原生合同和运营点验另记。

生产只读核查已回传image/digest/health/部分环境及47账号/36有会籍账号基本聚合，无须重复；历史归属未证实，见Change evidence。旧PGSERVICE空值已修正，/dev/null非普通密码文件警告不影响已成功的聚合。
# 2026-12-06 网站接入增量入口

准备323核心合同及清理已由用户验收，不重复运行。新增fixtures/website.cjs提供真实主站/SDK+合成HTTP Auth，本机18228/18229，无外发/不读.env；三个website-*-browser.cjs做主链路检查。新增fixtures/incremental.py/cjs仅运行尚未完成的TTL/61秒重发/24h邻近/verify限流，不调用base/aged/matrix，尚未执行。两类不能混称真实原生或真实邮件成功。详见[网站报告](../../../docs/REQ-227-网站认证实现与验收.md)及[夹具](../fixtures/docs/website.md)。

增量run/check/cleanup均使用fixtures/incremental.py，沿用原stack隔离/锁/资源/固定镜像/清理护栏；profile改变JWT/verify测试速率，手工cleanup不能混用原stack.py。只在已授权隔离环境执行，生产配置/用户/网络/密钥不得挂入。

