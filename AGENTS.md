# AGENTS.md - 魔兽管家（WoW Butler）

## 开工铁律（持久生效，适用于所有后续任务）

任何任务（任务书/补丁/BUG 修复）开工前，**必须先完整阅读 `docs/开发规范.md` 与 `docs/问题与需求清单.md` 最新版**；**界面类任务（新增/改版/打磨界面）追加阅读 `docs/UI工作方法-证据规范实现验收.md`**——无需运营在任务指令中重复此要求。

核心红线摘要（防止不翻文件）：

1. **验证纪律**：修改报告声称"真浏览器实测"必须写明具体页面/按钮/交互；主链路（CRUD/保存）未实测视为交付未完成。

2. **git 纪律**：运营验收通过或明确授权当前版本上线前，不提交 git。明确上线指令按下方发布授权执行。

3. **编号纪律**：新需求/BUG 必须登记台账（REQ/BUG/FIXED 编号），changelog 按「新增功能/功能优化/修复BUG/模块调整」四维补录。

4. **UI 审计前置**：UI 类任务书（新增/改版/打磨界面）开工前，先用 `.agents/skills/` 下的 `improve-ui`（或 `web-design-guidelines`）审计目标页面，产出问题清单并附进任务书/修改报告；开发中打磨参考 `better-ui`/`better-typography`/`better-colors`（涉框架/Tailwind 的章节跳过，本项目纯 CSS 零构建），验收前可用 `baseline-ui`/`fixing-accessibility`/`fixing-motion-performance` 收尾；审计发现与项目已文档化取舍冲突时（桌面优先/移动端封存、禁动画库等，见 docs/魔兽管家UI设计规范v2.md §8/§9），直接引用取舍条款标注「已知取舍」，不计入问题清单；skill 建议与 DESIGN.md/开发规范冲突时以项目规范为准。

5. **仓库内容纪律（REQ-223，2026-12-04）**：新增、下载、生成或提交文件前遵守 [docs/代码仓库内容与存放规范.md](docs/代码仓库内容与存放规范.md)，按用途及单文件/集合预算选择Git、数据库、独立资源存储或私有暂存。成批素材、字体/模型原件、备份、依赖缓存和真实凭据不得混入代码提交；必要小资源、索引和许可按规范保留。现有钩子只覆盖已登记资源族和密钥，不能当作全仓大小检查；暂存前人工核对，例外按文档明确批准。存量只登记，不自动删除、改写历史或迁移生产。

6. **统计随功能上线（2026-12-15 运营确认）**：凡能统计的功能都须同步交付埋点和访问统计。按《开发规范》§7.0，发布前从实际操作核对到统计看板，检查失败、重复和隐私边界。缺少数据、缺少看板或验证不通过，补齐后再上。纯内部改动没有可观测行为时须在发布记录说明。

7. **功能入口随功能上线（2026-12-20 运营确认）**：每个面向用户的功能都要有与权限匹配、可常驻发现的独立入口，能从站内到达并返回。首页功能卡、所属模块中明确命名的页签或菜单均可。横幅文字、公告、外部直链仅作补充。发布按《开发规范》§5.1 核对实际生效的入口、返回路径和统计，未配入口不发布。

8. **需求先评审再实施（2026-12-21 运营确认）**：模糊想法、截图和举例先作为问题线索。按《开发规范》§3.0 拆解同类产品的目标与做法，判断本站用户覆盖、收益和风险，提出建议、替代方案与验收路径，先与运营讨论并确认关键细节。未定方案不直接开发，要求看样时先做独立样稿。已明确的删除、纠错与已确认范围照常执行。

9. **每次交付同步项目交接（REQ-258，2026-12-31 运营确认）**：接手先核对 [docs/项目交接.md](docs/项目交接.md) 和当前工作树。每次交付前更新其中的版本、范围、证据、待办和关键取舍，发布后补记实际核验。分别记录本机、推送、上线、数据核验和运营本人点验。见《开发规范》§6。

## 代理代办与汇报规范（2026-11-02 运营确认，持久生效）

- 发布授权（2026-12-15 运营确认）：运营对当前交付明确下达“上了”“上线”“发布”等指令时，直接执行对应范围的检查、必要备份、独立资源接入、提交、推送、生产部署及正式站回读，不再逐步重复确认。已推送的先核对版本，避免重复提交。只处理本次交付，保留其他工作和既有安全约束。询问上线状态不作为发布指令。上线与运营本人点验分别记录。

- 网页体验验收（2026-11-25 运营确认）：每次先交可点击的交互稿，附最短查看路径。运营先过交互，再在上线后的正式页面点击主要操作，确认体验符合预期即可记录本次运营验收通过。开发侧仍须验证保存、回读、权限等适用主链路。实际开团或长期使用中才出现的问题、需求与补充样本另行记录，按原排期继续推进；分别记录已推送、已上线、运营已点验三个状态。

- 长期演进（2026-11-23 运营确认）：分期交付时说明每期对用户的实际差异、后续功能将从哪里接入，以及已保存的数据如何沿用。公会角色的授权统一管理；战报先沿用现有编辑权限，后续允许按角色单独开放编辑击杀录像，历史录像继续关联原战斗。

- 发布配套 SQL（2026-11-19 运营授权，持久生效）：已确认并上线的功能，如需执行相应版本的生产 SQL，代理直接核对目标、隔离验证与备份，按依赖顺序执行，回读数据库与正式站功能后交付。该范围的生产执行已有授权，无需运营再次确认或代跑。迁移已生效时直接验证。详见《开发规范》§2.3。

