# OpenSpec 文档结构与工作边界

2026-12-07正式归档完成：openspec/changes/archive/2026-12-07-integrate-auth-email，27/27任务验收处置完成；三项主spec同步21 Requirement/46 Scenario，全量严格校验8/8通过。独立规格/安全复核无新增阻断；G1风险与审计ACL/传播/保留未知核查、O1–O5按批准责任移交，未测不记通过。只本地提交，未push或生产操作。

## 当前归档与主规格（2026-12-07）

```text
openspec/
├── specs/
│   ├── email-delivery/spec.md                  REQ-226公共REST邮件，11 Requirement
│   ├── auth-mail-delivery/{spec.md,docs/}       REQ-227认证投递，8 Requirement / 17 Scenario
│   ├── email-account-verification/{spec.md,docs/} REQ-227注册与历史兼容，6 / 12
│   └── password-credential-management/{spec.md,docs/} REQ-227改密与恢复，7 / 17
└── changes/archive/
    ├── 2026-12-06-add-email-service/            REQ-226正式归档，保持不变
    └── 2026-12-07-integrate-auth-email/         REQ-227正式归档，27/27验收处置完成
```

主specs为当前行为契约，归档保存提案、设计、delta、任务和分层证据；G1风险及O1–O5仍按最终验收报告维护，不通过归档伪造测试结论。以下目录图与状态为历史采样，以本节为准。


2026-12-07最终裁定：运营批准G1必要受限原生审计完整邮箱/不可配置消除原生行为的有限例外，密码/验证码/令牌/Key及网站脱敏保护不放宽；G1实际审计ACL、日志传播与保留策略未知，已列明维护核查。O1–O5按风险/责任/触发/后续验收条件正式移交，不标测试通过。7.3/7.5完成验收处置，当前27/27，允许正式归档及同步三项主specs。风险接受不等于风险消除，BUG-148/历史47/原生会话边界/Turnstile既有决定不变。最终依据见docs/REQ-227-最终集成与上线技术验收.md首节；下文未批准/25或21任务状态均为历史。

2026-12-07归档收尾增量：六项逐Req/Scenario映射与证据已整理，新增轻量测试21项通过（恢复7、固定SDK回环HTTP1、模板/错误隐私4、临时Git/Node回退算法9）。2.2/2.4/3.3/6.2闭合，当前25/27；7.3因固定Auth原生审计保存完整邮箱与强制隐私要求冲突而未闭合，7.5待该门禁处置及最终移交批准。没有新业务代码/生产操作。源码审计不冒充原生故障实跑，Docker/健康检查替身不冒充生产回滚。详见docs/REQ-227-最终集成与上线技术验收.md的六项闭环/G1；下方21/27和更早阶段均为历史，O1–O5未补验，未自行批准维护移交。暂不archive或同步主specs。
2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

2026-12-06最终上线准备：REQ-226正式验收并归档到openspec/changes/archive/2026-12-06-add-email-service，主规格email-delivery已合入11条Requirement。REQ-227基础SMTP人审通过，4/7简化验收被接受，第3封/公共邮件Delivered已人工补证；不再隔离补发。47账号邮箱归属未知由运营接受风险，本期全部数据保持，不专项核验；生产入口/有效配置/RLS-RPC/IP/共享额度仍须核对。完整流程留受控上线联调，REQ-227不归档，不改生产、不提交推送或部署。执行入口：scripts/auth-email-live/docs/launch.md。下文为各阶段历史，不覆盖本裁定。

2026-12-06 `changes/archive/2026-12-07-integrate-auth-email/`（REQ-227）准备阶段已验收，原生核心323断言通过并完成服务器测试产物清理。现已授权网站apply并完成代码接入/主站增量测试；保留方案A、OTP原生恢复类及近期豁免，生产默认关闭。21 Requirement/45 Scenario/27tasks的实现与未验门禁分开记录，详见[报告/核查/验收索引](../changes/archive/2026-12-07-integrate-auth-email/docs/README.md)。47历史邮箱归属、原始入口/业务权限、原生增量及SMTP真实联调仍阻断启用，未生产操作/真实发信/提交/部署；两个Change均不archive。

2026-12-05新增独立Change `changes/add-email-service/`（REQ-226），含proposal、design、tasks、specs/email-delivery/spec.md及[目录说明](../changes/archive/2026-12-06-add-email-service/docs/README.md)。初次规划后人工审查通过，已授权规范修订及apply一期开发；与资源管理Change独立，不修改主specs，不archive。最新开发及自测状态见tasks与REQ-226交付记录，真实发信、部署及运营验收分别记录。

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
