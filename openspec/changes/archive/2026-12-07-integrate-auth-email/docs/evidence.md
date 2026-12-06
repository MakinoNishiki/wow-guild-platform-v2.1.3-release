# 现状与能力证据

2026-12-07最终裁定：运营批准G1必要受限原生审计完整邮箱/不可配置消除原生行为的有限例外，密码/验证码/令牌/Key及网站脱敏保护不放宽；G1实际审计ACL、日志传播与保留策略未知，已列明维护核查。O1–O5按风险/责任/触发/后续验收条件正式移交，不标测试通过。7.3/7.5完成验收处置，当前27/27，允许正式归档及同步三项主specs。风险接受不等于风险消除，BUG-148/历史47/原生会话边界/Turnstile既有决定不变。最终依据见docs/REQ-227-最终集成与上线技术验收.md首节；下文未批准/25或21任务状态均为历史。

2026-12-07归档收尾增量：六项逐Req/Scenario映射与证据已整理，新增轻量测试21项通过（恢复7、固定SDK回环HTTP1、模板/错误隐私4、临时Git/Node回退算法9）。2.2/2.4/3.3/6.2闭合，当前25/27；7.3因固定Auth原生审计保存完整邮箱与强制隐私要求冲突而未闭合，7.5待该门禁处置及最终移交批准。没有新业务代码/生产操作。源码审计不冒充原生故障实跑，Docker/健康检查替身不冒充生产回滚。详见docs/REQ-227-最终集成与上线技术验收.md的六项闭环/G1；下方21/27和更早阶段均为历史，O1–O5未补验，未自行批准维护移交。暂不archive或同步主specs。
2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

2026-12-06最终采集核对完成：六函数正文与仓库最终SQL规范化后词法一致（字符串精确），owner/path/ACL已有附件支持；DOTENV_ENABLED+READABLE、无AUTH_EMAIL_*注入，宿主.env+restart可加载。部署脚本快进/检查/重启/OLD_REVISION回退逻辑已人工审阅，但仅代码回退、实际未演练。BUG-148继续延期，不改历史账号。本轮仅文档提交；origin/master仍138e20c，无需重复回归。发现既有Deploy任务31123501294当前queued（旧head beecfd615fdf05b2ca70c44753fc7e9e9d5829fc），按用户条件停止推送；未取消、触发或执行部署。上线现场IP/模板/SMTP生效和受控流程仍待正式授权。

2026-12-06 ACL补证：SQL59公会/通知客户端撤权、角色非super/BYPASSRLS及public无CREATE已取得生产只读证据，关闭这些元数据门禁；六函数结构/ACL吻合但正文未回传，保留最小正文核对。world_boss_loot匿名可写登记BUG-148，运营暂缓，本期不整改。网站无AUTH_EMAIL_*注入，新开关可由/app/.env在restart加载（须排除skip-dotenv）；脚本reset/rollback未完整审阅，不称回滚已实测。整项tasks仍仅9/27勾选，局部门禁关闭不冒充整项完成。最终可执行顺序见scripts/auth-email-live/docs/launch.md。

2026-12-06生产采集后：部署路径/版本/网络/配额及RLS-RPC附件已回传；Auth缺省按固定v2.189.0源码解释。关键缺口为未配RATE_LIMIT_HEADER导致相关IP limiter跳过，整改候选为Caddy强制覆盖专用头，不信任公网/整个Docker段或动态容器IP。world_boss_loot、28零策略表和6个anon DEFINER仍须有效ACL/定义核查；尤其SQL59的公会/通知撤权不能只凭策略存在判断。生产差异、必要只读查询与发布步骤见scripts/auth-email-live/docs/production.md及launch.md。4/7、历史47风险接受和REQ-226归档不变，不改生产、账号或执行SQL。

2026-12-06最终运营裁定：REQ-226正式验收并授权归档；REQ-227认证SMTP基础链路验收通过，第3封及公共邮件Delivered已人工补证。接受4/7简化方案，不再隔离补发。47历史账号默认正常邮箱、原数据全部保留；邮箱归属未知和潜在接管风险由运营接受，不伪称已核验。其余真实完整流程转受控上线联调；生产入口/配置/权限/限流/共享额度仍须闭合。本段覆盖下文旧阶段待验/待专项归属要求，不授权生产修改、Git提交推送或部署。

2026-12-06真实单封回传：REQ-226公共模块已获Resend真实受理，messageId=01a24b1b-7658-787b-b611-3024417c76eb；用户提供实际收件截图，开发侧视觉核对中文From魔兽管家<noreply@ddctl.com>、主题与固定中文正文均符合预期，不保存完整收件地址/邮件原文。可登记公共模块基础接入成功。供应商Dashboard独立Delivered事件未回传，仍待核对；不由QQ截图推定该事件已独立取证。

累计实际触发4/7，不再发信。单封临时容器cleanup=completed、existingContainerIdentityStateUnchanged=true，runLabel=925234e023974fe9。认证SMTP基础成功继续保留；旧会话完整真实改密和找回密码完整真实流程未验，47历史归属/生产安全门禁不变。2026-12-06操作方回传定点清理completed：已删除本轮5个登记路径及清理脚本自身；Node/Postgres镜像均为preexisting，按原有资源保留，生产Auth和安全锁保留；existing_container_identity_state_unchanged=true。仅确认登记范围清理完成，不宣称全服务器无残留，不提交/推送/部署/archive。

2026-12-06用户确认采用更简单方案：只补REQ-226公共邮件1封，累计4/7；不执行之前三封或五封补测。认证SMTP以已通过的注册验码/近期安全通知登记基础接入成功，旧会话完整改密和找回密码完整真实流程保持未验，生产门禁不变。

新增单文件public_only.py，复用服务器首轮冻结邮件源码和固定Node镜像，只启动一个临时Node容器，无Auth/DB/新网络，不读.env或真实Key；Key仅操作者后续隐藏输入，不进入命令参数/配置/证据，容器环境随清理销毁。一次发信自动输出Resend UUID；不在CLI录入回执，供应商Delivered与人工收件事后独立核对，未回传时保持pending_manual。共享O_EXCL预算标记防三封/单封方案叠加，失败未知不重试。

新增合成测试6/6、独立只读审查无剩余P1/P2；无真实Docker/发信，等待用户运行单封入口。不会提交、推送、部署或archive。详见[单封操作说明](../../../../../scripts/auth-email-live/docs/public-one.md)。

