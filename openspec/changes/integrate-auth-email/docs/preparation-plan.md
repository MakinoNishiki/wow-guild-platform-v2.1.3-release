# REQ-227 隔离与交互准备 Implementation Plan

最新环境更正：用户只有VM-4-5-ubuntu，以下另一主机假设已撤回。当前先只读核对可用内存、CPU负载和Docker数据盘，再准备/评审同机隔离候选；未修改生产拒绝护栏，不运行旧--run。账本保留先前阶段，当前环境事实以evidence末节为准。

## 同机候选增量计划

用户22:57:38回传4核/load1=0.08/可用内存约1.7GiB/数据盘剩余40GiB，足够准备受限候选，启动时必须重查。仅本地改stack.py、stack_test.py及现有docs，不自动在服务器执行。沿用当前工作区/禁提交要求，授权准备优先于skill默认新分支、提交及重复方案评审；原生A无变更。

- [x] 同机护栏RED：validate_host新增cohost精确主机选项，默认仍拒绝生产；validate_resources检查可用内存≥1536MiB、2核、load1≤核数/2、Docker盘≥6GiB、临时盘≥4GiB；运行门槛≥768MiB/盘≥2GiB。
- [x] 实现与GREEN：build_compose(cohost=True)内存256/192/64/128MiB、每服务0.25CPU、禁swap；check只读、run明确同机标志；复用已确认Auth digest/image ID，绝不重建生产；try/finally/SIGINT/TERM/HUP清理随机本轮项目，独立超时；记录生产容器ID/状态前后变化。
- [x] 单元/故障清理、npm test、OpenSpec严格校验、独立审查；生成新版本临时ZIP、完整解压/check/run/中止步骤。无Docker故不能称合同成功；同机运行仍待操作方决定并回传。

Review Focus：默认/错主机拒绝；空闲总内存冒充可用；同机资源竞争/已有swap；清理作用域或中断误删生产；镜像tag移动。接口由stack.py消费已回传host/digest并生成全新配置，contracts/四模板保持不变。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans；本轮按用户已批准范围直接执行准备，不提交或切换分支，不实施主站认证改造。

**Goal:** 交付三项规范补正、可在另一台Docker主机运行的原生合同栈、四模板及可点击交互稿。

**Architecture:** 固定官方Auth/DB/Node镜像，内部Docker网络无外发，SMTP只内存捕获。工具、模板、交互稿相互独立，不接生产Auth/REST服务。

**Tech Stack:** Node标准库、Docker Compose、官方gotrue v2.189.0、合成账号、原生HTML/CSS/JS，零新增npm依赖。

**Spec:** ../design.md、../specs/，原生方案A已批准，不讨论其他方案。

## Global Constraints

- 不修改生产配置、不读取真实密钥、不使用真实用户、不真实发信、不部署、不提交、不archive。
- 当前主机无Docker/Podman/可用WSL；用户指定另一台Docker主机，稍后回传运行结果。未运行的合同不得标通过。
- 仅修改当前Change/台账/索引，新增scripts/auth-email、test/auth-email、auth-email、design-plans/req227-auth-email；保留主站业务代码和现有zip。
- 每目录同步docs，单文件小于800行/1MiB；运行秘密在临时目录生成，不进Git。

## Review Focus

- 任意公网URL/容器名或已有数据库不能成为测试目标：固定Compose项目、网络、服务与本地合成数据库，拒绝复用。
- SMTP不能投递外网或打印合成令牌：internal网络、.test收件人、内存捕获、静默日志。
- type非严格用途隔离，OTP/magiclink可能具有原生恢复豁免：真实HTTP矩阵记录接受结果与AMR，不Mock原生Auth。
- 镜像tag移动：先固定官方tag，再记录/固定实际image ID及RepoDigests，生产也按运行ID查。
- 原型不调用生产或收集输入：不加载Auth SDK，不fetch认证，不保存密码/邮箱，演示码与模拟结果明确。

### Task 1: 三项补正与生产证据

**Files:** 当前Change的read-only-checks/evidence/design/specs/tasks/acceptance；补preparation-report。
**Interfaces:** 消费用户现场容器清单；产出脱敏版本证据、令牌语义表与集中命令。
- [x] 修正image ID查digest、审计所有邮箱入口、固定源码类型矩阵及原生IsRecovery范围。
- [x] OpenSpec严格校验通过；证据分用户回传/源码/真实测试三类。

### Task 2: 隔离合同工具

**Files:** scripts/auth-email/{stack,capture,contracts}.cjs及docs，test/auth-email/harness.test.cjs。
**Interfaces:** createCapture返回仅测试内存邮件；Python build_compose生成隔离服务；CLI为python3 stack.py --run，结束自动down本轮项目/卷，原生测试仅从该栈运行。
- [x] 先写并运行SMTP本地协议/.test拒绝和隔离配置约束测试，初始缺模块失败后实现转绿。
- [x] 实现标准库SMTP/模板服务、固定官方镜像的内部Compose、原生HTTP矩阵与安全汇总。
- [ ] node --test test/auth-email/harness.test.cjs通过；另一台Docker主机执行run后才认定原生合同通过。

### Task 3: 四模板与交互稿

**Files:** auth-email/templates四HTML、manifest及docs；design-plans/req227-auth-email/{index.html,prototype.css,prototype.js}及docs；scripts/auth-email/preview.cjs。
**Interfaces:** 模板名/主题来自operations；原型只本地状态机，三个入口及近期/旧session切换。
- [x] 四模板独立可预览、前三Token/10分钟、通知不含Token，品牌统一，清单记录指纹。
- [x] 原型注册/验证码、近期改密、旧session补码、恢复及错误/过期/重发/退出失败；不发网络认证请求。
- [x] 真实本机浏览器逐按钮验证两档桌面、无输入存储，阻断宿主注入的非loopback请求；可点击路径已交付，人审待完成。

