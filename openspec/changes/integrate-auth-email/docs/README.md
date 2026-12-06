# REQ-227 文档索引与准备状态

2026-12-06最终上线准备：REQ-226正式验收并归档到openspec/changes/archive/2026-12-06-add-email-service，主规格email-delivery已合入11条Requirement。REQ-227基础SMTP人审通过，4/7简化验收被接受，第3封/公共邮件Delivered已人工补证；不再隔离补发。47账号邮箱归属未知由运营接受风险，本期全部数据保持，不专项核验；生产入口/有效配置/RLS-RPC/IP/共享额度仍须核对。完整流程留受控上线联调，REQ-227不归档，不改生产、不提交推送或部署。执行入口：scripts/auth-email-live/docs/launch.md。下文为各阶段历史，不覆盖本裁定。

2026-12-06用户确认采用更简单方案：只补REQ-226公共邮件1封，累计4/7；不执行之前三封或五封补测。认证SMTP以已通过的注册验码/近期安全通知登记基础接入成功，旧会话完整改密和找回密码完整真实流程保持未验，生产门禁不变。

新增单文件public_only.py，复用服务器首轮冻结邮件源码和固定Node镜像，只启动一个临时Node容器，无Auth/DB/新网络，不读.env或真实Key；Key仅操作者后续隐藏输入，不进入命令参数/配置/证据，容器环境随清理销毁。一次发信自动输出Resend UUID；不在CLI录入回执，供应商Delivered与人工收件事后独立核对，未回传时保持pending_manual。共享O_EXCL预算标记防三封/单封方案叠加，失败未知不重试。

新增合成测试6/6、独立只读审查无剩余P1/P2；无真实Docker/发信，等待用户运行单封入口。不会提交、推送、部署或archive。详见[单封操作说明](../../../../scripts/auth-email-live/docs/public-one.md)。

2026-12-06补测准备：用户在确认认证邮件基础接入成功后要求继续。保留首轮已通过的注册验码/近期安全通知，不重发。第3封旧会话码仅补录已有投递/收件证明；新环境只发找回码、找回成功通知、REQ-226公邮3封，累计3+3=6，不超过原授权7。原先5封/累计8的完整补齐方案不采用；旧会话完整真实改密链仍未验，不因此勾选完整验收。实际补测尚未运行，未追加真实发送。

新工具修复回执格式错误：只重新输入UUID/PASS，不重发；网络/发信失败、未知结果和STOP仍停止。补测必须读取首轮安全evidence、继承3槽、单次上限3；一次性预算标记防止中断后重领，禁用整套7封重跑，旧邮件ID不得复用为新证明。仅在新Auth用原生管理接口建立不发信的合成账号，不连接生产或读取真实密钥。见[三封补测操作单](../../../../scripts/auth-email-live/docs/remaining.md)。

2026-12-06当前：已获本轮7封实际联调授权，真实注册验码及近期改密安全通知两类通过，认证SMTP基础接入成功；第3封回执拼写使工具停止，完整流程/公邮未验。已触发3/7，项目清理完成，剩余文件/镜像未定点删除。不得重跑或自动扩大预算，未改工具/生产/真实账号，未提交/部署/archive。最新证据见[真实联调记录](../../../../scripts/auth-email-live/docs/preparation.md)。

2026-12-06新阶段：REQ-227最终隔离集成及清理已获人工验收，不再重跑。已准备独立真实Resend联调工具：原生Auth SMTP6封+REQ-226公共REST1封，合计7封、逐封人工触发、不重试。当前仅工具/文档和合成护栏准备，实际建栈、Key注入、发信、投递和人工收件均未执行，等待本轮明确授权；生产/历史47门禁继续保留。不提交/推送/部署/archive。见[准备交付](../../../../scripts/auth-email-live/docs/preparation.md)及[最短操作单](../../../../scripts/auth-email-live/docs/runbook.md)。

第五轮真实隔离SDK安全链42/0、ready2/0、schema3/0、EXIT0；全局退出读写矩阵、跨账号RLS/RPC与recovery真实权限已验证。复用前轮原生TTL/24h/重发/消费、direct49/0、limits4/0和已接受323/218/34，不累加重复前置。Node缓存及access JWT有限残留按实测记录，生产等价性、47归属、真实SMTP/IP/额度门禁继续保留。测试栈已清理、既有容器不变，最后16个登记路径及两张新增测试镜像已回传completed，生产Auth及0B锁保留。详见[最终报告](../../../../docs/REQ-227-最终集成与上线技术验收.md)。下文旧轮次是历史采样。

