# 灭团研究所实施记录 · 2026-12-16

当前 master@84586d0，未提交、未推送、未部署、未运营验收。上轮 9 个断言不足以证明 P1 完成，以下取代原记录。

## P0 核查
server.js 的 getWclAccessToken、wclClientQuery、verifyTokenCached 与 supabaseRestGet 提供服务端只读能力。lib/wclPersonal.cjs 和 sql/44 记录已验证 CN 角色。lib/wclPlannerRoster.cjs 用 friendlyPlayers 映射 actors.id，lib/wclTankEvents.cjs 用 timestamp 减 fight.startTime 得战斗毫秒。报告 revision、segments、endTime 联合判修订。官方字段出处见架构文档。gameVersion=1、难度 3/4/5、事件过滤语法、各区实际覆盖和条款仍须实证，未读取真实报告。仓内未确认部署副本、代理缓冲、追踪或资源配额。复用 analyze-wcl-wipes，断链专属样例在仓外，未计入通过。

## P1 第一轮
node.exe --test scripts/verify-replay-p1.cjs，启用 REPLAY_BROWSER=1 和运行时 NODE_PATH，4/4 通过。Chrome 使用本机合成 WCL 上游，读取、选场、展开首减、切换角色和四语无新增请求、刷新复用、转私有拒绝。20 访客一轮两页、单调度器 3+10、超时中止、D1/D2 已测。历史原始详情回跳 WCL。未达完整免费运营门槛，后续仅验证独立能力。
## P1 调度复测与 P2
两个本机 HTTP 入口同进程通过 coordinator.forward 共用唯一调度器。14 冷任务 3 执行、10 等待、1 拒绝，满队可合并。未测试独立主机，本机端口唯一性不提供跨主机租约。P2 重复命中、放弃截止以归一输入运行 D1、D2 通过。实际报告未确定放弃时间，页面显示观测死亡。低血、反证、完整因果与机制标注仍缺，暂不判责。
## P3、P4 独立验证
R1–R3 和缺口未知断言通过。未接未经证实的绝对生命、阶段和可比窗口，不显示模拟。战复和转折点未完成。node.exe scripts/verify-req219-wcl-evidence.cjs 通过，node.exe scripts/verify-req219-tactics.cjs 在 Chrome 通过录像样本、排轴、名单与战术章节。混合筛选仅合成验证。
## P5 独立验证
L1 以重复施放合成输入实测去重、让位和撤回，L2 仅测独立实例与移除团队，未实现正式热修治理。未启动后台学习，未汇集公会数据。规则审核、发布回滚、反馈和授权持久化待设计及结构审批。
## P6–P8 当前交接
P6 仅同一浏览器及账号、同报告修订/首领/难度的已查看战斗可比较首减与死亡数。P7 按重复受击次数给出最多三条核对提示，不推断责任。跨报告、公会授权、战术差异与草稿、采纳、成长、分享和撤销尚未实现。未写数据库，若新增结构须先走开发规范 §2.3。P8 未通过发布门槛。

变更清单见 docs/灭团研究所架构.md，另改 docs/问题与需求清单.md、design-plans/replay-lab-ui-audit.md、openspec/changes/analyze-wcl-wipes/tasks.md 和本文件。
本机 Node 24.24.0，PowerShell 设置 $env:NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules" 和 $env:REPLAY_BROWSER='1' 后 node.exe --test scripts/verify-replay-p1.cjs 12/12 通过（约 3.2 秒，非线上时延）。含国服合成名单、同名异服、缺名单和历史隔离。逐文件 node.exe --check、git diff --check 通过。index.html 版本 20261216.212 共 62 处。其余旧功能回归见上。
尚缺跨主机租约与迟到写、进程重启、管理员配置审计、资源高低水位和配额压测、全介质落盘审计、P50/P95、长期历史、全地区语言与移动验收。匿名订阅为随机引用加 HttpOnly 会话摘要绑定，未完成独立订阅凭证摘要存储。CN 依赖已验证 WCL ID 和角色服务器、名称唯一匹配再查逐场 actor，近期只取第一页五份，仍需真实映射证实。下一步先补 P1 门槛和首减窗口按需回源，再核对已授权实报。禁用设 REPLAY_DISABLED=1 并重启，不影响原复盘。未启用模型。

REQ-224 · 首页原功能卡由运营列表控制，未登记项会隐藏。复用现有卡片，固定展示免登录复盘入口，优先紧随战术规划器，不占运营配置名额。涉及 index.html、js/portalHome.js、js/app.js。

REQ-224 超管内测覆盖原免登录安排。首页卡片、活动详情和更新日志仅全站超管可见。直达页默认隐藏，六个接口逐请求校验 app_metadata.role。只读公开 WCL 报告，不扩展公会权限。
变更 index.html、css/main.css、js/app.js、js/portalHome.js、replay.html、js/replay.js、server.js、lib/replay/routes.cjs、scripts/verify-replay-p1.cjs。沿用上述 REPLAY_BROWSER=1 命令 12/12 通过，含四类非超管共 24 项 403、访客和会长直达回首页、合成超管查报告。Chrome 隔离渲染验证两处入口隐藏、显示、再隐藏。未使用真实账号，未上线。

发布整合基线 master@4d5d2a1，保留已有团本复盘和独立超管入口。静态版本 20261216.241。合并后 Chrome 回归 12/12、verify-req224-review.cjs 通过。

BUG-153 · REQ-224 灭团研究所单场死亡漏计。改读 Deaths 表并按角色 ID 和场次核对，受击单独读取 DamageTaken，表缺失或截断提示不完整。合成 14 行含重复死亡，首减 101 秒。真实报告未回读，未上线。

BUG-154 / BUG-155 · 灭团研究所切页闪空和技能名缺失。切回后台复核，失败收起结果。读取技能字典与死亡表致死技能，按技能汇总死亡前五秒内可取得的受击，不推定可规避性。Chrome 合成可见性事件和死亡表回归通过，未上线、未验真实 WCL。

REQ-224 · 击杀模拟超管交互版。原结果优先展示重复受击，现将未击杀且完整场次的手动模拟置顶，死亡详情折叠。限同目标独立增量，按玩家互斥。输入绝对缺口、末段有效 DPS、窗口实际值及单个假设或至少五个可比总量。未接自动目标血量、阶段对齐、战复截断和历史取样，不将手填样本当真实报告。
静态版本 20261216.244。变更 index.html、replay.html、css/replay.css、js/app.js、js/replay.js、js/replayWhatIf.js、js/replayMath.js、lib/replay/scenarios.cjs 和 scripts/verify-replay-p1.cjs。沿用 REPLAY_BROWSER=1 命令 13/13 通过，Chrome 合成场次从 120 缺口选用 70+55 组合，富余 5，取消恢复 120，切语和视角保持勾选且无新增 WCL 请求。未发布。