2026-12-06补测准备：用户在确认认证邮件基础接入成功后要求继续。保留首轮已通过的注册验码/近期安全通知，不重发。第3封旧会话码仅补录已有投递/收件证明；新环境只发找回码、找回成功通知、REQ-226公邮3封，累计3+3=6，不超过原授权7。原先5封/累计8的完整补齐方案不采用；旧会话完整真实改密链仍未验，不因此勾选完整验收。实际补测尚未运行，未追加真实发送。

新工具修复回执格式错误：只重新输入UUID/PASS，不重发；网络/发信失败、未知结果和STOP仍停止。补测必须读取首轮安全evidence、继承3槽、单次上限3；一次性预算标记防止中断后重领，禁用整套7封重跑，旧邮件ID不得复用为新证明。仅在新Auth用原生管理接口建立不发信的合成账号，不连接生产或读取真实密钥。见[三封补测操作单](../../../../../scripts/auth-email-live/docs/remaining.md)。

## 本轮真实SMTP部分成功（当前状态）

2026-12-06真实回传：Auth→Resend SMTP→实际邮箱的基础接入已成功。注册验证码完成收件/原生验码，近期正确原密码改密及原生中文安全通知完成；两封均由操作者核对Resend受理/delivered/实际收件后录入PASS。第3封旧会话验证码已触发HTTP200，但回执把delivered误写为deliverd，工具按严格格式停止，尚未入账，不视为SMTP故障。旧会话nonce提交/成功通知、recovery完整真实邮件流程与REQ-226公共REST真实单封未验，不把基础接入成功写成7封全部验收。

本轮授权预算7封，已触发3封、不自动重发或扩大；原栈已cleanup completed且既有容器状态不变，退出1。state=/tmp/req227-smtp-lmcgg4wh、project=req227smtp_92f7bdb27b17，源码目录=/tmp/req227-smtp-bundle.Pq6Lok；剩余私有状态/源码/ZIP/候选镜像保留至定点清理，不声称文件已清除。生产及47账号门禁继续保留，不提交/推送/部署/archive。

2026-12-06新阶段：REQ-227最终隔离集成及清理已获人工验收，不再重跑。已准备独立真实Resend联调工具：原生Auth SMTP6封+REQ-226公共REST1封，合计7封、逐封人工触发、不重试。当前仅工具/文档和合成护栏准备，实际建栈、Key注入、发信、投递和人工收件均未执行，等待本轮明确授权；生产/历史47门禁继续保留。不提交/推送/部署/archive。见[准备交付](../../../../../scripts/auth-email-live/docs/preparation.md)及[最短操作单](../../../../../scripts/auth-email-live/docs/runbook.md)。

## 最终集成定点清理回传（2026-12-06）

操作方在VM-4-5-ubuntu切换/tmp后，核对cleanup-req227-final.py的SHA256=3448dfca78bf21ad6e406fe88f704decd5b98419e96abc634a82f9a741f2abb8为OK，依次运行预览和--apply；回传checked_only及completed，existing_container_identity_state_unchanged=true。未提供独立UTC完成时间，不补造时间。

removed_paths共16个：五个state（52kfw7eu/1nvphdv3/xbvs2plp/w3v4cy9q/3vt2iv5e）、四个补丁目录（diag.kmcZFX/bootstrap.XnELRL/sdk.b7t9Nc/role.sX6DDg）、五份原运行/补丁ZIP、req227-final.VeEJmq及cleanup-req227-final.py。精确全路径与完整image ID由原始安全JSON及工具固定登记集合对应。

postgres:17.6-alpine的sha256:d741b376874687de90374fd34f55c6b2760e8f7bd7e4ae5cd47f50757fc08cf8与node:22.16.0-alpine的sha256:fb419a5d2f1d0d7ebb463275ecb1b4e71b70ecc6b8afa26e48cbe8918cfd944b均status=removed。preserved_auth_image为sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7，preserved_lock_file为/tmp/req227-auth-cohost.lock。不删Auth/REST/Caddy及原有共享镜像，不prune/force。

确认本轮隔离运行与登记产物清理均已收尾；不将既有容器状态相同扩大为生产功能/性能验收，不称全服务器无残留。保留47归属、生产入口/IP/有效RLS、真实SMTP及额度等门禁，停止本轮，不自动发信、提交、推送、部署或archive。此结论覆盖下文旧阶段的清理待回传状态。

第五轮真实隔离SDK安全链42/0、ready2/0、schema3/0、EXIT0；全局退出读写矩阵、跨账号RLS/RPC与recovery真实权限已验证。复用前轮原生TTL/24h/重发/消费、direct49/0、limits4/0和已接受323/218/34，不累加重复前置。Node缓存及access JWT有限残留按实测记录，生产等价性、47归属、真实SMTP/IP/额度门禁继续保留。测试栈已清理、既有容器不变，最后16个登记路径及两张新增测试镜像已回传completed，生产Auth及0B锁保留。详见[最终报告](../../../../../docs/REQ-227-最终集成与上线技术验收.md)。下文旧轮次是历史采样。

## 最终集成增量（2026-12-06）

第四轮：ready2/0、schema3/0、SDK14/1、reauth59910/0；599实际PUT3ms/完成764ms/200已通过。SDK与同一JWT的raw REST均401，未进入RLS行数判断。固定源码定位隔离缺省JWT默认组导致空role，补authenticated普通角色/原生声明布尔契约，未改权限/RLS/生产；Python13/13，修正实机待定。当前只重试SDK链，已通过原生不重复；global撤销负例须原生错误而非任何error。项目req227auth_ddc169fbcf23已清理、原容器不变；state=/tmp/req227-auth-w3v4cy9q、SDK补丁目录=/tmp/req227-sdk.b7t9Nc。

第三轮：bootstrap修正后ready2/0、schema3/0，真实Auth直连/TLS200、业务基线成功；sdk21/1（本人profile）、native80/1（reauth599）、direct49/0、limits4/0，EXIT1。项目req227auth_f7600565b0e3 cleanup completed、既有容器不变；state=/tmp/req227-auth-xbvs2plp、bootstrap目录=/tmp/req227-bootstrap.XnELRL。SDK后续权限/RPC/global未执行；599完成跨界并不证明nonce校验跨界。固定SDK真实复现70秒JWT<90秒提前刷新窗口导致关闭autoRefresh仍按需刷新，profile改180秒，仅隔离值；补原始/SDK对照与实际PUT起始诊断，原授权内仅重试两条失败链。Python12/12、真实SDK+合成HTTP2/2、诊断6/6，剩余实机未定，已通过阶段复用。并发同码接受2、限流40312/42928及direct入口真实边界详见最终报告，不冒称生产验收。

