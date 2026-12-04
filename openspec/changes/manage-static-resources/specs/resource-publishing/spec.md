# Spec Delta

## Purpose

把后台草稿转换为一致的前台活动版本，协调业务资料、资源文件与缓存，在发布失败、重复操作、并发修改及回退时保留可用结果，并阻止清理仍被用户数据或历史版本使用的文件。

## ADDED Requirements

### Requirement: Complete atomic release

系统 SHALL 先校验和准备完整业务快照及全部文件，再以活动基准版本进行原子激活；资料与资源绑定 MUST 属于同一发布结果，回读确认后才能显示成功。

#### Scenario: Object preparation succeeds but activation fails
- **WHEN** 文件已准备完毕而数据库激活失败
- **THEN** 前台仍使用旧活动版本，任务保留失败状态与已准备对象，可重试且不能冒充已发布。

#### Scenario: Duplicate or concurrent publish
- **WHEN** 相同请求重试，或两个请求基于同一活动版本竞争发布
- **THEN** 相同幂等键及输入复用同一结果；过期基准被拒绝且不能覆盖另一次已生效发布。

### Requirement: Version-consistent public reads and caching

系统 SHALL 仅公开已发布目录，静态内容使用不可变版本 URL；活动版本可重新验证；一次页面目录 MUST 一致引用同一版本，旧固定版本及 URL 的内容不被覆盖。

#### Scenario: Edge cache retains previous resource
- **WHEN** 新资源发布后 EdgeOne 仍缓存旧版本 URL
- **THEN** 新目录引用新版本 URL，旧 URL 继续返回原字节，前台不会把旧内容认作新版本。

#### Scenario: Active version refresh with unsaved input
- **WHEN** 重新进入模块或主动刷新发现新的活动版本
- **THEN** 系统更新目录时保留用户筛选、已有方案及未保存输入，不把页面混合为两个发布版本。

### Requirement: Audited rollback

系统 SHALL 支持将活动指针回退到经过完整性验证的保留版本，并记录操作者、前后版本和结果；回退 MUST 保留已有用户数据及后续版本对象。

#### Scenario: Roll back a published replacement
- **WHEN** 超管选择保留的上一版本并确认回退
- **THEN** 前台目录与资源恢复为该版本的一致结果，审计可追溯且用户方案不被删除。

### Requirement: Reference-aware deletion and cleanup

系统 MUST 区分业务下架/删除与物理文件清理；清理须重新核对当前和保留版本、方案、作品 JSON、互动及固定恢复清单引用，并与发布串行化最终检查。

#### Scenario: Resource retained by historical reference
- **WHEN** 超管请求清理被方案、作品或 `20261203-v1` 固定清单引用的文件
- **THEN** 系统拒绝物理清理并说明引用类型，不泄露无权查看的用户私有内容。

#### Scenario: New reference appears during cleanup preview
- **GIVEN** 清理预览显示对象零引用
- **WHEN** 正式清理前出现新绑定或发布版本
- **THEN** 系统重新核对并拒绝删除，不能使用过期预览结果授权清理。

#### Scenario: Unreferenced abandoned upload
- **WHEN** 未发布暂存文件满足保留期且经最终核对没有引用
- **THEN** 系统可受控清理并记录结果，不影响活动目录及保留版本。