- 家宅分享使用独立的公开作品页和作者工作区；草稿、蓝图与公开作品属于同一作品模块。个人方案单是采购工具。网站基础功能先行，其后是桌面端，再推进统一插件与跨端联动。

- 统一插件（2026-11-18 运营确认）：涉及游戏内操作时，按同一个魔兽管家入口设计家宅、个人与团队模块，复用已安装的采集能力。任务书须说明玩家在哪一端完成操作、节省哪次手工录入、哪些结果当场可见、哪些须经同步和服务端确认。基础家宅分享只需作者提供原生蓝图码，家具明细由作者自愿附上。跨端约束见《开发规范》§1.4。模块举例先登记候选，再按运营排期开发。

- 排期边界（2026-11-18运营确认，持久生效）：仅推进此前已讨论且经运营确认进入优先级排期的具体任务。“继续下一任务”不授权代理新增任务、自行把候选列为实施中或提高优先级。若原清单仅明确方向、未明确下一具体任务，先列原有候选请运营决定。执行中发现范围外的问题或优化，记录为“候选待审核”，说明现状、收益、范围与依赖，待运营确认后再纳入排期、确定优先级；当前已授权任务内必要修复按原范围继续。提交、部署和验收状态分别记录，允许暂缓验收不等于验收通过。

- 2026-11-17 本轮运营覆盖：团队收官 A—F（上线收尾、采集可靠性、漏捡/晚捡、交易衔接、批量核对分配、统计口径）整包实现与自测后统一运营验收，不逐小块暂停。必要 SQL 变更与执行已授权，仍须隔离验证、备份与执行后核对。G 及以后、PC 客户端与个人档案调研暂缓。本授权不等于 Git 提交/推送或应用部署授权。

- 提交文案随交付规范（2026-11-16运营确认）：涉及网站页面/功能的修改、优化或修复，最终交付时必须主动一并提供可直接复制到GitHub Desktop的提交标题与描述，不等待运营另问。标题沿用“任务书#N：…”（补丁注明编号），描述按【改了什么】【范围】【验证】组织，准确写明已验证结果、限制及是否需要SQL。文案与当前交付改动一致；提供文案不等于自动提交、推送、部署或运营验收通过。

- 分块验收规范（2026-11-08 运营确认，2026-11-10 调整推进顺序）：个人功能按用户使用环节建立流程清单，每个小块记录范围、现状、缺口、验收标准、验证证据、运营验收结论与遗留项。严格按「实现 → 自测与质量核对 → 运营验收 → 下一小块」推进；未获运营明确验收通过，不启动下一小块开发。允许代理连续完成当前块，不以自测通过、推送或部署成功代替运营验收。全部本期小块验收通过后，才宣布本期个人块完成；账号安全与其他明确暂缓项单列，不假称已完成。个人块记录入口：`docs/个人块-流程与分块验收.md`。
- 阶段优先级（2026-11-10 运营确认，替代此前“个人块全部完成后再做拾取”顺序）：个人环节1、2已验收，其余环节保留待办；先完成团队自动拾取记录与装备分配记录衔接，验收后团队管理转入维护，重心转向家宅与休闲。复用现有模块，自动采集和匹配、人工确认最终分配；不得把拾取人直接等同最终获得者。阶段范围与验收门槛见 `docs/团队管理-阶段收官与后续优先级-20261110.md`。本条不新增生产写入、部署或Git提交授权。
- 连续交付规范（2026-11-05 运营确认）：任务范围确定后持续完成实现、验证与交付；进度同步使用中间消息，不因阶段完成或说明下一步而结束对话。仅在任务完成，或遇到无法自行解决且确需用户输入、本人操作或新增授权的卡点时停下；停下须说明已完成内容、具体卡点及用户最少操作步骤。不得用“我接下来会做”代替实际执行。
- 在用户已授权的任务范围内，代理能够直接完成的操作，默认自行执行、验证并汇报结果，不再让用户手动复制文件、执行命令或完成同类可代办步骤，也不反复询问是否继续。
- 例如游戏插件更新：代理定位本机实际游戏目录，对比仓库与已安装文件；确认差异属于本次更新后，备份旧版、同步文件并校验一致性，向用户报告版本、结果及后续必要步骤。发现无关改动时保留现场并说明，禁止盲目覆盖。
- 仅将确实需要用户亲自完成的环节交给用户（如游戏内操作、本人登录验证或运营验收），提供最少步骤；其余准备、文件读取和结果核对由代理完成。
- 执行中简要同步进展，完成后报告实际改动、验证结果与未完成事项，不把文件已安装当作真机验收通过。
- 本规范不扩大任务授权，不覆盖用户明确的“只读”限制，也不自动授权提交、推送、部署、访问凭据或操作生产数据库；确需新增授权时说明具体动作与原因。

## 项目概览

魔兽管家（WoW Butler）——面向 WoW 公会的团本考勤管理平台，暗色史诗奇幻风格（WoW 主题），基于 Supabase 云端协作。Supabase 是唯一主数据源（本地模式与飞书同步已移除）。

## 品牌与资源（任务书 #13）

* 品牌名：魔兽管家 WoW Butler（侧边栏/登录页/页签/更新日志统一）

* `assets/brand/`：logo_B_主标.png、logo_B_256.png、logo_B_64.png、favicon-32/16.png