第二轮：诊断包b62c…已应用，ready仍失败；Auth exited=1/oom=false，TLS反代502、直连超时，edge/website HTTP200，其他服务运行/健康；项目req227auth_aac2c6234b63 cleanup completed，既有容器未变，EXIT=1。state=/tmp/req227-auth-1nvphdv3、诊断解压=/tmp/req227-diag.kmcZFX。固定Auth初始迁移与测试init都定义auth.uid，但旧init先以postgres取得owner，Auth角色无法replace，已定位确定夹具冲突（未读取原始报错）。只将兼容函数移至Auth迁移成功后、业务schema之前；源级护栏先红后绿，Python11/11，实机启动及后续合同仍待，不调整生产/Auth权限/限额。

最新实机：v1 SHA匹配、check通过、操作方明确授权run；首次ready仅capture通过、Auth就绪失败（1/1）、EXIT=1；项目req227auth_250e9c721ecf已cleanup completed，既有容器身份/状态未变。state=/tmp/req227-auth-52kfw7eu，解压=/tmp/req227-final.VeEJmq。业务schema及sdk/native/direct/limits未执行。现有输出缺底层分类，不能判定真实根因；已准备仅诊断补丁，资源/profile/生产不变，新增Node6/6和Python2/2仅证明诊断分类/脱敏护栏。原授权内重试不另索授权，不重跑323；所有未验门禁仍保留。

网站阶段人工验收通过；原323/218/34未受影响部分复用。本机真实Chrome合成HTTP复现无WebLocks跨标签迟到注册覆盖，修复后6/6；受影响Node20/20（service10/cloud7/RPC3）、Python8/8。RPC由源码基线auth.uid与先红后绿传输回归定位，真实DB贯通仍待。独立审查发现恢复拒绝测试会吞自身断言，已将操作捕获与断言分离；不把此修复当原生合同已运行。

操作方只读资源回传2026-12-05T18:15:00Z，4核、可用约1.7GiB、40GiB盘余量、无req227容器。七服务额定848MiB/1.45CPU，实际check/run尚待，代理未连接服务器。完整[最终报告](../../../../../docs/REQ-227-最终集成与上线技术验收.md)保留未验门禁，四模板/生产/真实投递没有新增成功结论。

最终补充：配置/模板5与既有服务器权限5项受影响回归通过，本轮去重Node30/30；OpenSpec严格校验通过，独立审查发现吞断言P2已修并复核关闭。首次补跑旧服务器测试漏设skip-dotenv造成模块尝试读取本机配置的偏差，已在最终报告披露；随后显式跳过并用合成配置复验，不查看文件内容追查。无生产访问/真实发信。

2026-12-05，代码基线5e52e3f。证据分级：本地源码已核对；官方固定版本源码已核对；用户回传当前容器清单；其余生产事实尚缺。没有读取网站/服务器.env、Docker完整inspect/env、数据库凭据、真实用户行或认证令牌。

## Local architecture

| 锚点 | 已核对事实 | 本次设计影响 |
|---|---|---|
| index.html:23；assets/vendor/supabase-js-2.js | 本地vendor，X-Client-Info声明supabase-js/2.111.0；SHA-256为0c2562701c7ac6da5f79607f1e001c5d7fa1a56a591cf383996c4212267a925d | 不再按CDN浮动主版本估计；里面2.97.0字样是Realtime服务端最低版本错误提示，不能当SDK/Auth版本 |
| assets/vendor/supabase-js-2.js:_updateUser | 运行实现将传入attributes展开进PUT /user请求body，并使用当前session JWT | current_password/nonce不因缺少字面量而被客户端字段白名单丢弃；这是源码确认，目标服务端组合仍需实际合同测试 |
| js/cloud.js:initSupabase，约36–68行 | 从/api/supabase-config取URL/anonKey，主客户端持久化localStorage(wow_raid_supabase)，自动refresh | 恢复流程不能随意写主存储或触发普通登录 |
| js/cloud.js:setupAuthListener，约171–202行 | 处理SIGNED_IN/SIGNED_OUT/TOKEN_REFRESHED，无PASSWORD_RECOVERY分支；SIGNED_IN异步初始化业务 | 需要显式恢复状态和迟到事件守卫，回调内不await |
| js/cloud.js:206–254 | signInWithPassword；signUp返回user就调用onUserSignedIn，session缺失时还会查现有session | data.user不是登录证明，新确认策略必须重做初始化门禁 |
| js/cloud.js:271–296 | verifyCurrentPassword独立请求GoTrue token，再updateUser仅传password | 两个调用由客户端编排，直接PUT /user可绕过前一个调用；需权威服务端策略 |
| js/app.js:832–879 | 改密校验旧/新/确认，成功调用handleSignOut，注释声称即刻失效 | 保留提前反馈与退出入口，但撤销边界需重新测量 |
| js/app.js:1662–1755 | handleLogin/handleRegister以token进入壳；注册无token只回登录遮罩，无验码状态；user_register埋点 | 增加pending步骤，不能注册请求成功即记已完成 |
| js/cloud.js:onUserSignedIn/ensureTagNum/loadUserGuilds | 登录后加载会籍、分配个人数字ID及选择公会 | 只能在有效正常会话后触发；保留跨账号清理与幂等 |
| server.js:verifyTokenCached，约550行 | 调Auth /user后身份缓存60秒，公会角色另缓存120秒；业务读可直连PostgREST | 删refresh或UI退出不保证所有通道立刻拒绝旧JWT |
| index.html:2285–2300、2475–2512；css/main.css:3025起/3304起 | 登录/注册与用户中心原有表单、字段提示/按钮/密码规则可复用；无OTP和找回入口 | UI审计及流程规划见ui-audit，不改运行界面 |
| lib/email/、REQ-226 | 独立Resend REST发送、默认DDCTL、未接Auth；已推送且真实验收未完成 | 本期Auth走SMTP，发件名魔兽管家单独配置，不归档、不改公共模块 |

## Version and production unknowns

| 信息 | 当前证据 | 不可推断的内容 |
|---|---|---|
| Auth版本 | 用户回传2026-12-05T13:50:23Z，VM-4-5-ubuntu的supabase-auth声明supabase/gotrue:v2.189.0，healthy | 实际image ID/digest、health版本及实际安全开关，不能仅凭tag认定构建相同 |
| 邮箱策略/用户数 | docs/调研报告-SupabaseAuth摸底-20261014.md记录mailer_autoconfirm=true、41用户 | 当前确认策略、总数、email_confirmed_at分布、真实SMTP状态 |
| 密码策略 | 旧报告记录GOTRUE_PASSWORD_MIN_LENGTH=8及显式Compose透传 | 当前完整密码限制/开关，不能仅由网页提示推定 |
| 隔离栈 | scripts/setup-isolated-supabase.py复用镜像并默认autoconfirm=true | 不能直接拿旧脚本作为新确认策略的完整验收环境，且脚本会读环境/建栈，本次不执行 |
| SMTP | 用户说明Resend域名及基础发送已成功，网站.env已配置 | 不表示Auth容器有同样变量、出口可用、四模板或成功通知已配置 |

