# 自动部署

## BUG-199 · 本机候选，生产尚未启用

**发布顺序很重要。** 现网旧命令仍直接更新并重启。首次推送工作流前需在获得本版发布授权后，先于低峰安装主机脚本和一次性转发规则。只推送仓库会沿用旧命令，且旧命令无法返回新版工作流需要的提交回执。下方「原部署职责」记录切换前的现网基线。[本机实测、范围与限制](BUG-199-204-第一批修复验证.md)

1. 先检查是否还有其他工作流在执行。备份现有受限命令、原提交、Caddyfile 和相关部署配置，记录校验值。核对 Python 3.10+、Docker、Git、curl、tar、实际容器、挂载、网络、角色目录和生产邮件配置。核对主机可用内存和磁盘能同时容纳两份实例、归档和快照。脚本拦截低于 512 MiB 内存或 1 GiB 磁盘余量的环境，实际需求还须现场确认。先在同构隔离环境验证 Docker 权限及配置。不要把密钥、环境内容或生产配置发送到日志。
2. 将经审查的 scripts/release/handover.py 安装为 root 所有的 /usr/local/libexec/wow-handover.py，目录和文件均不可由应用写入。以主机管理员执行 `python3 -I /usr/local/libexec/wow-handover.py --install-gate`。预检只接受预期站点和唯一的原上游。仅新增该站原有应用代理对应的备用规则，保留静态资源、压缩及其他站点。先校验候选，再备份和原子替换。首次需执行一次 [Caddy reload](https://caddyserver.com/docs/command-line#caddy-reload)，须从外网连续核对首页、公告、旧版脚本和样式。安装失败检查自动恢复是否成功。安装完成再运行不带参数的同一脚本做预检。
3. 验证原服务和历史资源无异常后，用 scripts/release/deploy-wow-cn 替换 /usr/local/sbin/deploy-wow-cn，保持当前受限 SSH 和主机指纹验证。确认受限命令有原本的 root 执行路径和标准输入，禁止开放通用 shell。常规工作流仅从标准输入传递本次主线提交号。失败时不得降级成旧的直接重启。主机必须确认目标仍等于最新 master，且本机可以快进。
4. 正式发布时，新实例使用独立目录、相同镜像与资源挂载，仅绑定回环探测端口。检查新旧脚本、样式、模板、邮件配置、公告及首页接口。通过 [Caddy 文件匹配](https://caddyserver.com/docs/caddyfile/matchers#file) 识别主机上的 .wow-use-bridge 标志，常规切换不重载网关。确认外部路径已接到新实例并等待旧请求结束后，才更新和重启原容器。原容器复核通过后切回、排空并清理备用实例。工作流核对 WB_DEPLOYED 回执，继续原有站点检查，另从公网回读并核对错误日志、角色索引和任务恢复。
5. 切换前检查失败时保留原站。切换后若原容器或探针对不上，保留已接手的实例，检查流量指向、两个实例、配置和 /var/lib/wow-handover/cutover.json，排除故障后在主机运行 `python3 -I /usr/local/libexec/wow-handover.py --resume`。恢复命令会重新验证所处状态。不得手删标志、强停在途请求或重复触发工作流。若异常发生在首次安装且尚未切流，先核实原服务可用并核对配置未发生其他改动，再按备份恢复配置和受限命令、校验、重载并回读。已切流后需要撤回业务版本时，应在服务稳定后用经审查的回退提交重新走切换流程。
6. 本补丁无生产 SQL。蓝帖采集器须在对应运行处单独升级和备份，详见 [正式采集](../scripts/blue-news/正式采集.md)。

## 原部署职责（切换前）

- `.github/workflows/deploy.yml`：`master` 更新或手动触发时，通过受限 SSH 密钥唤醒中国生产部署。
- 中国 `/usr/local/sbin/deploy-wow-cn`：负责快进更新、Docker 容器重启和本机健康检查。
- 中国 Docker：容器名固定为 `wow-guild-cn`，服务 `wow.ddctl.com`。
- 中国 Caddy：五类独立静态资源从只读资源目录提供，其余 `wow.ddctl.com` 请求转发到 `wow-guild-cn:5000`。
- 美国服务器退出自动部署链路，仅作为手动回滚备用，不再接收 Actions SSH 请求。

## 原数据流（切换前）

```text
master push / workflow_dispatch
  → GitHub Actions
  → 中国 SSH（HostKeyAlias 固定校验）
  → authorized_keys 强制执行 deploy-wow-cn
  → git fast-forward
  → Docker restart
  → HTTP 健康检查
```

## GitHub Secrets

| 名称 | 内容 |
|---|---|
| `CN_DEPLOY_HOST` | 中国生产服务器地址 |
| `CN_DEPLOY_PORT` | 中国生产服务器 SSH 端口 |
| `CN_DEPLOY_USER` | 中国服务器受限 SSH 密钥对应用户 |
| `CN_DEPLOY_SSH_KEY` | 中国服务器 Actions 专用私钥 |
| `CN_DEPLOY_HOST_KEY` | 中国服务器 Ed25519 主机公钥 |

密钥不得进入仓库。中国服务器 `authorized_keys` 必须通过 `command="sudo -n /usr/local/sbin/deploy-wow-cn",restrict` 限制 Actions 密钥。Actions SSH 密钥与服务器拉取 GitHub 的只读 Deploy Key 必须分离，便于独立吊销。

## 独立静态资源（REQ-220）

- 服务器代码目录 `/opt/wow-guild-platform` 挂载到应用 `/app`；资源目录 `/opt/wowbutler-resources/releases` 独立挂载到 Caddy `/srv/wowbutler-resources`，只读。原网页资源路径不变。
- 初始资源版本为 `20261203-v1`，已验收物理目录为 `20261203-lkxSRV`。Git 中记录逐文件清单及许可，原件作为本地缓存。
- 第一阶段仅改变资源跟踪与管理；不修改既有 Actions 触发器、应用部署脚本或生产环境变量，不自动部署。服务器回传部署特征摘要已确认脚本存在、提及代码目录及 `--ff-only`，未命中 `git clean` 或资源目录字面量；这不等于完整审计或发布/回退实测。
- 固定恢复入口 `/static-resources/20261203-v1/` 已由运营执行脚本启用，源站五个样本通过；代理正式域名八个样本的 CLI 恢复/指纹/MIME/缓存核验通过。未将其记录为全量公网恢复或实际应用发布。
- 发布删除代码目录中的旧资源前，核对独立目录、当前生效 Caddy 根目录、只读挂载及源站文件指纹。回退同时保留匹配的代码与资源版本。
- 资源更新遵循 [静态资源维护](静态资源维护.md)。若以后改写 Git 历史，必须另行调整服务器检出，不能让快进部署继续使用旧历史；本次不改写历史。

## 时光徽章历史（REQ-210）

- 为应用配置可写私有持久目录 `WB_TOKEN_HISTORY_DIR`，以容器内绝对路径填写。只允许一个采集进程写入。目录不放在代码仓库、公开静态目录或只读资源版本中。未设置时依次使用 `WB_PORTAL_RESOURCE_ROOT`、`WB_RESOURCE_ROOT` 或用户主目录的 `.wow-butler` 下的 `token-history`。容器临时层不能保证重建后保留。
- 首次发布前检查目录挂载和应用用户权限。已有 `cn.json` 时先备份。发布后对照 `/api/wow-token/cn?market=wow_mainline&hours=720` 和其他三个版本，核对数据源、官方时间和价格。重启后旧样本应仍可回读，重复时间点不增量。检查日志中有无历史读写失败。无需生产 SQL。
- 仅保留 30 天官方报价。回退代码时保留历史文件，禁止以预览数据、备用价或补零方式填充缺口。

## 商栈外观资源（BUG-150）

主站通过 Caddy 已有的只读资源挂载提供商栈媒体。生产采用[商栈路径规则](../scripts/resources/trading-post.caddy)，仅放行商栈模型索引、封面、视频、图标、日历 WebP、动作及试衣间所需资源。页面、脚本、样式、月单继续交给应用。内部校验清单不得对外开放。本机无网关时，应用通过 `WB_TRADING_POST_ROOT` 加载同一版本目录。只查生产应用容器内部的索引不能判断公网是否正常。

1. 有媒体变更时先上传到仓库外新目录，核对归档摘要，用当前版本的 `scripts/trading-post-resources.cjs check --root <只读挂载点>` 逐件校验。同步核对媒体清单版本、路径规则和发布检查样本。不得覆盖现用目录。
2. 备份磁盘文件及生效配置。验证商栈规则在隔离网关可用，确认其他路由保持原状后切换。先执行 `node scripts/verify-trading-post-public.cjs --expanded --media-only`，核实公网清单、预览、试穿与视频分段。
3. REQ-231 / 233 发布前按[月更说明](../scripts/trading-post/月更说明.md)安装独立采集服务并只读挂载其 public 子目录，保持字典和备份私有。新版工作流按 47d177ff23f6 校验，需先就位匹配的独立资源。部署后除工作流检查外，还应核实服务计划和挂载情况。尚无新月单时，正常空列表与未挂载返回值相同。
4. 推送后工作流会检查公开月单、脚本和媒体。失败需检查失败步骤和生产版本，不得将部署后的校验失败误报为代码已经回退。回退时只恢复本次变更的规则和匹配目录，保留其他服务配置。详见[BUG-150 验收记录](RELEASE-BUG-150-商栈验收-20261215.md)。

5. BUG-152 需要保留同一配置片段内的 `@wb_shop_transfer` 和 `encode` 规则。仅检查资源白名单会遗漏压缩。未命中缓存时，未压缩的试衣间索引可能在传输中断开。公网校验须确认内容编码与解压后摘要，视频仍需验证 206。详见[正式站核验](RELEASE-REQ-231-233-商栈与节日日历-20261216.md#正式站发布与核验)。

## 变更日志

- 2026-12-03：REQ-220，登记已接通的独立资源挂载及固定版本恢复流程；代码与资源发布分开记录。

- 2026-08-05：美国服务器退出自动部署链路，仅保留中国生产部署。
- 2026-08-05：新增 `wow.ddctl.com` 中国服务器并行自动部署任务。
- 2026-08-04：静态服务改为公开资源白名单，并收紧监听地址、请求体、CORS、Content-Type、响应头、错误输出与 service_role 代理失败关闭边界。
- 2026-08-04：新增无需连接数据库的服务端安全边界回归测试。
- 2026-07-25：新增 GitHub Actions 生产自动部署入口。


## REQ-257 国服角色搜索（v3.21.2）

- 应用启动时复用攻略媒体所在的 WB_PORTAL_RESOURCE_ROOT 私有可写持久挂载，在其下自动创建 .keystone-cn，与静态资源目录隔离。WB_CN_DIRECTORY 可覆盖为仓外绝对目录，设 off 停用。禁止为此目录创建公开静态路由。运行时需要支持 node:sqlite 的 Node，数据库与 WAL、SHM 同目录。缓存可重建，不将预览数据上传到生产。不使用站内账号表，无新增 SQL。重启保留进度，无需额外 cron。
- 首轮显示已收录数量、来源和进度。正常每日轮换，单请求间隔至少 10 秒，限流按服务端要求和本地较长退避时间续采。每 30 秒只检查本地租约，不轮询计分规则。异常缺页、同季人数跌至有效旧版四分之一以下等情况拒绝替换，过期不再服务。缺索引时保留服名精查及英雄榜。见[数据说明](REQ-257-国服角色库与更新.md)。
- 容器内按相同运行环境执行 node scripts/role-directory-status.cjs，或回读 /api/mythic-planner/overview 的 directoryEnabled 以及 /api/mythic-planner/search 的有效结果和进度。首页正常不足以证明索引已接通。异常先看进度、上游限流和权限。如需停用，覆盖开关后重启应用，保留其他资源与账号数据。