* `assets/icons/`：16 枚本地自绘 SVG（13 职业 + 3 职责，单色职业色，文件名用 classMap/roleTypeMap 英文 key），应用位置：成员列表、考勤名单、智能导入预览（图标+文字，不替换文字）；不使用暴雪官方素材/外链

## 技术栈

* HTML5 + CSS3 + Vanilla JavaScript (ES6+)

* Node.js 静态服务器（server.js，含 Supabase 配置 API）

* Supabase（云端数据库 + 用户认证 + RLS 权限）

* Supabase JS SDK（CDN 引入）

* localStorage 仅作数据缓存

## 目录结构

```
├── index.html          # 入口页面（含认证界面、公会管理、主应用 DOM）
├── data.html           # 副本掉落重定向壳（任务书 #59 WP3：JS 跳 index.html#/team/lootdrop + meta 兜底，保留 track.js 旧口径 PV，不删文件）
├── decor.html          # 家宅图鉴重定向壳（任务书 #59 WP3：JS 跳 index.html#/house/decor + meta 兜底，保留 track.js 旧口径 PV，不删文件）
├── css/
│   ├── main.css        # 全局样式（WoW 暗色主题 + 认证界面样式）
│   ├── data-public.css # 副本掉落双壳共用（.dp-* 前缀 + #page-lootdrop 作用域，零泄漏）
│   └── decor-public.css# 家宅图鉴双壳共用（任务书 #51，.dh-* 前缀，零泄漏）
├── js/
│   ├── cloud.js        # 云端数据层（Supabase 集成：认证、公会、数据同步）
│   ├── dataPublic.js   # 副本掉落渲染层（双壳单一真源 window.DPLootDrop；公开壳自动挂载）
│   ├── decorDict.js    # 家宅图鉴词表单一真源（任务书 #51：价格/分类/尺寸/来源词表，顾问终审落常量）
│   ├── decorData.js    # 家宅图鉴数据层+渲染层（双壳单一真源 window.DecorCatalog；decor.html 自任务书 #59 WP3 起重定向壳化、保留引用但惰性不挂载）
│   └── app.js          # 完整应用逻辑（约7700行）
│       ├── 数据管理（loadData/saveData/cloudCrud）
│       ├── 成员管理（增删改查、职业专精、职责标签）
│       ├── 考勤记录（日历视图、列表视图、活动CRUD）
│       ├── 装备分配（103件装备库、维筛选、分配记录）
│       ├── 心愿单（成员管理、全员竞争概览）
│       ├── 统计报表（出勤率图表、角色分布）
│       ├── 数据管理（JSON导入导出、数据重置）
│       └── 更新日志
├── server.js           # Node.js 静态文件服务器 + /api/supabase-config + /api/db 写入代理（含公会级鉴权）
├── scripts/
│   └── verify-authz.js # SEC-001 代理鉴权回归脚本（30 场景，自建测试用户/公会后自清理）
├── DESIGN.md           # 设计规范
└── AGENTS.md           # 项目说明
```

## 功能模块

1. **用户认证** - 邮箱注册/登录、会话管理（未登录仅见注册/登录页）

2. **公会系统** - 创建公会、邀请码加入、公会切换

3. **权限管理** - 三级权限（owner/editor/viewer）、成员角色变更、公会设置、公会资料（REQ-025：简介/分配制度/规则说明，仅 owner 可编辑）

4. **仪表盘**（page:dashboard） - 出勤率统计、排行、活动概览

5. **成员管理**（page:members） - 13个职业、专精/职责联动、职责列（按专精推导）、出勤详情、智能导入（REQ-023：双宏教程、多格式解析+时间戳清洗、名字/名字-服务器双形态查重、预览确认，专精占位"待补充"；REQ-032：「从 WCL 链接导入」标签页，复用同一预览确认链路，subType→中文职业映射、server 参与同服查重）、软删除与恢复（REQ-042：单个/批量删除 = status 置「离队」不真删行，历史考勤/心愿/装备记录全保留；列表默认隐藏离队成员，「显示已离队」开关灰显；REQ-002 查重只针对活跃成员，撞离队同名弹确认恢复优先于新建——DB 唯一索引无法新建同键；REQ-095（任务书 #45，sql/28）：成员加 server 可空字段（存量不回填），唯一键升 (guild_id,name,COALESCE(server,'')) 活跃 partial=同服同名拦/跨服放行（BUG-060 根治），匹配统一 matchMemberByNameServer（单候选宽松/多候选精确）、同名展示 memberDisplayName 消歧、装备分配人下拉 id 化（WP5）、cloud.js probeServerColumn 迁移窗口降级；装备分配/考勤详情中离队成员灰色「已离队」标记；任务书 #18：行操作拆分「离队/彻底删除」——真删除带三表历史计数护栏（考勤/心愿/装备任一 >0 只拦截不强删）；raid_members.user_id = 认领人（一用户同公会可认领多角色，先到先得，owner/editor 可指定；编辑不再覆盖认领人；用户中心「我的认领」跨公会展示+解绑；心愿单/装备列表「认领人」标签由 guilds.show_claimer_label 公会开关控制，sql/14 迁移；任务书 #21 WP1：认领需二次确认弹窗（四要点说明）、未认领行「待认领」明示标签、账号显示名唯一真源 = user_metadata.display_name；任务书 #21 WP2：认领治理三档开关 guilds.claim_mode（free 默认/approval 审核制走 claim_requests 申请+审核区块/assign 仅管理者分配，仅 owner 可改，sql/15 迁移））