本轮未确认可复用且不读取秘密的已授权服务器连接，未连接生产；历史SSH/部署记录不证明当前访问可用，也不读取.env或私钥寻找通道。已提供[安全只读命令](read-only-checks.md)，由已登录正确服务器的操作方执行。只核对Auth容器Config.Image、RepoDigests/健康版本、明确白名单bool/数值及预期品牌匹配；不读取SMTP密码/Key，亦不为报告“是否配置”而读取它们。禁止完整inspect、compose config、env或用户导出。

账号只回传聚合数量与采样结论；不要调用会导出完整账号的admin/users接口来替代聚合。只读授权不等于可读秘密，不索取真实Key。无法取得以上证据时保留待核查状态，不能声称已经确认生产版本或历史兼容。

## Official capability evidence

2026-12-05查证，官方tag源码优于笼统功能介绍；Context7查询返回v2.189.0资料作为索引，再以固定源码交叉核对。

- [Auth v2.189.0 UserUpdate](https://github.com/supabase/auth/blob/v2.189.0/internal/api/user.go)：原密码服务端检查受配置控制且有recovery例外；nonce安全检查有session创建24小时窗口。这里不是生产配置结论。
- [固定版本configuration.go](https://github.com/supabase/auth/blob/v2.189.0/internal/conf/configuration.go)：已核对UpdatePasswordRequireCurrentPassword/UpdatePasswordRequireReauthentication、邮件OTP长度/有效期、SMTP与模板字段。生产须确认同构建和有效映射。
- [reauthenticate与nonce验证](https://github.com/supabase/auth/blob/v2.189.0/internal/api/reauthenticate.go)：已登录用户向绑定邮箱发原生nonce，消费在Auth内；不存在可凭Node读取nonce字段替代验证的理由。
- [recovery入口](https://github.com/supabase/auth/blob/v2.189.0/internal/api/recover.go)、[verify处理](https://github.com/supabase/auth/blob/v2.189.0/internal/api/verify.go)：邮箱发起恢复与类型化验证；不存在账号原生返回通用成功，但传输故障/耗时侧信道仍需验证。
- [Auth用户密码更新/令牌清理](https://github.com/supabase/auth/blob/v2.189.0/internal/models/user.go)、[session恢复标识](https://github.com/supabase/auth/blob/v2.189.0/internal/models/sessions.go)：应检验当前session是否保留、恢复豁免何时结束，不能把网页退出当作原子撤销证据。
- [JS reauthenticate](https://supabase.com/docs/reference/javascript/auth-reauthenticate)、[updateUser](https://supabase.com/docs/reference/javascript/auth-updateuser)、[verifyOtp](https://supabase.com/docs/reference/javascript/auth-verifyotp)、[signOut](https://supabase.com/docs/reference/javascript/auth-signout)：API职责及JWT存续限制；“有API”不等于当前服务端配置强制验证。
- [Auth模板](https://supabase.com/docs/guides/auth/auth-email-templates)：原生认证与安全通知槽位不同；本期前三模板用Token，第四密码成功通知无凭证，不把TokenHash当可公开无害资料。
- [自托管Docker配置参考](https://github.com/supabase/supabase/blob/master/docker/docker-compose.yml)：仅用于说明环境插值/容器映射层次，master为移动参考，未来必须按实际部署文件与镜像固定版本审查。
- [Resend SMTP](https://resend.com/docs/send-with-smtp)：smtp.resend.com、用户resend、受控API Key作SMTP密码，587为STARTTLS候选；是否在目标Auth库严格校验证书须隔离实测。

旧摸底报告“邮箱确认前端零改动”和“用户总数41”保留为当时记录；本次不沿用前者为实现方案、不沿用后者为当前账号数量。没有重新测量的事实全部进入design门禁。

## 2026-12-05人工审查后的补充查证

已选方案A，原生近期豁免、recovery真实权限和有限access残留已被接受；Auth补丁/定制镜像/新认证网关排除。未重新测生产，不把下面固定tag能力当当前有效配置。

- [UserUpdate及通知](https://github.com/supabase/auth/blob/v2.189.0/internal/api/user.go)：密码更新路径调用原生PasswordChanged通知，失败记录警告而不直接使密码更新请求失败；覆盖该路径的近期/旧会话和recovery，不依赖网页触发。email更新是不同参数分支，不能假设current_password也保护所有邮箱操作。
- [配置结构](https://github.com/supabase/auth/blob/v2.189.0/internal/conf/configuration.go)：确认PASSWORD_CHANGED_ENABLED、PASSWORD_CHANGED_NOTIFICATION主题/模板、SecureEmailChangeEnabled、AllowUnverifiedEmailSignIns及CAPTCHA字段。对应GOTRUE映射见operations；当前值未知。
- [发送与同类冷却](https://github.com/supabase/auth/blob/v2.189.0/internal/api/mail.go)：各用途sent_at冷却与统一sendEmail总量不同，通知也走sendEmail；跨用途不等于统一账号配额。
- [原生请求limiter](https://github.com/supabase/auth/blob/v2.189.0/internal/api/apilimiter/apilimiter.go)、[Rate解析](https://github.com/supabase/auth/blob/v2.189.0/internal/conf/rate.go)：verify/OTP请求使用5分钟补充速率与固定burst；邮件Rate裸数字按小时，带duration格式可有不同突发语义，不能只看数字。它们不是按账号/挑战失败5次封禁。
- [路由](https://github.com/supabase/auth/blob/v2.189.0/internal/api/api.go)、[IP/CAPTCHA中间件](https://github.com/supabase/auth/blob/v2.189.0/internal/api/middleware.go)：限流/CAPTCHA不覆盖所有相同操作；reauthenticate与/user nonce不等于/verify；缺限流header可能跳过来源计数。必须核查真实可信代理及所有可达路径。
- [原生global退出](https://github.com/supabase/auth/blob/v2.189.0/internal/api/logout.go)、[密码更新session处理](https://github.com/supabase/auth/blob/v2.189.0/internal/models/user.go)：显式global与更新时保留当前会话是不同动作；不承诺它们原子完成或access立即撤销。
- [邮箱变更确认](https://github.com/supabase/auth/blob/v2.189.0/internal/api/verify.go)：secure email change、autoconfirm及旧/新邮箱证明需组合验证。当前公开入口未知，不能以没有换绑UI判断关闭。
- [Supabase CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha)、[限流说明](https://supabase.com/docs/guides/auth/rate-limits)、[Turnstile服务端验证](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)：支持原生Turnstile评估；只显示widget无效，覆盖/失败/重放及网络依赖要实测，不照搬托管管理入口设置自托管。
- [Resend账号限额](https://resend.com/docs/knowledge-base/account-quotas-and-limits)：账号额度与Key权限不是同一层；SMTP/REST预算按实际账号/套餐确认，不沿用旧免费额度数字。本次没有登录供应商或使用Key核查。

历史邮箱可信度为风险推断：自动确认不会证明实际收件人。confirmation_sent_at可被密码更新清理，identity邮箱标记也可能自动赋值，所以仅靠时间戳/计数不能恢复可靠验证来源。接管影响需以合成隔离样本、历史配置区间及可用审计证据评估，不能向真实历史地址试发。

## 本轮实施准备证据

用户指定另一台Docker主机，稍后回传结果。本机无Docker/Podman/可用WSL，运行stack.py --run实际返回Docker unavailable / not_passed；没有创建隔离容器。生产回传还包含DB声明supabase/postgres:17.6.1.136、网站wow-butler-portal:20261205，均只是该时间点的清单，不是配置或账号审计证据。

固定源码语义（仍需官方镜像HTTP验证）：

| 验证type | v2.189.0令牌来源/行为 | 安全边界 |
|---|---|---|
| signup | confirmation token | 不承诺email别名不能接受 |
| email | 先confirmation，再recovery家族；后一种归magiclink | 不是仅注册验证的独立权限域 |
| recovery、magiclink | 共享RecoveryToken/RecoverySentAt校验 | 不能宣称两类码绝对互斥 |
| POST verify | 签发otp AMR | 不能仅按前端type决定会话豁免 |
| 原生IsRecovery | OTP、MagicLink、Recovery属于恢复类 | 原密码保证限定password grant且非恢复类会话 |

依据：[verify.go](https://github.com/supabase/auth/blob/v2.189.0/internal/api/verify.go)、[factor.go](https://github.com/supabase/auth/blob/v2.189.0/internal/models/factor.go)、[wire错误码](https://github.com/supabase/auth/blob/v2.189.0/internal/api/errors.go)、[令牌hash](https://github.com/supabase/auth/blob/v2.189.0/internal/crypto/crypto.go)。合同准备了48格来源/type/POST码/POST hash/GET hash矩阵，记录AMR和更新例外；不是本轮48格通过。历史审计覆盖recover、otp、magiclink、GET/POST verify、邮箱及identity变更，不能以关闭网页入口代替审计。

本机已运行SMTP协议/模板指纹/错误语义测试及配置护栏，真实Chrome验证独立交互稿；最终数量和完整回归见[准备交付报告](preparation-report.md)。这些结果不证明Auth原生合同、生产账号兼容、Resend SMTP/TLS或真实邮件送达。四候选模板尚未发布固定URL，主站三个认证流程尚未改造。

## 2026-12-05第二次生产回传（14:44:12Z）

来源为用户粘贴的只读脚本输出，主机VM-4-5-ubuntu；代理未登录。本节覆盖此前“当前ID/digest/health未取得”的状态，保留旧记录的时间边界。

| 项目 | 回传事实 | 结论与限制 |
|---|---|---|
| 运行镜像 | supabase/gotrue:v2.189.0，running，health v2.189.0 | 当前版本字符串及指纹已取得，不只是tag |
| image ID | sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7 | 从运行容器.Image取得 |
| RepoDigest | supabase/gotrue@sha256:385184459f57569c54c25209f51f3b2be99ddd7c4ce9e3555b5d3eea8447b7cf | 按运行image ID查询；另一架构测试镜像不假称同ID |
| 邮箱/自动确认 | EXTERNAL_EMAIL_ENABLED=true、MAILER_AUTOCONFIRM=true | 容器环境观察；自动确认不能证明历史邮箱归属 |
| access TTL | GOTRUE_JWT_EXP=3600 | 配置1小时，不等于global后全通道残留恰好1小时 |
| SMTP | PORT=2500，HOST/FROM/BRAND_EXPECTED均false_or_unset | 不匹配Resend目标/品牌；不推定实际供应商或密码状态，不读原值/秘密 |
| 安全开关 | 原密码、reauth、成功通知、secure email change、未验证登录等变量UNSET | 仅未显式注入，不一概解释false；有效默认/覆盖及行为待核对 |
| OTP/限流/CAPTCHA | 对应白名单变量UNSET | 6位/600秒/60秒目标不能记为生产已配置；不推定原生无任何默认限制 |
| DB聚合 | psql: definition of service "" not found | 连接参数处理阶段失败，未取得账号聚合，不是账号数据异常 |

根因：旧命令以PGSERVICE=空值尝试清理环境；libpq的parseServiceInfo只对NULL视为没有service，空字符串仍查找名称。修复为env -i、明确PATH/PGPASSFILE/PGSERVICEFILE/连接超时，移除继承PGSERVICE/PGPASSWORD等；只影响本次psql子进程，不改变容器配置。依据：[PostgreSQL17环境变量](https://www.postgresql.org/docs/17/libpq-envars.html)、[主版本源码](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/interfaces/libpq/fe-connect.c)。

固定Auth源码中secure email change默认true，而原密码/reauth为无true默认的bool、密码成功通知默认false，说明UNSET不能统一等同关闭。这是[源码默认推断](https://github.com/supabase/auth/blob/v2.189.0/internal/conf/configuration.go)，不是当前服务端绕过/通知合同实测，也未核查其他加载来源。不得为补事实改autoconfirm、修改历史账号或真实发起恢复。

新增真实Bash执行/Docker参数边界回归；脚本和文档旧命令均失败，修复后Python共5/5通过。Docker为替身边界，不证明真实DB连通。等待补跑脱敏聚合、邮箱/身份原始入口和历史可信度核查及另一台主机原生HTTP结果；无生产写入或真实发信。

## 2026-12-05生产聚合补跑（14:51:49.643609Z）

来源为用户回传的同一生产机补跑结果。env -i的psql命令已连通，BEGIN/SET、全部查询及ROLLBACK成功；此前DB连接/基本聚合缺证据项在此闭合。只记录脱敏聚合，不保存用户行、邮箱清单或认证凭据。

| 聚合 | 数量 | 可证明的范围 |
|---|---:|---|
| auth.users总数 | 47 | 此采样时间点账号总数 |
| 邮箱非空 | 47 | 不证明邮箱可投递或属于账号本人 |
| email_confirmed_at非空 | 47 | 仅数据库确认标记，不计为真实验证通过人数 |
| email_confirmed_at为空 | 0 | 当前无该标记为空的账号，不推断未来新注册 |
| invited_at非空 | 0 | 当前无邀请标记，不推断全部历史创建来源 |
| 有确认标记且confirmation_sent_at为空 | 47 | 不能证明从未验证；该发送时间可被原生流程清理 |
| email provider identities / distinct users | 47 / 47 | 本次identity聚合只返回email组，不证明完整身份变更历史 |
| 至少一条guild_members关联的账号 | 36 | 按EXISTS计账号，不是会籍总行数；其余11个仅无当前会籍，其他个人/家宅资产未覆盖 |

本次有“password file /dev/null is not a plain file”警告；libpq检查该路径为非普通文件后跳过密码文件读取，不阻止本次本地连接。后续查询和ROLLBACK已完成，无须为消除警告创建真实密码文件、提供密码或改变认证配置。依据：[PostgreSQL17 libpq源码passwordFromFile](https://github.com/postgres/postgres/blob/REL_17_STABLE/src/interfaces/libpq/fe-connect.c)。

当前autoconfirm=true与这些确认/发送标记相符，但不能据此断定47个账号都由自动确认创建，亦不能断定全部从未真实验过邮箱。邮箱归属来源仍统一标未证实；未来打开真实邮件投递后，recover/otp/magiclink/GET和POST verify及邮箱/identity入口可能把错误或他人邮箱的持有者转换为账号权限。继续阻断未经审查的生产开放，不批量重验/改确认状态、不真实试发。历史来源与业务引用全覆盖、公开入口审计及隔离HTTP合同仍待完成。

## 主机条件更正：当前只有生产主机

用户更正只有VM-4-5-ubuntu，撤回先前另一台Docker主机的事实。原生方案A及独立合成Auth/DB/SMTP目标不变，不再等待不存在的主机；当前仅评估同机可行性，不代表获准创建生产宿主上的测试资源。

旧stack.py/ZIP仍拒绝该hostname/daemon/生产容器名，不能删判断绕过。现脚本只查Docker总内存/临时目录空间，未检查MemAvailable、Docker数据盘余量和生产负载，不足以判断同机安全。四服务内存限额合计1152MiB、各1CPU；拉镜像/启动/共享I/O仍可能竞争生产资源，独立网络不等于独立宿主资源。

下一步只回传nproc、uptime、free -h、根/临时/Docker数据盘df及docker stats --no-stream，不读取秘密/用户。余量足够后再准备限额、随机项目/新卷、无宿主端口、不加入生产网络、不挂生产数据/凭据、只清理本轮资源的同机候选及中止说明，供确认；当前不创建/停止任何容器或改生产配置。

依据：[Docker资源限制](https://docs.docker.com/engine/containers/resource_constraints/)、[Compose内部网络](https://docs.docker.com/reference/compose-file/networks/#internal)。同机不能承诺零性能影响。余量不足则继续本地交互/离线准备，不拿生产Auth或47个真实账号代测；原生合同保持未验证。


## 同机资源回传与候选v2

来源：用户同机终端22:57:38，4核，load1/5/15为0.08/0.22/0.25；MemTotal约3.6GiB、MemAvailable约1.7GiB；swap总1.9GiB/已用790MiB；根、临时及Docker数据盘同/dev/vda2，剩余约40GiB。Studio/Meta瞬时CPU约11.5%/18.3%，该采样不能代表高峰，也不能仅凭已用swap判定正在换页。

据此只在本地准备cohost-v2：显式精确--cohost VM-4-5-ubuntu，默认仍拒绝生产；check只读，run才创建本轮临时资源。四服务上限256/192/64/128MiB、各0.25CPU、禁额外swap；启动MemAvailable≥1536MiB、Docker盘≥6GiB、临时盘≥4GiB、2核以上且load1≤核数一半；运行资源不足/超时中止并清理本轮，详见scripts/auth-email/docs/README。

独立审查3个Important已补回归修复：Linux独立客户端进程组及5秒回收、非阻塞同机互斥及旧项目检测、复用已有镜像ID不重拉既有tag。清理只按本轮项目且校验容器/卷/网络无遗留，手工cleanup验证临时目录/配置SHA/完整生成结构。已有非测试容器标识/状态前后比较不等于业务无抖动。

本地Python16/16（含合成Docker/进程边界），真实Linux flock/Compose信号、cgroup限制/实际OOM、SMTP隔离渲染和原生HTTP尚未执行。没有登录服务器、拉镜像或创建容器；实际运行要由操作方在低负载时明确执行新包命令。旧ZIP不替换，不通过删护栏绕过。

## 本轮运行与清理确认

用户随后确认继续测试，要求提供操作步骤并在完成后清理服务器无效内容。范围为本期受限同机隔离栈和本期临时产物，check通过后由操作方执行run；不新增生产Auth/SMTP配置变更、真实用户/密钥访问、真实投递、生产部署/归档或全局清理授权。代理未具备安全服务器连接，未代执行。

测试栈自动down并按项目标签核对容器/卷/网络为空；其他清理以实际state_directory、解压/上传路径及运行前后镜像ID清单为依据。先回读结果，保留诊断/手工cleanup所需源码和状态；确认后才定点删除本期临时文件及新增、无任何容器引用的测试镜像。保留原有/共享Auth等镜像，禁止通配删除/prune/强制删除。实际测试与清理尚未完成，不把操作授权记为执行成功。

## 首次真实隔离HTTP运行：截图中的阶段性结果

来源为用户运行中截图（未见最终退出/清理结果）。cohost预检通过且created_containers=false；随后run已启动独立DB/Auth/capture和HTTP合同。base报告passed=8/failed=1，失败标签ordinary_wrong_current_password_rejected；aged因baseline_failed标blocked，matrix仍running。不可记整轮通过、原生改密绕过或已清理。

已实测的8项仅限：capture环境标识、固定Auth健康版本、Auth就绪、注册pending无session、未确认密码登录拒绝、signup验码签发session、password grant AMR、普通缺原密码拒绝。注册邮件原生Token已由捕获服务取得并完成验证；不推定四模板/通知/恢复均已验证。截图未包含错误原密码请求的实际status/error_code，保留待回传。

确认一处合同脚本错误：[固定v2.189.0 errorcode.go](https://github.com/supabase/auth/blob/v2.189.0/internal/api/apierrors/errorcode.go)中ErrorCodeCurrentPasswordMismatch的wire值是current_password_invalid，脚本误用current_password_mismatch；[user.go](https://github.com/supabase/auth/blob/v2.189.0/internal/api/user.go)返回BadRequest。以合成HTTP边界运行真实base编排，旧断言复现同名失败，修正400/current_password_invalid后进入后续正确更新步骤，RED→GREEN；没有放宽为任意非200/429/5xx。

本地修正版补充HTTP状态/路径/已知错误码白名单观察，剥离query（含token hash），不输出body、token、验证码、密码或未知错误码原文。仅本地准备，尚未替换服务器运行中的文件或重跑；需等本轮matrix结束并核对cleanup/既有容器状态/TEST_EXIT，保留所有诊断依据后再处理修正版及定点清理。

## 首轮完整输出回传：部分通过、已清理

用户随后提供本轮完整终端文本，覆盖运行中截图状态：base passed8/failed1；aged blocked；matrix passed267/failed0，48格均完成（33接受、15拒绝）。接受格AMR均otp，且无current_password更新返回200，与此前放宽的原生用途/恢复类边界一致；GET hash使用303返回，不能只以HTTP303判断验码成功。

输出cleanup=completed，项目req227auth_920d260bf211；existing_container_identity_state_unchanged=true、changed_names为空；最终not_passed / Native contract failures recorded，TEST_EXIT=1。确认该轮项目容器/卷/网络清理检查通过，不把既有容器标识/状态相同等同网站业务或性能全验收。

本轮state_directory为/tmp/req227-auth-a8zw5gn_，解压目录/tmp/req227-cohost.g5dWF1；本轮Auth ID与生产已核查镜像相同，DB为sha256:d741b376874687de90374fd34f55c6b2760e8f7bd7e4ae5cd47f50757fc08cf8，Node为sha256:fb419a5d2f1d0d7ebb463275ecb1b4e71b70ecc6b8afa26e48cbe8918cfd944b。这些是清理核对依据，不自动认定镜像此前不存在或可删除。

继续以v3两文件补丁修正base及安全诊断，保持同机runner/资源/生产配置不变；aged及base其余行为仍须补测，整项未完成。保留首次images-before.txt，补测仅更新images-after.txt；当前不删除已下载镜像、源码/私有状态或上传包，待补测诊断后按路径、镜像新增/引用关系定点清理，禁止全局prune。

## v3真实HTTP补测通过（2026-12-06回传）

用户回传完整补测文本，未附UTC完成时间。主机VM-4-5-ubuntu，原解压目录/tmp/req227-cohost.g5dWF1只替换contracts.cjs/harness.test.cjs；Auth/DB/Node image ID与上一轮相同。新state_directory=/tmp/req227-auth-2g0fc3vw，项目req227auth_fd7ec1f6e8bd。

| 阶段 | 通过/失败 | 实际覆盖 |
|---|---|---|
| base | 24/0 | 注册pending无session、未确认登录拒绝、验码及password AMR；最终入口缺原密码400/current_password_required、错密码400/current_password_invalid，近期正确密码无nonce更新200；原生成功通知捕获；global当前/其他refresh拒绝，含先证实另一refresh有效的独立样本 |
| aged | 32/0 | 新库合成session老化25h后缺nonce400/reauthentication_needed；原生reauth发码、立即重发429/over_email_send_rate_limit；密码+nonce更新200；recovery无需原密码、退出前重复改密；通知451失败已实际尝试但密码更新200且新密码可登录；global退出及独立60秒测试JWT到期403/bad_jwt |
| matrix | 267/0 | 48格来源/type/POST码/POST hash/GET hash，与首轮一致；33接受/15拒绝，接受格otp AMR、无原密码更新200 |
| 合计 | 323/0 | 是断言数量，不是323个独立业务场景或全部需求完成 |

cleanup=completed，existing_container_identity_state_unchanged=true且changed_names为空，TEST_EXIT=0。确认本次独立栈正常结束并按项目标签清理容器/卷/网络；不等同剩余目录/上传ZIP/镜像已删除。正常完成清理已有实证，SIGTERM/HUP/kill -9、内存压迫及并发锁的极端行为未做服务器故障注入。

本次Auth /user在global后均403/session_not_found；这不证明Node缓存/PostgREST/RPC立即失效，也不能把测试60秒JWT当生产3600秒残留上界。旧session测试是25h对近期的对照，未精测24h边界；6位Token与四模板标记已在本地SMTP捕获/原生渲染中使用，但未等待600秒过期或完整重发边界，不代表Resend SMTP/TLS/真实到达或头部品牌逐项校验。生产账号归属/入口、防刷/IP及主站SDK/UI/初始化/权限仍是门禁。

本轮只确认独立Auth核心HTTP合同和候选模板渲染能力，不改生产Auth/SMTP、47个历史账号、主站业务或REQ-226；不归档、不部署、不自动进入下一阶段。

剩余清理候选固定为两个已完成state目录、cohost.g5dWF1、audit.OfMlwE、3份上传ZIP；仅考虑本次新增且无任何容器引用、保持单一原tag的上述DB/Node image ID，不删生产Auth或原有共享镜像。临时清理辅助脚本做机器/daemon/互斥/无残留/标记与SHA/首次快照校验，8个本机合成安全测试通过；服务器清理仍待用户执行并回传。保留0字节同机锁，禁止全局prune/通配/强制删除。镜像非强制删除规则参考[Docker文档](https://docs.docker.com/reference/cli/docker/image/rm/)。

清理工具最终修订：独立只读审查发现3个Important并已RED→GREEN修复——image rm加--no-prune，避免连带删无标签父镜像；inspect/rmi错误上抛、非零退出并保留重试材料；写入本期scope指纹/原始镜像清单/目录device+inode的0600检查点，先清其他目标、快照目录最后清，部分删除后可重试且拒绝删除同名重建目录。临时检查点/tmp/req227-cleanup-state.json仅公开镜像ID/目录身份，不含密码或验证码，全部成功时最后删除。

最终11个本机合成安全测试通过，包含删除边界、原有/引用/多tag镜像保留、禁止父镜像prune、检查/删除失败停止、部分文件删除后的恢复与镜像故障后重试；不等于服务器清理已完成。交付脚本SHA256=65d6c9c172982ff94fbe68e65c88dbb5c08f9c213fe9c20683ab52f69e263dbe，目标上传路径/tmp/cleanup-req227.py。按--apply执行才删除；成功后自删该准确路径的辅助脚本，保留0B安全锁。Minor暂缓：预览只列文件，镜像仅执行时实时判定，不影响引用/首次清单保护。审查未现场确认的当前文件内容/镜像引用与实际结果仍交由脚本现场校验及用户回传，不推定成功。

## 最终定点清理回传（2026-12-06）

用户在VM-4-5-ubuntu执行cd /tmp后运行cleanup-req227.py --apply，回传status=completed、retained_unrecognized_archives为空。确认本期剩余清理完成，覆盖此前“清理待回传”状态；不是全服务器垃圾清理。

实际removed_paths共8项：/tmp/req227-auth-a8zw5gn_、/tmp/req227-auth-2g0fc3vw、/tmp/req227-audit.OfMlwE、/tmp/req227-preparation.zip、/tmp/req227-cohost-v2.zip、/tmp/req227-contracts-fix-v3.zip、/tmp/req227-cohost.g5dWF1及/tmp/cleanup-req227.py。检查点按成功路径最后删除，未留待重试状态。

postgres:17.6-alpine（image ID d741b376874687de90374fd34f55c6b2760e8f7bd7e4ae5cd47f50757fc08cf8）及node:22.16.0-alpine（fb419a5d2f1d0d7ebb463275ecb1b4e71b70ecc6b8afa26e48cbe8918cfd944b）均status=removed。生产Auth sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7保留；/tmp/req227-auth-cohost.lock作为0B互斥锁保留，不存账号/邮件/密码。

结论：v3核心原生HTTP323/0、两轮测试栈自动清理及本期剩余目录/包/候选镜像定点清理均已有用户回传。主站认证尚未接入，真实Resend SMTP/TLS/投递、历史邮箱归属/公开入口、生产防刷/业务access残留和交互人审仍未完成；停止本期工作，不自动apply、提交、部署或archive。
# 2026-12-06 网站 apply 增量证据

最终增补两条安全负例后完整项目为218/218、新增21项（配置3/service9/CloudSync7/模板2）。中途两次216/217失败保留：既有item-icons随机端口bad port、条件请求200≠304；合成抓取观察到条件头丢失后又恢复，根因未完全定位，不改业务/用例断言。最终原命令218/218、0跳过，记录为候选待审核，非本期认证功能修复完成项。

准备阶段由用户明确验收，本轮已授权实际网站开发，主站不再处于“未接入”状态；生产仍未修改。当前主站真实Chrome34项（注册近期10、旧会话/恢复/多标签15、编辑/刷新/429/模板路由9）均通过，pageerror0；Auth HTTP为本机合成替身，不等于原生RLS/SMTP。非loopback请求被阻断，外部响应0；主动负例和徽章离线503/AdGuard阻断仍会有控制台网络错误，不声称console零错误。

完整 `node --test` 218/218，0失败/跳过；本轮新增21项，配置3/service9/CloudSync7/模板2。显式设置WOW_BUTLER_SKIP_DOTENV=1，使用合成配置，未读取真实.env。新增原生增量profile/调度护栏Python2/2，仅离线替身；未运行Docker或新增原生合同。准备323/0复用、不重跑，详见本文历史记录。

独立审查反馈4个P2已修复并回归：A恢复完成后B继续改密、锁内检查实际主SDK会话、防更新中取消丢结果、初始化失败可重试。复核CloudSync7/7，无剩余已证实P1/P2。另有登录退出意图回归与WebLock串行；无WebLocks浏览器/真实跨通道验证仍未闭合。

四HTML与manifest指纹未变，新增固定版本路由/配置候选；公开配置仅白名单字段。未真实投递、生产变更、提交推送、部署或归档；用户原有Change ZIP保留、不覆盖。严格校验命令 `openspec validate integrate-auth-email --strict --no-interactive` 返回 `Change 'integrate-auth-email' is valid`。

详细文件、演示、风险、逐Requirement/Scenario状态见[网站实施报告](../../../../../docs/REQ-227-网站认证实现与验收.md)。历史证据是分时记录，不把旧“未执行”当成本轮最终状态。

2026-12-06本轮真实邮件准备验证：新增Python12/12、Node3/3；默认入口prepared_only/0容器/0封；新Python语法/Node语法、链接与预算、git diff --check及两个Change严格校验通过。独立审查两项P2先失败后修复（既有容器改变须失败退出、up紧前重查资源/覆盖启动监控）。旧原生/网站/集成不重跑，真实SMTP/投递/人工收件仍未执行；任务勾选不变。

本轮冻结交付包：req226-227-resend-live-v1.zip，30文件、57809字节，源码/文档集合111611字节，SHA256=e90f20164d42e3726b83b7f8642cd314bbc4eff2eb3afa5df8ee448271559de0。保存在本机私有临时交付目录，不进Git；含逐文件source-manifest及无Key的启动说明，无真实.env/凭据/依赖缓存/生产用户。实际提取到新自有临时目录后，源码指纹、默认0副作用入口及四模板加载均通过；Docker操作0、真实邮件0。发信/投递/人工收件仍未验，等待明确授权。

补测冻结制品：req226-227-resend-remaining-v2.zip，31文件、70084字节，源码/文档141849字节，SHA256=0bba00cb4b990250a602e228033e283b44794a2572aa2e131ae73acb36ea44c0，私有临时交付，不覆盖v1或放Git。已解压到新自有临时目录验证源码指纹、默认0副作用、完整7封模式拒绝和四模板加载；Docker/新增真实发送均0。实际三封补测和第3封补录待操作方执行回传，不能以本机验证勾选真实验收。

单封入口交付：req226-public-check.py，10721字节，SHA256=d08be2da141bd519f375f2c55a4da0cfa8354fc72b145fb3ad4f65787ac0c104，源文件scripts/auth-email-live/public_only.py。仅复制到私有临时交付区，不覆盖首轮包或三封包。新增6/6合成测试、原首轮源码pin验证、Python语法/链接/目录预算/git diff --check与两个Change严格校验通过，独立只读审查无P1/P2。默认0操作已执行；实际单封尚未发送，供应商受理/投递/人工收件不得提前勾选。

本轮最后清理交付：cleanup-req226-227-live.py，15223字节，SHA256=c7d2cfd78d77f559bf1b545faf04970548ec5c1d6779ad66e9a106e8a060a312。复制至私有临时交付，不进制品仓库或修改业务。操作方已回传SHA256核对OK、checked_only及--apply completed；本轮5个登记路径与脚本自身已删除，原有Node/Postgres镜像保留，生产Auth/锁和既有容器状态保留。完整结果见单封操作说明的清理回传记录。
