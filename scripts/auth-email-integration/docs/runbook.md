# 最终隔离测试操作单

## 当前结果与已完成清理

第五轮ready2/0、schema3/0、sdk-security42/0、EXIT0；原生边界（含599）、direct49/0、limits4/0复用。五次测试项目均已自动清理，既有容器身份/状态不变。最终定点清理也已回传completed：16个登记路径及新增Node/Postgres镜像已删除，既有容器状态不变，生产Auth及0B锁保留。当前不再重跑测试或清理；下文全部操作命令仅留档，不是下一步指令。

交付独立 `cleanup-req227-final.py` 上传到 `/tmp/cleanup-req227-final.py`，先核对交付SHA，再从 `/tmp` 默认预览，成功后 `--apply`。仓库源码为 `scripts/auth-email-integration/cleanup.py`。只处理五个登记state、四个补丁目录、五份ZIP及最终解压目录；新Node/Postgres精确image ID仅在首次清单没有且没有任何容器引用时删除。Auth/REST/Caddy、原有或共享镜像和0B锁保留。不force/prune，image rm显式--no-prune，防止连带父镜像。

源码/补丁/归档必须匹配指纹；私有合成compose只做流式SHA比对marker，不解析/输出正文。所有未知文件/修改/符号链接/树内挂载拒绝。清理前写0600检查点 `/tmp/req227-final-cleanup-state.json`，只有文件指纹/目录device+inode/公开镜像和容器元数据，不含凭据；遇中断保留，重跑同一命令继续。完整主清单被部分删除也可继续，重建同名目录会拒绝。成功最后删除检查点和精确上传路径的辅助脚本；不删除互斥锁。

```bash
cd /tmp &&
python3 -B /tmp/cleanup-req227-final.py &&
python3 -B /tmp/cleanup-req227-final.py --apply
```

仅回传安全JSON；应见 `status=completed`、`existing_container_identity_state_unchanged=true` 及removed_paths/images结果。若 `not_completed` 就保留现场回传，不手动绕过校验。服务器实际文件/镜像清理现已回传完成，不再重复执行。

## 以下为历史运行操作与诊断

第四轮reauth599已通过（实际PUT3ms、完成764ms、200），当前仅SDK链待验。新role-fix补丁补齐隔离Auth的GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated，资源及JWT180不变；只用`--run --retry-failed`执行ready/schema+sdk-security。不会重跑reauth599或direct/limits。补丁要求前序SDK-retry补丁已安装，指纹不符就停止，首次镜像清单仍保留。新增/tmp/req227-auth-w3v4cy9q与/tmp/req227-sdk.b7t9Nc登记最终定点清理。

最新：bootstrap修正后Auth已启动，ready/schema通过；direct49/0、limits4/0及其他原生边界复用。sdk本人资料断言和reauth599剩余两项待查。SDK实际复现旧70秒JWT短于90秒刷新窗口，隔离JWT现180秒，生产不变；仅用`--run --retry-failed --cohost VM-4-5-ubuntu`重试SDK安全链与599，原授权/资源额度不变。global观察可能需3—4分钟。新状态用新runner清理，旧70秒状态的项目均已确认清理，仅私有文件留到最终定点删除，不用新profile强行清理旧配置。

新增登记/tmp/req227-auth-xbvs2plp和/tmp/req227-bootstrap.XnELRL，继续保留首次images-before.txt。SDK重试会输出安全HTTP状态/行数对照，599输出实际PUT时刻与错误枚举；不要求环境、完整用户/邮件或原始日志。补丁需在已安装bootstrap-fix的同一解压目录应用。

当前授权与执行结果见下段；初次交付的check→授权→run顺序已经完成，以下原始命令保留供核对。不要运行旧stack.py或incremental.py的测试矩阵，也不要查看compose.json、runtime.json、捕获邮件或原始日志，它们含本轮合成秘密。

状态更新：已取得本轮明确运行授权，v1首次运行在ready失败并清理完成，根因待诊断。保留/tmp/req227-final.VeEJmq及其images-before.txt（这是首次拉取前清单），不要重新覆盖。只应用指纹校验诊断补丁，再按原run命令在同等资源范围内重试；无需重复询问授权，禁止扩大服务或权限。失败报告增加固定内部HTTP/TLS分类和本轮容器状态，不需贴任何原始日志。旧state /tmp/req227-auth-52kfw7eu已无容器/卷/网络，但其中合成配置在最终清理前仍私有保留，不上传。