6. **考勤记录**（page:attendance） - 默认列表视图/日历视图（按 userId+guildId 记忆，BUG-023）、活动CRUD、BOSS选择、WCL 日志链接（REQ-014）、WCL 同步考勤（REQ-033：已挂 WCL 链接的活动可一键同步，预览三分区——全勤绿/部分参战黄默认出席/未匹配红，不覆盖手动标记，幂等，成功后写 activities.wcl_snapshot 快照）、筛选条（REQ-018：成员/状态多选/时间范围/含已取消开关+出勤率小计，本赛季=最近90天）、考勤详情勾选批量标记（REQ-017-A）、活动列表勾选批量删除（REQ-017-B）、WCL 已导入提示条（REQ-037：快照存在且非全员已标记时显示，N 取快照 imported 字段）、活动状态（REQ-020：正常/已取消，已取消灰显+徽标、考勤区禁编辑、其考勤不计入任何出勤率，可恢复；status 服务端白名单 normal/cancelled）、团队标签与冲突检测（REQ-028：同标签同日时段交叉只警告不禁止，冲突活动列表黄色高亮；REQ-064 起旧 team_tag 字段并入 team_label 并删列，冲突分组键同步切为团号）、团号徽章（REQ-062：team_label 可空，纯数字显示「N 团」、文字显示「团号：X」、空不显示）、团本下拉（REQ-029：datalist 可手输，最近 3 个按公会置顶，清单为 js 常量待 REQ-003 主数据切换）

7. **装备分配**（page:loot） - 103件装备库、多维筛选、心愿独立列、Roll 点循环输入（1-100）、分配记录、从装备库选择自动带出赛季（REQ-063：按 boss_loot→game_bosses→game_raids→赛季链路回填，缺数据留空不报错）；picker 赛季分组（REQ-149，任务书 #64：默认只直显当前赛季=is_current 团本装备，历史赛季收底部「历史赛季团本（N 件）」折叠组——任一筛选生效自动展开结果不藏、手动展开态仅本次打开内有效 openItemDbPicker 复位、is_current 缺失不分组全量直显，装备分配/心愿单两面板同一弹窗同治；**#64-补丁 2026-10-13**：「所属团本」下拉全面 optgroup 赛季分组——手动添加表单（装备分配/心愿单，默认当前赛季首团本取代写死 S1 虚影尖塔，BOSS 联动不变）+ picker 团本筛选下拉（当前赛季上档/历史赛季下档、「全部团本」置顶），分组助手 seasonOfRaidName/getDefaultRaidName/buildRaidSeasonOptions 收编 app.js 访问层单一真源，赛季标签读 season.name（schema 无 season_key 列））；**#65 WP3 2026-10-13**：picker 卡图标接 Blizzard CDN（REQ-157：icon_name→render.worldofwarcraft.com/icons/56，lazy+onerror 回退 📦，icon_name 空维持占位，icon_id 数字 fileDataID 与 CDN 不兼容仅存档）+ 手动表单「普通/套装」切换套装快捷录入（REQ-158：职业→专精联动→当前赛季 tier_sets 套装名自动带出→部位单选胶囊→名称 SLOT_SUFFIX 自动拼接可手改，两弹窗同源，状态走默认「待分配」）+ 装备分配列表套装名前缀 🏷️ 徽标（心愿单列表不扩））；**#65-补丁 WP1 2026-10-13**：套装模式字段联动修正（REQ-159：主属性按 CLASS_SPEC_PRIMARY_STAT 职业+专精映射自动带出并锁定禁手改（选专精实时联动）、首领控件禁用清空+提示「首领待插件导出后匹配」（团本切换重建后 tierBossRearm 保持锁定）、副属性占位提示不动交互；心愿单同步首领锁定，无主属性字段不适用联动））

8. **心愿单**（page:wishlist） - 按成员管理、竞争概览

9. **统计报表**（page:reports） - 出勤率图表、角色分布

10. **数据管理**（page:data） - 设置、JSON导入导出、重置

11. **更新日志**（page:changelog） - 版本历史

