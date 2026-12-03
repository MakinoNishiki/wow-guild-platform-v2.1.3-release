# Spec Delta

## Purpose

为现有方案导出使用的品牌水印提供受控维护能力，把上传图片绑定到已存在的明确展示槽位，经预览和发布后生效，同时保留预置素材作为安全回退，避免替换影响无关皮肤与导出数据。

## ADDED Requirements

### Requirement: Manage existing brand slots

系统 SHALL 允许超管为现有金边、联盟、部落等已核对的品牌槽位上传、替换、解绑图片；不能通过任意路径或新建槽位隐式扩大模板范围。

#### Scenario: Replace a single slot
- **WHEN** 超管替换联盟槽位图片，预览并发布
- **THEN** 对应方案导出使用新版本素材，部落及其他槽位保持原有绑定。

### Requirement: Export preview and fallback

系统 SHALL 在发布前提供对应导出预览；缺失或解绑素材使用明确的预置回退，不影响已保存方案数据；回退版本恢复原绑定。

#### Scenario: Unbind a brand image
- **WHEN** 超管解绑一个现有槽位并发布
- **THEN** 对应导出采用预置素材，图片导出和复制流程保持可用，方案中的家具与用量不变。

#### Scenario: Roll back a watermark release
- **WHEN** 超管回退到保留的上一版本
- **THEN** 再次导出使用该版本的水印，缓存旧图不会冒充新活动绑定。
