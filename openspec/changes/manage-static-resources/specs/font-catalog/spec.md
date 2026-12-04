# Spec Delta

## Purpose

让超管维护字体原件及可供网站消费的完整字体资料，复用已有覆盖与样张规则，在发布后自动接入字体浏览和应用流程，并保留来源许可、既有资源及用户安装行为的可追溯性。

## ADDED Requirements

### Requirement: Editable font entries with provenance

系统 SHALL 支持字体条目的新增、编辑、替换和下架，维护稳定 ID、名称、别名、语种、分类、来源、许可与原件绑定；缺少必要来源/许可时不能发布。

#### Scenario: Add a complete font entry
- **WHEN** 超管填写资料、提供来源与许可并上传受支持原件
- **THEN** 后台生成可回读草稿，处理完成后提供预览，发布前不进入普通前台列表。

#### Scenario: Incomplete provenance
- **WHEN** 超管尝试发布缺少必要许可或来源的字体
- **THEN** 系统标明缺失项、保留草稿，并拒绝发布。

### Requirement: Compatible coverage and preview generation

系统 SHALL 按现有字体覆盖和场景样张规则处理原件，采用默认实例；生成内容不能作为任意上传脚本执行，失败状态须可见。

#### Scenario: Variable font preview
- **WHEN** 处理包含多个字重或可变轴的字体
- **THEN** 默认预览按既有默认实例规则生成，简/繁/外文字段及覆盖统计保持一致口径。

### Requirement: Published fonts are usable by the existing tool

系统 SHALL 在发布后让字体条目可搜索、预览并由用户主动应用，应用后回读指纹；下架停止新的选择但不远程撤回用户已安装字体。

#### Scenario: Publish and apply a new font
- **WHEN** 新字体发布后用户打开字体工具并选择应用
- **THEN** 显示新条目及正确样张，确认后获取对应版本原件，在隔离验证目录应用并回读一致；恢复原字体仍可用。

#### Scenario: Font is withdrawn after a user installed it
- **WHEN** 超管发布字体下架
- **THEN** 新的可选目录不再展示该字体，用户已安装内容不被静默修改，保留版本仍可回溯。

### Requirement: Preserve imported baseline

系统 SHALL 幂等接管已有字体及来源许可，不重复生成业务 ID、不丢失未知字段或原件指纹；Git 初始快照与在线目录不成为两个同时可编辑的数据源。

#### Scenario: Repeat initial import
- **WHEN** 相同初始目录重复导入
- **THEN** 字体数量和稳定 ID 不增加，原许可、指纹及已确认业务编辑不被悄悄覆盖。