### Task 4: 汇总与审查

**Files:** 各目录docs、Change tasks/preparation-report、台账/索引。
**Interfaces:** 只汇总实际测试，不导出秘密/真实账号或SMTP原文。
- [x] 运行相关离线测试、npm test 195/195、JS语法、OpenSpec严格校验；记录Docker未运行项。
- [x] 独立审查准备工具和交互稿，必要问题修复复验；不提交、不部署，等待交互审查及另一主机合同结果。

## Progress ledger

Pre-flight：合同工具消费四模板，按同一manifest固定文件/主题；原型不消费真实Auth凭据。当前用户已选另一台Docker主机，无生产连接不阻止其余工作。

Ruling：本轮在当前工作区新增隔离工具/模板/原型，不启动主站认证实现、不切分支或提交；用户明确要求继续既有Change的实施准备。若误判范围，风险局限于可审查的本地新文件，生产无副作用。

进度：三补正、工具/四模板/交互稿候选已完成；本机SMTP/模板/错误语义7/7、配置/只读命令护栏5/5、浏览器34项已通过，原生合同等待另一主机。14:44:12Z生产已回传ID/digest/health及部分环境；DB聚合因空PGSERVICE失败，修正命令待补跑。独立审查问题已补回归修订；不能把未运行的原生用例记通过。

Final: Ruling：将完整image ID格式校验及CLI计划命名对齐视为交付安全/文档准确性所需，一并修正，不保留已知错误指令。若判断过严，只会拒绝非标准image ID，不改变生产。

同机执行账本：16项Python通过，增量计划的护栏与候选实现已完成，真实Docker未运行。Final: fixed 三个Important——进程组终止/有界回收、同机互斥、已有镜像ID复用均RED→GREEN；完整回归记录见preparation-report。新增手工清理拒绝修改配置/生产卷及资源中止/遗留拒绝用例。

Final: Ruling：当前只准备可审查候选，不把资源回传等同服务器创建授权；沿用工作区、禁提交/部署要求。错误代价为等待操作方确认而非擅动生产。Final: Ruling：临时盘统一保留4GiB原门槛，暂不放宽1GiB；若过严，仅拒绝空间1–4GiB主机，当前40GiB不受影响。

Final: Ruling：审查未实测的Linux互斥/信号、实际OOM/cgroup、SMTP隔离及Auth合同继续未验证，由服务器运行回传决定；不以替身测试代替。若错误假定已通过可能影响生产，故只交候选。没有其他延期minor；原临时盘提示冲突通过保守门槛统一消除。

同机最终验证：Python16/16；完整npm本轮先复现1项既有static-resources bad-port失败，临时只记录端口的诊断全量195/195，原始npm test再运行195/195；未改资源模块或测试。目标Change有效，全仓严格5/5；预算/链接/AST/模板指纹及git diff --check通过。真实容器/合同待check及操作方运行。
# 2026-12-06 网站实施增量计划

准备阶段已经运营验收：复用 323 项原生 HTTP 断言、四模板和可点击稿。按 apply 实施，不重跑已通过的准备矩阵。当前工作区包含同一 Change 的未提交材料，原地保留，不切分支、不提交。

本轮测试接口已由任务确认：公开配置、浏览器认证服务/CloudSync、三个真实页面交互、Node 鉴权缓存；原生 Auth/DB/SMTP 合同沿用既有证据。本机没有 Docker，新增原生时间/限速/REST/RLS/RPC 合同只能在授权的隔离环境补跑，不把替身测试称为原生验收。

1. 增加默认关闭的公开配置与 JWT 缓存期限保护，先测试后实现。
2. 独立浏览器认证服务封装原生 SDK：注册 pending、内存 recovery、最终 current_password/nonce、改密与 global 两阶段。
3. 接入 CloudSync 和现有表单，复用暗金样式；实现加载、错误、倒计时、取消/迟到及同账号跨标签退出。
4. 补网站/SMTP 示例、固定版本模板托管与历史 47 账号处置/原始入口门禁。
5. 运行新增接口和浏览器检查、完整回归、严格校验；独立审查后修复复验。未实测任务继续未勾选。

生产启用须分别批准邮箱归属、原始 Auth 入口、跨通道会话、SMTP/限流事实；网站开关不能替代这些事实。暂不接 Turnstile：未授权站点/供应商配置，不能仅加 widget 冒充服务端防护。

Ruling: 在用户指定的当前工作区保留原有准备材料继续实施，不切目标分支/暂存/提交 — 用户已批准该Change开发且要求复用现场、禁止提交 — 代价是交付必须区分本轮变更与原有未提交准备文件。

Ruling: 本机主站真实SDK配合合成HTTP验证接入，新增原生合同独立入口但不冒称已运行 — 本机无Docker/安全服务器连接且禁止生产改动 — 原生时间/业务跨通道/真实SMTP继续阻断启用。

执行结果：配置/注册→普通改密→恢复→跨标签/初始化→模板URL/部署示例均已实现；关键缺陷先红后绿，完整项目218/218、Chrome34、新Python2/2。独立审查4处P2均修复，最终复核CloudSync7/7；严格校验通过。当前保留21 Requirement/45 Scenario逐项矩阵及27tasks的未完成门禁，不自动下一阶段。详见网站实施报告。