12. **副本掉落**（page:lootdrop + data.html） - REQ-086 收官（任务书 #28 WP5，原「数据公示」更名）：**任务书 #59 WP3 起公开壳 data.html 改为重定向壳（JS location.replace 跳 index.html#/team/lootdrop，query 透传 + meta refresh 兜底；body 摘 data-public-body 类故渲染层惰性零请求；track.js 保留，PV page='data' 旧口径不断）**；双壳同一渲染层 js/dataPublic.js（window.DPLootDrop，单一真源禁复制）——登录壳 = 主应用 #page-lootdrop 页签（app.js ensureLootdropMounted 懒挂载，切回 activate 重测；筛选条吸顶 top:56px 让开 topbar，层级规约 筛选条10＞hover卡5 同效），公开壳 = data.html 免登录可分享（body.data-public-body 自动挂载，URL 不动）；anon 直连 PostgREST（字典表 + 公开 RPC get_public_loot_detail，**显式字段白名单——boss_loot/dungeon_loot 加列须 CREATE OR REPLACE 才透出**），全角色只读；毒咒徽标（REQ-110，任务书 #37：venomcurse 列非空时装备卡 meta 行渲染绿色 .dp-tag-venom，sql/26；数据中心录入=预设下拉 无/毒咒 禁自由输入；插件采集已随任务书 #46 插件 1.0.9 落地）；物品图标（REQ-092，任务书 #46：boss_loot/dungeon_loot 加 icon_id（sql/29）+ RPC 白名单透出，卡片右上角 img.dp-item-icon 规则路径 assets/icons/items/{icon_id}.png、lazy+onerror 隐藏、空值不渲染；素材管道 scripts/import-item-icons.js 运营源图入库）；物品等级（REQ-116，S2-装等批次 2026-08-16：boss_loot/dungeon_loot 加 ilvl int 可空（sql/26_s2_ilvl）+ RPC 白名单透出，卡片 meta 行首「物品等级 X」非空才渲染、数据中心双表单录入可空正整数校验；S2 静态表=烈毒按 boss_order 318/321/324/344、潮缚全 318、S2 大米全 311（2026-08-16 运营终裁订正为 292=冒险手册史诗显示档，见行末），S1 不回填；**同档绑定硬性前提=装等显示档与 effect 数值必须同档，注释钉死禁混搭取档**；同批 sql/25_s2_darknight_rollback=至暗之夜世界首领 32 行回滚出库+season 回挂 S1（运营终裁维持世界BOSS不入库，维度行保留）；同批 sql/27_s2_stat_tier_fix=BUG-101 数值同档订正：S2 行 primary/secondary_values←*_tiers->'mythic'（mythic 键在场才动，UPDATE 80/83/181/173=主261/副256），S1 全库无 mythic 键不回填，塞塔里斯神庙 8 件仅 legacy normal 档跳过（sql/29 已销账：7 订正+1 删除））；大米对标手册档（2026-08-16 运营终裁，sql/28_s2_dungeon_journal_ilvl）：S2 大米 dungeon_loot ilvl 311→**292**=冒险手册史诗显示档（勇士 1/6，游戏内两截图实证；UPDATE 207 精确吻合，boss_loot 零触碰，与 sql/27 史诗档数值同档不破），大米卡片数值区下方加灰色小注「装等/数值=冒险手册史诗显示档；实际掉落随钥石层数与宏伟宝库提升」（.dp-item-note，source==='dungeon' 且 ilvl 非空才渲染——团本/巢穴不加注、S1 大米无装等不带注），插件 1.0.27 ilvl_tiers 回流后逐本复核若某本≠292 按本微调；verify-s2-ilvl.js 30/30（含 B6 注行三态/S1 双无断言），版本串 20260816.63；同批 sql/29_s2_temple_remnant_fix=塞塔里斯残桩修复+残项订正（纯数据，schema 不动）：塞塔里斯/化身 7 件订正 292 档实测数值+official_item_id 置换 159xxx→239xxx（BUG-101 跳过清单销账；录库对账匹配键=instance+boss+item_name 故 ID 置换不致重跑插重）、防咬手套（普通难度专属非大米池）+黎明之刃的战刃（外观解锁件）删除、蛰伏盘蛇珍玩 ilvl 344→324（tooltip 截图实证，兑换物以 EJ 自有档轨 285/298/311/324 为准；slot=套装兑换物且 ilvl=344 全库仅此 1 件，盘卷祭坛无兑换物不误伤），S2 大米 205/公示页当前赛季 318/RPC 总量 626，版本串 20260816.64，verify 32/32（含 B2 珍玩 324/B7 删除件绝迹/C6 订正值断言）；S2 批次 sql 编号 24~29 与既有 24_bug062/25_task029/26_req110/27_task042/28_req095/29_req092 撞号属批次自带序号、后缀区分不覆盖；REQ-089 兑换物展开=规则表送审中（docs/REQ-089-兑换物展开规则表-送审.md），308/104/204 基线须运营确认后才准改断言；任务书 #39（REQ-113）：脏标记即时刷新——MasterData 写成功统一口置 window.__dpLootDirty（9 张被消费字典表），activate() 脏则重拉数据段（筛选态/折叠记忆守恒、失败保旧数据+toast+标记留存重试）、不脏零请求只重测溢出；任务书 #43（REQ-098+REQ-110②，=#30 全文+增补）：右栏悬浮筛选面板（≥1400px fixed 四边闭合、独立滚动、--dp-panel-top 壳级顶偏、卡片区让位 margin-right:292px）↔ 折叠顶栏（<1400px 首行恒显+dp43:filterOpen 记忆）两态一套 DOM、命中计数恒显（共 N 件/命中 X 件 · N 项生效）、毒咒筛选组（单选 全部/有毒咒=行 venomcurse 非空，词表 LootTaxonomy.VENOMCURSE_LABEL 与 #37 录入下拉同源）、层级规约 面板 z=10＞hover 卡 z=5；任务书 #64（REQ-148）：套装一览卡头「共X件」胶囊钮点击展开兑换物明细（部位·名称按部位排序，sessionStorage 记忆复用 dp23:collapsed、tier: 前缀「在集合=展开」语义分化注释钉死）——数据口径=职业护甲族兑换物（词表 LootTaxonomy.CLASS_ARMOR 键名按 game_classes.name_zh 现值 盗贼/萨满 / ARMOR_TOKEN_FAMILY 毒织=布/毒咒=皮/毒锻=锁/毒铸=板，部位由兑换物 effect 解析），真实套装件名待 REQ-089 落地后仅换数据源，S1 无族代币自然降级不渲染

