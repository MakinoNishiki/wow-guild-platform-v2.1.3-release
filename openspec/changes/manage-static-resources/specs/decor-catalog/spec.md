# Spec Delta

## Purpose

让网站超管统一维护家具完整资料及其图片、预览图和模型，新增与修改经发布进入公开图鉴；删除时保留稳定游戏标识和用户历史引用，避免影响已保存方案、作品及互动记录。

## ADDED Requirements

### Requirement: Full decor entry creation and editing

系统 SHALL 支持整条家具资料新增与编辑，覆盖当前词表及数据结构支持的名称、类型、分类、来源、价格、标签、容量、摆放环境和相关游戏编号；发布前只改变草稿。

#### Scenario: Add new furniture
- **WHEN** 超管填写真实正整数游戏目录编号、名称及必要资料，绑定可用素材并发布
- **THEN** 新家具进入前台图鉴，可被搜索、分类筛选、查看详情和加入方案，显示对应资料与资源。

#### Scenario: Edit source and category
- **WHEN** 超管编辑现有家具的分类、来源或价格并发布
- **THEN** 前台筛选、详情及获取途径按同一版本更新，既有方案和作品的家具标识不变。

### Requirement: Stable validated game identity

系统 MUST 校验家具编号唯一性，不得根据上传文件名或当前最大值猜测游戏编号；已发布条目的 `record_id` 不可更换，结构化来源与显示文本保持一致。

#### Scenario: Duplicate ID or published ID rewrite
- **WHEN** 新增时使用已存在编号，或编辑时尝试更改已发布家具主键
- **THEN** 拒绝操作并指出对应字段，已有条目及历史引用保持不变。

#### Scenario: Unsupported taxonomy value
- **WHEN** 提交词表不支持的分类或不一致的来源资料
- **THEN** 系统要求修正，不能悄悄猜值或只写其中一个字段。

### Requirement: Versioned visual bindings

系统 SHALL 支持家具及房型的图标、预览图与自包含 GLB 的绑定、替换和解绑；预览和正式图鉴复用查看器规则，保留已有特殊模型及房型图例外。

#### Scenario: Replace a model and preview
- **WHEN** 超管替换指定家具的模型与预览图并发布
- **THEN** 该家具详情能正确切换图片和 3D，拖动/复位有效，其他家具共享资源不被误改。

#### Scenario: Missing optional visual asset
- **WHEN** 某家具没有可用图标或已解绑模型
- **THEN** 显示已有占位/回退图片或隐藏不可用 3D 入口，不展示损坏图像和虚假模型。

### Requirement: Database-owned visual bindings

系统 MUST 将家具和房型与图标、预览图、房型图、GLB及其受支持展示参数的对应关系统一持久化到数据库，以稳定家具编号和资源槽位关联不可变资源对象；后台为唯一日常维护入口，前台只消费已发布绑定，不以源码映射作为在线第二真源。

#### Scenario: Add or replace a binding without deploying code
- **GIVEN** 网站已经接管数据库绑定，相关资源类型与展示参数在现有支持范围内
- **WHEN** 超管上传新图片或模型，为指定家具新增或替换绑定并发布
- **THEN** 刷新前台后加载新版本资源，HTML、JS、CSS及映射源文件字节不变，无需生成映射脚本、提交源码、重启或重新部署应用。

#### Scenario: Shared model is replaced for one furniture entry
- **GIVEN** 多个家具编号绑定同一个模型资源对象
- **WHEN** 超管仅为其中一件家具替换模型并发布
- **THEN** 仅该家具的新版本绑定改变，其他家具继续引用原模型，不覆盖共享文件内容。

### Requirement: Data-driven visual rules and explicit unbinding

系统 SHALL 将特殊预览、官方图标优先级、房型回退与受支持的模型展示参数记录为受校验的绑定数据；明确解绑或停用 MUST 不被旧硬编码重新补回。数据库参数不能包含可执行脚本或任意远程路径。

#### Scenario: Special image is explicitly removed
- **WHEN** 超管解绑特殊预览图并发布
- **THEN** 前台按该版本声明的剩余回退顺序展示或使用通用占位，不因旧 JS 覆盖规则重新显示已解绑图片。

#### Scenario: Model needs a supported material rule
- **WHEN** 超管为模型选择系统已支持的展示参数并发布，或提交未支持/可执行参数
- **THEN** 支持的配置随绑定生效；不支持或可执行内容被拒绝，不能要求运营编辑家具 ID 特判才能完成常规维护。

### Requirement: Complete migration of legacy bindings

系统 SHALL 一次性幂等接管现有模型映射、普通图标、模型预览、房型图和受支持展示例外，保留共享关系、资源指纹及历史恢复版本；启用数据库管理后，旧文件只作为明确的迁移/恢复材料，不继续覆盖在线绑定。

#### Scenario: Migrate existing model mappings
- **WHEN** 初始导入处理仓库基线中的2,295个模型关联与2,292个不同模型文件
- **THEN** 按家具编号和资源对象逐项对账并保留共享关系，重复导入不增重复绑定；实际实施基线若变化则列出差异，不能把关联数强行当作不同文件数。

#### Scenario: Catalog endpoint is unavailable after takeover
- **WHEN** 已接管数据库绑定的前台暂时无法读取活动目录
- **THEN** 保留上次成功验证的完整版本并提示重试，或显示资源暂不可用；不得悄悄启用旧源码映射来复活已替换、已解绑或已下架资源。

### Requirement: Safe published deletion

系统 SHALL 提供家具删除操作并说明效果：删除草稿后随下一次发布从可选图鉴移除；已发布条目保留历史记录，不得级联删除方案、作品或互动。未发布且零引用草稿可直接删除。

#### Scenario: Delete furniture referenced by a saved plan and build
- **GIVEN** 家具已被方案单和作品家具 JSON 使用
- **WHEN** 超管删除并发布
- **THEN** 新图鉴不再提供该条目，已有方案和作品保留用量、标识及可辨认资料，标记“已移除”；不清空点赞与浏览历史。

#### Scenario: Restore a deleted published entry
- **WHEN** 超管通过保留版本回退或恢复同一已移除条目后发布
- **THEN** 原家具编号继续使用，历史方案和作品可重新关联，不生成第二个主记录。

### Requirement: Published catalog and historical references remain consistent

系统 SHALL 在目录、方案、作品、排行与互动相关消费点采用一致的发布/停用规则，并保留各用户原有访问权限；旧固定素材和初始映射的特殊情况在接管时逐项对账。

#### Scenario: Reload after a catalog release
- **WHEN** 用户刷新图鉴、打开既有作品及查看方案导出
- **THEN** 正在使用的资料与绑定符合所选活动版本，停用家具仍可辨认，私有作品或方案不会因此公开。