第二轮结果：Auth进程退出1、不是OOM，反代/网站/DB/捕获运行正常；项目已清理。按固定源码定位到init提前用postgres创建auth.uid与原生迁移所有权冲突，准备bootstrap-fix小补丁，须在已安装诊断补丁的同一解压目录应用；仅移动测试函数定义到原生迁移完成之后，不改profile或Auth权限，不重新解压覆盖首次images-before。原授权内重试，旧state /tmp/req227-auth-1nvphdv3及诊断目录/tmp/req227-diag.kmcZFX也登记最终定点清理，暂不删除。

## 上传、解压和只读预检

将交付的req227-final-integration-v1.zip上传到服务器/tmp。用本次交付另附的SHA256核对，勿直接复用历史ZIP。

```bash
sha256sum /tmp/req227-final-integration-v1.zip
req227_final_dir=$(mktemp -d /tmp/req227-final.XXXXXX) &&
unzip /tmp/req227-final-integration-v1.zip -d "$req227_final_dir" &&
cd "$req227_final_dir" &&
docker image ls --no-trunc --quiet > images-before.txt &&
python3 -B scripts/auth-email-integration/run.py --check --cohost VM-4-5-ubuntu
```

check不拉镜像、建容器/卷/网络或读生产环境。除原工具只读核查外，查询实际运行supabase-rest、supabase-caddy的镜像ID及该ID的digest；在现有Caddy中执行caddy adapt --config - --adapter caddyfile，仅解析本包候选stdin，无--validate、无证书provision、无reload。最终应为integration_checked_only，created_containers=false。资源/镜像/语法任一失败就停；不能绕过护栏。

## 明确授权后运行

七服务合计内存硬上限848MiB、CPU1.45核、swap=各自内存；新项目独立internal网络/卷，无宿主端口、生产挂载及外发。会产生测试镜像下载、CPU/IO/内存竞争，不能保证生产零影响。保留20分钟维护观察窗口，实际时长/峰值待运行测量；每个合同阶段上限600秒，耗时过长会失败清理。

在上述解压目录，收到明确授权后才执行：

```bash
python3 -B scripts/auth-email-integration/run.py --run --cohost VM-4-5-ubuntu
req227_final_exit=$?
docker image ls --no-trunc --quiet > images-after.txt
printf 'REQ227_FINAL_EXIT=%s\n' "$req227_final_exit"
```

只回传上述安全JSON、退出码，不贴环境、邮件正文、密码/验证码或完整docker logs。阶段为ready/schema/sdk/native/direct/limits，不包含已通过323的base/aged/matrix。需同时看到各阶段failed=0、退出0、cleanup=completed和existing_container_identity_state_unchanged=true；任何缺项都不能算通过。RLS来源是仓库基线，不代表生产有效策略已经等同。

## 中断与清理

单次Ctrl+C后等待finally，勿反复中断清理。run正常或断言失败都会对本轮随机Compose项目down --volumes，并检查该标签下容器/卷/网络为空。若未完成，使用本次输出state_directory的精确路径（不要自行猜目录）：

```bash
python3 -B scripts/auth-email-integration/run.py --cleanup /tmp/req227-auth-此处替换实际目录
docker ps -a --filter name=req227auth_ --format '{{.Names}}\t{{.Status}}'
```

必须使用本包run.py；原stack.py的规范配置校验会拒绝新七服务profile。不要手改state/compose以绕过校验。生产容器状态变化先停止，不自动重启修复生产。

确认清理及报告完整后，再根据本轮实际state_directory、解压目录、ZIP路径和images-before/after差集给出定点清理命令。需要移除的合成状态文件/私有配置也在此列；先保留到结果核对完毕，不上传。镜像仅删除本轮新增、当前无任何容器引用的Node/Postgres精确ID；Auth/REST/Caddy及原有共享镜像、0字节互斥锁保留。禁止docker system/image/volume prune、通配目录删除或强制删镜像。