13. **家宅图鉴**（page:decor，任务书 #51 / REQ-137 一期） - **任务书 #59 WP3 起公开壳 decor.html 改为重定向壳（JS location.replace 跳 index.html#/house/decor，query 透传 + meta refresh 兜底；body 摘 data-decor-body 类故渲染层惰性零请求；track.js 保留，PV page='decor' 旧口径不断）**；12.x 家宅装饰全量目录 2062 件（decor_catalog 表，2023 装饰+39 房间/户型），全角色只读零操作；双壳同一数据/渲染层 js/decorData.js（window.DecorCatalog，单一真源禁复制）——登录壳 = #page-decor 页签（app.js ensureDecorMounted 懒挂载；activate 对称占位——只读目录无脏标记链路），公开壳 = decor.html 免登录版（WP2 已交付：只引用 decorDict/decorData/decor-public 三件套+main.css 暗色基底零内嵌，data.html 头部互链一行+版本串同步 20260918.65，server.js 静态白名单放行；WP2 顺手修 WP1 遗留——搜索后计数条不刷新，decorData.js 搜索/清除两处补 refreshCount()）；词表单一真源 js/decorDict.js（货币 25/物品 11 中文名=wago.tools DB2 官方 zhCN+wowhead 中文页、8 主类+31 子类、裸贴图价=货币 3568「封存腐化」非 3448 腐蚀之币——顾问对证点 2026-09-18 查证）；筛选八维（名称/分类主类/来源十类/种族单选 tags 组（RACE_TAGS 30 项，任务书 #68）/资料片分类 tags 组（BUG-108 勘定裁定：99-110=暴雪官方主题风格标签非「加入版本」，任务书 #64 组名改「主题风格」+说明文案「按装饰的主题风格归类，非物品加入版本」，**任务书 #68（REQ-160，2026-10-13）组名再改「资料片分类」**与新增「种族（单选）」组上下位区分——RACE_TAGS 30 项入 decorDict.js（暴风城 80 剔除/精灵 83 上位保留/龙希尔归种族，口径裁定在词表注释），expansion/EXPANSION_TAGS 内部键名维持零逻辑改动）/容量档/摆放环境/可放宠物=官方子分类 53 宠物床 11 件+房间开关）；图标 assets/decor-icons/{icon_file_id}.png + _placeholder.png+onerror 双保险（41 件缺图标）；PostgREST 1000 行上限分页循环拉满后内存索引零请求；分页 60/页+lazy；verify-task51.js 28/28 + verify-task51-wp2.js 39/39，版本串 20260918.65

## 云端架构

### 数据库表（Supabase PostgreSQL）

* `guilds` - 公会（name, owner_id, invite_code, description, loot_rule_type, loot_rule_text, show_claimer_label, claim_mode）

* `guild_members` - 公会成员权限（user_id, guild_id, role: owner/editor/viewer）

* `raid_members` - WoW 角色成员（guild_id, name, server[REQ-095 可空，唯一键=(guild_id,name,COALESCE(server,'')) 活跃 partial，sql/28], class, spec, role）

* `activities` - 考勤活动（guild_id, name, activity_date, raid, boss, wcl_url, wcl_report_code, wcl_snapshot, status, team_label）

* `activity_attendance` - 出勤记录（activity_id, member_id, status）

* `loots` - 装备分配（guild_id, item_name, member_id, boss, raid）

* `wishlists` - 心愿单（guild_id, member_id, items JSONB）

* `claim_requests` - 认领申请（任务书 #21 WP2，approval 模式；guild_id, member_id, user_id, status: pending/approved/rejected，同一 member 仅一条 pending 部分唯一索引）

* `tier_set_pieces` - 套装件表（任务书 #65 WP2，sql/37：season_id+tier_set_id+slot 唯一，icon_name/ilvl/armor_type，RLS 公开只读，写仅超管走代理主数据分支；数据源=插件 v1.1.0 套装导出 JSON 经数据中心「套装数据导入」幂等导入）

### RLS 权限策略

* 公会成员（任何角色）：可读取所属公会数据

* owner/editor：可增删改公会数据

* owner：可管理公会成员权限

* 认证用户：可创建公会

### 数据同步机制

* Supabase 是唯一主数据源；云端数据加载到内存（appData），同时缓存到 localStorage（仅缓存）

* **读操作**：直接通过 Supabase REST API（anon key + JWT），RLS SELECT 策略正常工作

* **写操作**：统一走 `cloudCrud()` 入口（Save DB → Load DB → Update State → Render），底层经 server.js 代理（`/api/db/rest/v1/*`）

  * 写后自检哨兵+新增写点门禁（任务书 #47 WP4，运营裁定 b 先行+轻量门禁）：cloudCrud 内置写后哨兵——reload 后校验缓存含新值（cloudCrudSentinelCheck：add=id 在/delete=id 消失/update=同名标量键值一致），不满足自动二次 reload+console 告警 `[BUG-080 哨兵]`；**新增写操作必须走 cloudCrud**（批处理例外注释自引规范 1.2.2），禁止新增绕过直调——verify-task47 A7 grep 锁数（app.js 直调 saveCloudData=16/fetch('/api/db=1=wclAttendanceWrite 登记例外/直连 dbOps=0；A7b 扩锁 cloud.js 裸 fetch('/api/db=0，syncActivity 既存写点已收口 dbInsert），超限即红；收口 wrapper（方案 a）记长期演进不实施

  * 代理先验证用户 JWT（调用 `/auth/v1/user`），再做公会级鉴权（owner/editor 可写业务表，viewer 只读；个人表限本人），最后用 service_role key 写入

  * 性能缓存（任务书 #10）：JWT 按 token 缓存 60s、公会角色按 user+guild 缓存 120s；guild_members/guilds 写成功即清空角色缓存（即时生效）；行归属联查不缓存

  * 代理鉴权逻辑集中在 server.js `authorizeProxyRequest()`；回归脚本 `scripts/verify-authz.js`

  * viewer 窄例外（纯插入式扩展）：raid_members PATCH 体 ⊆ {user_id} 的自助认领/解绑（任务书 #19，认领放行前读 guilds.claim_mode——free 原样/approval 与 assign 拒绝，解绑不限）；claim_requests INSERT 限单行+字段⊆{guild_id,member_id,user_id}+本人+成员未认领+公会 approval，DELETE 限本人 pending 撤回（任务书 #21 WP2）；claim_requests 的 PATCH/DELETE 审批走通用业务分支（owner/editor）

  * RPC 代理仅放行白名单函数（当前仅 `get_unread_notification_count`）

