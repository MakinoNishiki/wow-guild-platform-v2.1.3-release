# REQ-221 资源管理入口前置审计

基准：`daa8a933ab54f3ea9035ffbde5df71bb5ad5be46`，2026-12-03。仅源码审计及既有用户截图证据；未访问本人的登录会话，未测量新页面布局。

## Design language

- Audited surface：`index.html` 顶部导航 → `js/app.js` 的全站路由、`anxSyncAccess` → 资源管理拟接入点。
- Design sources：`DESIGN.md`、《UI 工作方法》《魔兽管家 UI 设计规范 v2》§4、§8、§9及运营已确认的入口位置。
- Documented decisions：Vanilla JS、零构建；暗色 WoW 主题；顶部顺序「更新日志 → 访问统计 → 资源管理」；资源管理仅网站超管使用。
- Governing owners and consumers：`.ia-tab` 由 `index.html` 定义，`iaPaintRoute` 统一绘制激活态；`MasterData.isSuperadmin()` 读取可信 `app_metadata.role`；`openModal/closeModal` 与 `modalDirtyChecks` 管理编辑弹窗。
- Explicit exceptions：UI 规范 §8 桌面优先、移动端封存；§9 禁动画库。均为已知取舍，不计问题。

## Findings

| # | Problem | Evidence | Proposed change | Scope | Confidence |
| --- | --- | --- | --- | --- | --- |
| 1 | 首页说明把「更新日志」画成带锁标签，与可直接使用的顶部入口表达矛盾 | `index.html:127` 提供真实更新日志按钮，`index.html:253–259` 把相同名称放入 `aria-hidden` 的静态锁定说明；本轮用户截图与反馈直接表明其误认为不能进入页面 | 新资源管理入口复用真实 `.ia-tab`，不加入首页带锁说明；首页原说明的修改单列候选，不混入本任务 | 新入口及其文案；原首页另列候选 | 高 |

## Improve first

本任务直接提供可点击且有激活态的「资源管理」顶部入口，不让说明标签承担导航职责。首页旧说明的清理未获本次实施授权，仅记录候选。

## Selected change plan

- 证据链：运营指定位置 → 现有 `analyticsTab` → 同一 `.ia-tabs` 内紧邻其后的真实按钮。
- 复用：`.ia-tab`、`.ia-pill`、现有卡片/表单/按钮、CSS 变量及统一弹窗栈；不创建第二套顶栏。
- 拟修改：`index.html`、`js/app.js`；拟新增 `js/resourceAdmin.js`、`css/resource-admin.css`，详细任务以 OpenSpec `manage-static-resources` 为准。
- 验证：超管无公会也可进入；游客/普通用户看不到管理入口，直链不能看到草稿；切换账号清理旧数据；导航选中态、长名称、加载/空/错误态在 1366×768 与 1920×1080 检查。
- 页面尚不存在：表单排版、进度与错误状态须先交可点击交互稿，不能将本次源码审计冒充新页面实测。
- 停止条件：需要新组件、改全站 token 或扩大业务范围时，先补设计规范或重审范围。
- 文档同步：实施阶段更新 `DESIGN.md`、模块职责树与验证报告；本次仅编写开发任务。
