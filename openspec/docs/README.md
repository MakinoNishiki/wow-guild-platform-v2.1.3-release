# OpenSpec 文档结构与工作边界

2026-12-05新增独立Change `changes/add-email-service/`（REQ-226），含proposal、design、tasks、specs/email-delivery/spec.md及[目录说明](../changes/add-email-service/docs/README.md)。初次规划后人工审查通过，已授权规范修订及apply一期开发；与资源管理Change独立，不修改主specs，不archive。最新开发及自测状态见tasks与REQ-226交付记录，真实发信、部署及运营验收分别记录。

2026-12-03：使用本机 OpenSpec 2.2.0 初始化，工具集选择 `none`；不覆盖既有 AGENTS 或安装代理配置。本目录负责行为规格与开发任务，不保存资源二进制、账号备份或服务器密钥。

```text
openspec/
├── config.yaml                       项目语言、约束与标准 spec-driven 流程
├── docs/README.md                    本结构说明与变更边界
├── specs/                            已实施并归档的主规格，当前为空
└── changes/manage-static-resources/
    ├── .openspec.yaml                变更元数据
    ├── README.md                     变更索引与任务状态说明
    ├── proposal.md                   REQ-221 动机、范围与能力边界
    ├── design.md                     技术决策、接口、职责、迁移与回退
    ├── tasks.md                      带验证条件和执行状态的开发任务
    └── specs/
        ├── resource-admin/spec.md    管理入口、权限、草稿与身份隔离
        ├── resource-upload/spec.md   分片上传、校验与处理恢复
        ├── resource-publishing/spec.md 发布、版本、回退与清理
        ├── font-catalog/spec.md      字体资料、许可及前台联动
        ├── decor-catalog/spec.md     家具完整 CRUD、数据库统一绑定、无代码换图/模型及历史保留
        └── brand-assets/spec.md      品牌槽位及方案导出联动
```

依赖：proposal → specs/design → tasks。既有草案 `docs/REQ-221-静态资源后台-设计草案.md` 提供讨论背景；本变更记录最新家具完整 CRUD 范围，前置源码审计位于 `design-plans/req221-resource-admin-audit.md`。后续修订保持台账与规格同步，避免两份设计相互矛盾。

状态约定：OpenSpec artifacts 全部 `done` 仅说明规划文件齐备；任务勾选、实现自测、运营验收、Git 推送和生产上线分别记录。本轮只生成任务，不运行 apply/archive，不将未开发功能并入主规格，不提交或推送。

核验：`openspec validate manage-static-resources --strict --no-interactive`；`openspec status --change manage-static-resources --json`。规格用 `Requirement`/`Scenario` 与 SHALL/MUST 描述外部行为，实现细节放 design，步骤与验收放 tasks。

2026-12-04：按运营要求将家具资源对应关系的数据库唯一维护源、旧映射迁移及无代码新增/替换验收补入同一变更；仍为6项能力，任务更新为51项，尚未实施。本次不新增运行时文件或执行数据库结构变更。

同日后续：运营授权新分支实现与本地测试，并已确认可点击交互稿。已进入实施阶段，SQL只在隔离库验证；Git提交、推送、上线与运营正式点验仍分别待执行。执行状态见tasks及REQ-221开发进度，本轮不archive。
