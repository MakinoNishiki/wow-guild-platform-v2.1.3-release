# Spec Delta

## Purpose

为网站超管提供独立于公会的统一资源维护入口，把业务资料、上传文件、前台绑定和发布操作组织成可回读、可预览的完整流程，避免把服务器文件列表误当作已上线业务目录。

## ADDED Requirements

### Requirement: Independent superadmin entry

系统 SHALL 在顶部「访问统计」右侧提供名为「资源管理」的可点击入口，仅可信网站超管可见；进入该页 MUST 不依赖公会成员身份。

#### Scenario: Superadmin has no guild
- **GIVEN** 已登录账号具有可信的 `app_metadata.role = 'superadmin'` 且未加入公会
- **WHEN** 点击「资源管理」或打开其直链
- **THEN** 显示资源管理页面并高亮对应顶部导航，不跳公会引导页。

#### Scenario: Guild owner is not a website superadmin
- **WHEN** 普通账号或仅有公会 owner/editor 身份的账号打开管理直链
- **THEN** 不显示后台草稿；服务端拒绝管理请求，前端给出明确的权限提示或引导登录。

### Requirement: Consistent management workflow

系统 SHALL 按字体、家具、品牌组织资源列表，支持名称或业务 ID 搜索、类型及状态筛选，显示绑定对象、文件大小、当前版本、最后修改和使用位置；上传、处理与发布状态 MUST 分开显示。

#### Scenario: Upload has completed but not published
- **WHEN** 某资源文件已上传并通过处理，运营尚未发布
- **THEN** 后台显示待发布状态及预览入口，普通前台仍显示当前已发布目录。

#### Scenario: Request fails or list is empty
- **WHEN** 管理列表加载失败或筛选无结果
- **THEN** 显示对应错误与重试入口或空态，不清除已保存草稿，也不把失败冒充空目录。

### Requirement: Readback and conflict-aware editing

系统 SHALL 将草稿保存到唯一业务数据源并回读后再确认成功；编辑 MUST 使用修订号检测并发冲突；未保存内容在关闭、返回或切换页面前提示放弃确认。

#### Scenario: Concurrent modification
- **GIVEN** 两个编辑会话基于相同修订号
- **WHEN** 后保存的会话提交已过期修订
- **THEN** 拒绝覆盖并保留本次输入，提示读取最新差异后重试。

#### Scenario: Saved draft reopened
- **WHEN** 保存完成后刷新页面或用同账号在另一浏览器打开该条目
- **THEN** 回读一致的已保存资料及修订号，不能只靠本机缓存显示成功。

### Requirement: Private state follows current identity

系统 MUST 在退出、切换账号或失去超管权限时隐藏管理入口并清除私有草稿、预览与任务状态；所有管理操作 SHALL 在服务端重新检查当前身份与所需权限。

#### Scenario: Delayed response after account switch
- **WHEN** 账号 A 的请求尚未返回时切换到账号 B
- **THEN** A 的迟到结果不能写入 B 的页面状态；B 无权读取或继续 A 的上传任务。

#### Scenario: Permission revoked before publishing
- **WHEN** 已打开页面的超管在发布前被撤销权限
- **THEN** 发布请求被拒绝，不产生新活动版本，并提示登录或权限变化。