* 批量导入/清空属规范 1.2.2 批处理例外：循环 saveCloudData 后统一 reload 一次

* 读操作优先从云端加载，失败时回退到 localStorage 缓存

### WCL 集成（任务书 #11，REQ-032/033）

* 凭证：`WCL_CLIENT_ID` / `WCL_CLIENT_SECRET` 仅存服务端环境变量（.env），前端 js/ 禁止出现

* 端点（server.js，JWT + 公会角色鉴权，owner/editor 可用，viewer 403）：

  * `POST /api/wcl/report-summary` `{ reportCode, guildId }` → 标题/时间/Boss 战场次/玩家列表（name/server/subType/参战场次），reportCode 支持完整 URL 或纯 code

  * `POST /api/wcl/attendance-snapshot` `{ reportCode, activityId, guildId }` → 同上 + 已存快照状态

* token 管理：进程内缓存 access_token，提前 60s 刷新；**报告数据本身不缓存**（用户可能刚传完 log 就要同步）

* 速率限制：WCL V2 GraphQL 免费档 3600 points/小时，单次同步远低于额度；错误中文透传（429 超限 / 504 超时 10s / 502 报告不存在或私有或服务暂不可用）

* 回归脚本：`scripts/verify-wcl-api.js`（API 连通性）、`scripts/verify-wcl-endpoints.js`（端点端到端冒烟，需传入 WCL 凭证环境变量）

### 主数据层（任务书 #14，V2.2）

* 9 张游戏字典表（sql/10）：game_patches / game_seasons（is_current 部分唯一索引=赛季口径权威源）/ game_raids（type 仅 raid|lair，巢穴 15-25）/ game_bosses / boss_loot / tier_sets / game_dungeons / game_classes / game_specs

* 权限（运营拍板）：全产品共用一套字典，全登录用户可读（RLS select authenticated），仅产品超管可写（`app_metadata.role='superadmin'`；server.js 代理主数据分支校验，RLS 为直连最后防线）；超管设置 = 运营在 Supabase Dashboard 给本人账号写 app_metadata

* 加载层 `js/masterData.js`（window.MasterData）：登录后并行拉 9 表 + 5s 超时 + `js/masterDataSnapshot.js` 内置快照兜底（失败 toast 不白屏；任务书 #66：快照 seasons 已补 S1/S2 真实行——空 seasons 曾致快照态 getCurrentSeason()=null、团本 optgroup 分组退化；lootShowModal/wishlistShowModal/openItemDbPicker 三入口渲染前 await MasterData.init() 消时序竞态）；访问函数 getRaids/getBosses/getClasses/getSpecs/getCurrentSeason/getDungeons/getLoot/getTierSets；写助手 mdInsert/mdUpdate/mdDelete/mdUpsert

* 维护页「数据中心」（侧边栏 tab，仅超管可见 + switchPage 守卫）：9 区块 CRUD + 字典导入器（数据源=内置快照 masterDataSnapshot.js，幂等 upsert，BUG-046 起不再依赖外部文件）+ 掉落批量录入 + 套装数据导入（任务书 #65 WP2.3 / REQ-156：套装 tab 工具行「📥 套装数据导入」，插件 v1.1.0 JSON 两段式解析预览→mdUpsert('tier_set_pieces',rows,'season_id,tier_set_id,slot') 幂等，未匹配红标，表未就绪中文报错不白屏）；掉落双表单 slot/item_type 为纯 select 词表下拉（任务书 #40 / REQ-114：选项唯一真源 = js/lootTaxonomy.js 的 DC_SLOT_OPTIONS 19 项/DC_ITEM_TYPE_OPTIONS 33 项，库内全量现存值覆盖；mdOpenEditor select 分支通用原值兜底——词表外存量值作额外选项插入并选中不强制改写）

* 消费方统一走 app.js 访问层：getGameRaidNames/getGameBossNames/getGameSpecs/getGameRaidType/getGameCurrentSeasonStart（MasterData 优先，常量回退）；REQ-018 本赛季口径读 game_seasons.is_current

* 回归脚本：`scripts/verify-master-data.js`（8 项，sql/10 未执行时结构类自动跳过）

## 关键数据

* 4个团本（12.0）：虚影尖塔、梦境裂隙、进军奎尔丹纳斯、孢陨幽境

* 103件史诗装备，按槽位和BOSS掉落分配

* 13个职业（含武僧、恶魔猎手、唤魔师），每职业2-4个专精

* 3个职责：坦克、治疗、输出

## 开发命令

* 本地预览：`node server.js`

* 自动分配端口：通过 `DEPLOY_RUN_PORT` 环境变量

## 注意事项