最新阶段：网站人工验收通过，继续最终技术验收。当前新增证据与未验项以[最终报告](../../../../docs/REQ-227-最终集成与上线技术验收.md)为准；新工具/历史/SMTP与回滚链接均在该报告。新增无WebLocks明确拒绝Scenario后共21条Requirement、46个Scenario，原27任务保持分层未验，不提前勾选。以下网站/准备阶段记录按其当时采样保留，不作为当前停止范围。

2026-12-06当前状态：准备阶段已经运营验收，网站apply已获准并完成代码接入；复用323核心原生断言与四模板/交互稿。完整项目218/218、主站Chrome34项（合成HTTP Auth）、新增Python2/2和独立审查已完成；生产SMTP/历史47归属/真实跨通道等门禁保留。默认关闭，不部署/发信/提交/归档。当前交付见[网站实施报告](../../../../docs/REQ-227-网站认证实现与验收.md)，下文准备记录保留历史。

```text
integrate-auth-email/
├── .openspec.yaml                         spec-driven元数据
├── proposal.md                            本期范围及本轮准备授权
├── design.md                              原生决策、权限及事实门禁
├── tasks.md                               27任务，5项完成；其余明确实现/未验门禁
├── specs/
│   ├── email-account-verification/spec.md  注册、历史兼容及邮箱归属风险
│   ├── password-credential-management/spec.md 原生改密/恢复/退出和直接入口
│   └── auth-mail-delivery/spec.md          SMTP、四模板及防刷额度
└── docs/
    ├── README.md                          本索引与变更记录
    ├── evidence.md                        项目/固定源码/用户回传分级证据
    ├── ui-audit.md                        主站源码审计与独立稿边界
    ├── operations.md                      配置映射、模板及原生能力表
    ├── acceptance.md                      隔离/真实联调/启用及回滚门禁
    ├── read-only-checks.md                 生产无密钥只读命令
    ├── preparation-plan.md                准备与网站增量实施账本
    └── preparation-report.md              实际结果、独立审查及操作交付
```

依赖：proposal → evidence/UI审计 → design/specs → tasks；operations定义配置/模板，acceptance定义验收；只读命令补生产事实，准备工具与主站运行代码隔离。

相关目录：[四模板与manifest](../../../../auth-email/docs/README.md)、[隔离工具/集中核查](../../../../scripts/auth-email/docs/README.md)、[本地测试](../../../../test/auth-email/docs/README.md)、[可点击稿](../../../../design-plans/req227-auth-email/docs/README.md)。只新增必要小型源码，零新增npm依赖。

## 本轮修订

- 历史邮箱审计覆盖recover、otp、magiclink、GET/POST verify及邮箱/identity变更，不把confirmed标记当归属证明。
- 固定v2.189.0的email别名、recovery/magiclink共用令牌及OTP AMR豁免如实记录；原密码保证限定password grant非恢复类，不承诺严格用途隔离。
- digest按实际运行容器image ID查询；14:44:12Z已取得ID/digest/health及部分环境。自动确认true、SMTP未匹配目标；14:51:49Z补跑取得47账号及36会籍账号聚合，确认标记不证明邮箱归属。
- v3同机原生HTTP323断言通过，四候选模板已用于本地SMTP捕获/原生渲染；测试栈、8项剩余临时路径及2张测试镜像清理已确认，生产Auth/原有共享镜像及0B安全锁保留。独立交互稿待人审，主站/固定URL/真实Resend SMTP及生产门禁未完成。

四维记录：新增功能——隔离工具、四模板候选和三流程交互稿；功能优化——分层证据/验收及集中只读命令；修复BUG——过强用途隔离、错误码和测试归因；模块调整——模板/工具/原型独立目录并同步docs，公共REST邮件及主站业务不变。

## 验证与范围

当前记录见[网站报告](../../../../docs/REQ-227-网站认证实现与验收.md)，准备阶段历史见[准备报告](preparation-report.md)。当前21条Requirement、46个Scenario、27任务，已实现网站接入并逐项标注证据/未验门禁，9项tasks有完整隔离/阶段证据完成；未把真实业务权限/生产/运营验收一并勾选。

无生产配置/SQL修改、真实密钥读取、真实用户资料使用、真实发信、提交推送、部署或archive。add-email-service及仓库已有zip保持不变，服务器上传临时包已按本期授权清理；源目录是修订依据。停止等待交互人审与后续范围确认。