* 版本号单一常量：`APP_VERSION`（js/app.js 顶部），发布时只改这一处，侧边栏自动显示

* 数据只存 Supabase；localStorage 仅缓存，JSON 导入导出仅作备份/迁移

* 出勤率全站唯一算法源 `getAttendanceStats()`（app.js）：出勤率 = 出勤 ÷ 应到；出勤 = 出席+迟到+替补；应到 = 该成员已标记记录数；请假计入应到不计入出勤；**已取消（status='cancelled'）活动的考勤不计入应到与出勤（REQ-020，函数内统一过滤，禁止别处另写）**

* viewer 前端权限门：`updatePermissionUI()` 给 body 加 `viewer-mode` 类隐藏/禁用编辑入口（`.edit-only` 等），服务端代理鉴权为最终防线

* 装备分配 ↔ 心愿单联动由 `syncWishlistLinkages()` 处理（标记/取消已获取、REQ-007 自动创建心愿记录）

* 删除活动依赖 DB 外键级联删考勤（ON DELETE CASCADE），不要再加显式考勤删除调用

* 职业色遵循 WoW 官方配色

* 响应式断点：768px（移动端底部Tab导航）

* 代码为IIFE模式，所有函数全局暴露，通过 `switchPage()` 路由

* server.js 启动时解析项目根目录 .env（手写解析，零依赖），提供 `/api/supabase-config` 返回 Supabase URL 和 Anon Key

* server.js 提供 `/api/db/rest/v1/*` 代理写入接口（JWT 验证 + 公会级鉴权后，用 service_role key 写入）

* 用户偏好统一列（任务书 #42，REQ-105/107，sql/27）：`user_profiles.preferences` jsonb 单列装全部 UI 偏好（nav_order=侧栏导航拖拽排序页签 key 数组 / calendar_density=考勤日历密度 compact 默认紧凑/comfortable 舒适）；CloudSync.loadPreferences/getPreference/savePreference（单键增量写=先读最新合并再 upsert，失败抛错调用方 toast+界面回滚禁假成功）；登录/切公会后 showAppView 挂 loadUserPreferences；导航拖拽=零依赖原生 HTML5 DnD（落定一次写、<768px 或触屏禁拖、残留 key 忽略+缺失 key 追加尾部、「问题反馈」按钮与版本号区在 .sidebar-footer 不参与）；日历紧凑=纯 CSS 收密（.calendar-days.cal-compact），条目数守恒硬约束

* 问题反馈入口（任务书 #41，REQ-112）：侧栏 footer 版本号上方「💬 问题反馈」按钮（渐变高亮 hover 双向纯 CSS+reduced-motion 降级），hover 悬浮 QQ 群卡（assets/qq-group-qr.png 浅色卡托+群名+群号复制）；粗指针/≤768 点击切换、点外/ESC 关闭（app.js initFeedbackEntry）；真手机侧栏 display:none 属移动封存已知取舍

* cloud.js 中写入操作通过 `dbInsert/dbUpdate/dbDelete` 代理函数，读取操作直接使用 Supabase SDK

* 插件真机验收工作流（REQ-121，2026-08-14 运营定并验收通过，游戏目录 `C:\Azeroth\World of Warcraft\_retail_\`）：①每次验收前先 diff 游戏目录 `Interface\AddOns\WoWButlerExporter` 与仓库 `addon/WoWButlerExporter`，版本/内容不一致直接喊停，先同步再跑；②跑完直读 `WTF\Account\208457004#1\SavedVariables\WoWButlerExporter.lua`（多账号取最新落盘，免上传）；③本地校验 `node scripts/validate-export.js`（零依赖 Node 直跑，自动定位最新导出文件；输出 V1-V17 文件侧可判项预判清单+件数对账表，判据口径=运营测试步骤卡，聊天侧项标 ⚠️ 不阻塞、❌ 退出码 1；毒咒名单逐件核对=装备八件应中/兑换物五件+flavor 件应空；V1 双跑比对给两个文件参数 `validate-export.js 跑A.lua 跑B.lua`）——插件验收类完工报告必须附该脚本预判结果；④报错栈取证=BugSack 数据文件 `WTF\Account\<账号>\SavedVariables\!BugGrabber.lua`（BugSack.lua 仅为设置）。**任务书 #75（REQ-163，2026-10-15 Day1）**：新增第二插件 `addon/WoWButlerCollector/`（自动拾取记录：CHAT_MSG_LOOT locale-safe 解析+ENCOUNTER_END 180s 首领归属窗+品质≥4+classID 数字过滤+iconID 数字口径，SavedVariables `WoWButlerCollectorDB` 持久化，2000 条容量护栏）+ `sql/42_task075_loot_drops.sql` 拾取记录表（公会私有流水，与公共字典 boss_loot/dungeon_loot 严格分离）+ server.js 代理白名单 loot_drops；**任务书 #75-补丁1（2026-10-15）**：导出链路改为 `/wbc export` 插件内零依赖 JSON 编码+弹窗剪贴板直出（粘贴进网站导入弹窗为主通道，拖放/文件备选），转换脚本 `scripts/export-collector-to-json.js` 废弃删除（INVTYPE→中文部位映射由 app.js 导入解析器承接，词表口径不变）；采集收紧为只记录团本（instanceType=="raid"，大秘境/地下城/世界BOSS/野外排除）+ 难度存本地化中文名（GetDifficultyInfo）；真机验收走本工作流同一打法（先 diff 插件目录，导出改游戏内弹窗复制免 SavedVariables 转换）

