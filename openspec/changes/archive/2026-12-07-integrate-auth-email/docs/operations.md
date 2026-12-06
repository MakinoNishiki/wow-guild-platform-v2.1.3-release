# 原生Auth邮件配置与运行设计

2026-12-07最终裁定：运营批准G1必要受限原生审计完整邮箱/不可配置消除原生行为的有限例外，密码/验证码/令牌/Key及网站脱敏保护不放宽；G1实际审计ACL、日志传播与保留策略未知，已列明维护核查。O1–O5按风险/责任/触发/后续验收条件正式移交，不标测试通过。7.3/7.5完成验收处置，当前27/27，允许正式归档及同步三项主specs。风险接受不等于风险消除，BUG-148/历史47/原生会话边界/Turnstile既有决定不变。最终依据见docs/REQ-227-最终集成与上线技术验收.md首节；下文未批准/25或21任务状态均为历史。

2026-12-07机制补证：固定Auth模板获取失败有旧缓存则保留旧版，冷缓存会回退默认模板/主题；不能以网站503断言停止发信。模板异常判验收失败、授权后在权威入口暂停并恢复已验证固定URL/主题/指纹，不能关闭确认或原密码验证。临时Git/Node算法演练9项通过，容器/健康为替身，不代表生产整栈回退已演练。原生审计含完整邮箱是G1未批准隐私门禁，关闭SMTP协议日志不足以满足脱敏。详见最终验收报告；本轮不执行任何生产操作。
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

第五轮真实隔离SDK安全链42/0、ready2/0、schema3/0、EXIT0；全局退出读写矩阵、跨账号RLS/RPC与recovery真实权限已验证。复用前轮原生TTL/24h/重发/消费、direct49/0、limits4/0和已接受323/218/34，不累加重复前置。Node缓存及access JWT有限残留按实测记录，生产等价性、47归属、真实SMTP/IP/额度门禁继续保留。测试栈已清理、既有容器不变，最后16个登记路径及两张新增测试镜像已回传completed，生产Auth及0B锁保留。详见[最终报告](../../../../../docs/REQ-227-最终集成与上线技术验收.md)。下文旧轮次是历史采样。

最终集成补充门禁：目标Auth须只读确认GOTRUE_JWT_DEFAULT_GROUP_NAME与GOTRUE_JWT_AUD为项目预期authenticated，并验证新合成用户JWT的普通数据库role能进入PostgREST。固定版本的默认组为空不是自动authenticated；网站用户的app_metadata.role（超管授权）与此数据库普通角色不同。生产有效值尚未回传，不从隔离修正推定，不批量修改历史用户role/确认状态，不改JWT密钥或数据库授权来替代核查。

## 最终集成操作补充

本轮新七服务profile和精确清理使用[scripts/auth-email-integration](../../../../../scripts/auth-email-integration/docs/README.md)，不重跑旧323矩阵。实际运行容器image ID查digest，check只adapt候选Caddy不reload；848MiB/1.45CPU，资源预检回传不是run授权。历史47按[逐个双证明处置](../../../../../scripts/auth-email-integration/docs/history-operations.md)，真实SMTP6封预算/独立配置、模板先发布、Auth与网站协调启用、回滚见[发布操作单](../../../../../scripts/auth-email-integration/docs/release-and-smtp.md)。本轮不操作生产、发信或真实账号；捕获internal栈不能直接改成真实SMTP。

## 2026-12-06 网站实施交付

本轮已获网站apply授权并完成接入，生产未执行。无密钥的完整示例为 [网站开关](../../../../../lib/auth-email/docs/website.env.example)、[SMTP插值](../../../../../lib/auth-email/docs/auth-smtp.env.example)、[已有Auth Compose映射候选](../../../../../lib/auth-email/docs/auth-compose.override.example.yml)。网站 `/api/auth-email-config` 默认关闭；四项生产签核只是人工门禁，不自动证明历史归属/入口/会话/SMTP已安全。旧公共REST模块配置不改。

固定模板源码/manifest未变，现有Node提供 `/auth-email/req227-v1/` 四文件窄路由；校验SHA，immutable缓存，漂移503。当前只在本机测试，不是已发布地址。实际模板主机/负责人/TLS可达、Auth抓取缓存/失败回退仍待验。发布后不覆盖既有版本；后续改文案须增加新版本并保留旧路由/四文件，不能仅更新manifest导致旧URL内容漂移。

历史47账号安全处置、直接Auth入口清单、部署/回退顺序及真实6封预算见[网站实施报告](../../../../../docs/REQ-227-网站认证实现与验收.md)。不批量改历史账号。SMTP/恢复开放前必须处理recover/otp/magiclink/GET和POST verify及email/identity旁路；原生不能以网页名单逐账号关闭恢复，不能仅按type标签宣称用途隔离，暂不整体启用。

新增原生边界用 fixtures/incremental.py，只补未执行的TTL/轮换/24h邻近/verify请求限制；现无Docker/安全远端连接，未执行。该profile固定JWT300秒/verify补充1每5分钟，仍由既有stack隔离护栏保护；cleanup必须用同一增量入口。精确秒边界、原始IP信任/多副本/REST-RLS-RPC、实际SMTP仍保留验收门禁。

Turnstile本轮暂缓，不新增secret/widget或网络依赖。原生verify/reauth/user覆盖不完整、账号错误锁定不承诺；实际副本/IP/套餐预算必须补证，必要已有边缘限制需独立批准，不建Redis计数服务。

以下2026-12-05内容为原有配置与能力分析，状态以本节及最新evidence为准。

2026-12-05：方案A及准备阶段已授权，当前四份候选源码见[模板目录](../../../../../auth-email/docs/README.md)，隔离工具不接生产/真实SMTP。本文件配置映射仍未在生产执行；有效值未知，按[只读核查](read-only-checks.md)补证。

## Configuration ownership

| 层 | 目标/配置 | 边界 |
|---|---|---|
| 网站Node | 既有RESEND_API_KEY、EMAIL_FROM_ADDRESS/NAME、EMAIL_TIMEOUT_MS | 仅lib/email REST；不自动配置Auth，不改默认DDCTL |
| Supabase部署插值 | SMTP_HOST=smtp.resend.com、SMTP_PORT=587、SMTP_USER=resend、SMTP_PASS受控注入、SMTP_ADMIN_EMAIL=noreply@ddctl.com、SMTP_SENDER_NAME=魔兽管家 | 只有Compose显式映射才进入Auth，不复制秘密到网站或文档 |
| Auth容器SMTP | GOTRUE_SMTP_HOST/PORT/USER/PASS/ADMIN_EMAIL/SENDER_NAME；GOTRUE_SMTP_LOGGING_ENABLED=false | 587为STARTTLS候选，证书/协商失败须安全失败，不明文降级，实际库隔离实测 |
| 注册确认 | GOTRUE_EXTERNAL_EMAIL_ENABLED=true；GOTRUE_MAILER_AUTOCONFIRM=false；GOTRUE_MAILER_ALLOW_UNVERIFIED_EMAIL_SIGN_INS=false（目标版本有该字段时确认） | 两个允许绕过确认的设置分别核查，不因网页有验证码就视为安全 |
| OTP | GOTRUE_MAILER_OTP_LENGTH=6；GOTRUE_MAILER_OTP_EXP=600；GOTRUE_SMTP_MAX_FREQUENCY=60s | 长度/秒数/Go duration不同，旧README的默认数字不能代替固定版本结构和实测 |
| 原密码/reauth | GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD=true；GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION=true | 原生近期session免nonce，recovery免原密码，接受该语义 |
| 成功通知 | GOTRUE_MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED=true | 对应PASSWORD_CHANGED_NOTIFICATION主题/模板；开启不保证送达，通知失败不回滚密码 |
| 邮箱变更 | GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED=true | 核查原始email更新、旧/新邮箱证明及autoconfirm组合，不新建换绑UI |
| 请求/邮件限流 | GOTRUE_RATE_LIMIT_EMAIL_SENT、GOTRUE_RATE_LIMIT_OTP、GOTRUE_RATE_LIMIT_VERIFY、GOTRUE_RATE_LIMIT_HEADER | 按下表核实单位、作用域和可信来源；不是每账号错误锁定配置 |
| 可选原生CAPTCHA | GOTRUE_SECURITY_CAPTCHA_ENABLED、GOTRUE_SECURITY_CAPTCHA_PROVIDER=turnstile、GOTRUE_SECURITY_CAPTCHA_SECRET、GOTRUE_SECURITY_CAPTCHA_TIMEOUT | 只评估，不本次启用；secret由操作方受控注入，禁止读取/打印 |
| 站点/回调 | GOTRUE_SITE_URL、API_EXTERNAL_URL、GOTRUE_URI_ALLOW_LIST | 实际正式地址及最小回调白名单，禁止任意通配；不沿用历史IP配置当事实 |

历史Compose用ENABLE_EMAIL_AUTOCONFIRM映射至GOTRUE_MAILER_AUTOCONFIRM；不能只往.env加另一名字。模板/主题/通知/安全flag同样须显式映射。修改后需依部署方式重建/重启并核对有效值；restart不一定重新注入环境。本次不生成可直接套生产的Compose补丁，也不输出完整compose config/inspect/env。

## Four templates and versioned hosting

本轮已创建下列项目模板目录，仍为候选；固定版本URL尚未发布：

```text
auth-email/
├── templates/
│   ├── confirmation.html                 注册OTP
│   ├── reauthentication.html             旧session改密OTP
│   ├── recovery.html                     找回OTP
│   └── password-changed-notification.html 改密成功提醒
└── docs/
    └── README.md                         槽位、主题、版本/指纹与恢复步骤
```

当前已创建四份候选HTML与含指纹manifest，尚未生产托管。后续现有只读静态服务提供例如`https://<已确认模板主机>/auth-email/20261205-v1/confirmation.html`的固定版本URL，非已上线地址。基址/路径/TLS/Auth可达性及负责人待核查；不增加微服务，不公开源码配置，不将file://当Auth模板URL。发布不原地覆盖，四文件指纹/主题/TTL作为同一发布清单回退。

| 独立文件 | 模板变量名 | 主题变量名 |
|---|---|---|
| confirmation.html | GOTRUE_MAILER_TEMPLATES_CONFIRMATION | GOTRUE_MAILER_SUBJECTS_CONFIRMATION |
| reauthentication.html | GOTRUE_MAILER_TEMPLATES_REAUTHENTICATION | GOTRUE_MAILER_SUBJECTS_REAUTHENTICATION |
| recovery.html | GOTRUE_MAILER_TEMPLATES_RECOVERY | GOTRUE_MAILER_SUBJECTS_RECOVERY |
| password-changed-notification.html | GOTRUE_MAILER_TEMPLATES_PASSWORD_CHANGED_NOTIFICATION | GOTRUE_MAILER_SUBJECTS_PASSWORD_CHANGED_NOTIFICATION |

Auth取模板/缓存/失败默认回退需隔离实测；缺码/英文回退不是成功。通知模板也要测，不能因没有OTP而漏验。URL不含秘密，不接收任意用户URL/重定向以免SSRF；沿用现有静态部署授权边界，不覆盖20261203-v1资源版本。

四封统一发件`魔兽管家 <noreply@ddctl.com>`，保守表格与内联样式、暗底/金色品牌/系统字体、可读正文，不依赖JS/远端字体/CSS变量。只用已确认Auth变量；前三封`{{ .Token }}`与600秒对应10分钟，不杜撰.ExpiresIn；不回显密码/完整邮箱/用户metadata，不提供自动消费链接，通知无任何凭证。

### Registration confirmation

- 主题：`【魔兽管家】注册邮箱验证码`。
- 正文：`你正在注册魔兽管家。请输入验证码完成邮箱验证：{{ .Token }}。验证码10分钟内有效，请勿向他人透露。完成验证后才能登录使用个人与公会功能。如果不是你本人操作，请忽略本邮件。`
- 页脚：`魔兽管家 · WoW Butler。本邮箱不接收回复。`

### Password reauthentication

- 主题：`【魔兽管家】修改密码验证码`。
- 正文：`你正在进行需要邮箱重新认证的密码修改。请输入验证码继续：{{ .Token }}。验证码10分钟内有效，请勿向他人透露。如果不是你本人操作，请勿提供验证码，并尽快检查账号安全。`
- 页脚同品牌；仅原生要求或用户发起的reauth，不要求近期会话先收此邮件。

### Password recovery

- 主题：`【魔兽管家】找回密码验证码`。
- 正文：`你正在找回魔兽管家账号密码。请输入验证码验证注册邮箱，然后设置新密码：{{ .Token }}。本流程不需要原密码。验证码10分钟内有效，请勿向他人透露。如果不是你本人操作，请忽略本邮件，发起请求本身不会修改密码。`
- 页脚同品牌；最终恢复成功会另触发成功通知。

### Password changed notification

- 主题：`【魔兽管家】密码修改成功安全提醒`。
- 正文：`你的魔兽管家账号密码已修改。如果这是你本人操作，无需回复。如果不是你本人操作，请立即自行打开魔兽管家官方网站，使用找回密码，并通过网站公布的支持渠道联系运营检查账号安全。请勿向任何人提供密码或验证码。`
- 页脚同品牌。不含Token/TokenHash/密码/完整邮箱/虚构修改时间或IP/10分钟文案；不提供未核实支持邮箱或携密恢复链接。

## Native limit guarantees and gaps

以下来自固定v2.189.0源码/官方说明，不是当前生产测试；目标镜像、有效设置、代理header和负载结果仍需填写。

| 维度 | 已知原生机制 | 不可宣称的保证 | 最小处理 |
|---|---|---|---|
| 长度/有效期 | Mailer OtpLength/OtpExp，reauth沿用Mailer期限 | 不能只改文案/前端；原生消费与边界未实测 | 6/600配置，测前导零、过期、重发、跨用途 |
| 同类账号重发 | 发送时检查Confirmation/Recovery/Reauthentication各自sent_at与SMTP.MaxFrequency | 不等于跨用途统一3封/15分钟；并发需测 | 60s，测直接调用与交错用途，不永久锁账号 |
| Auth邮件总量 | sendEmail统一限速，RATE_LIMIT_EMAIL_SENT裸数字按小时解析为interval，events/duration格式可采用burst语义 | 不等于Resend日/月额度或REST模块预算；autoconfirm/副本会影响实际约束 | 按目标解析确认速率/突发，关闭自动确认并实测所有四类 |
| verify请求 | RATE_LIMIT_VERIFY在已核对版本按5分钟速率补充、burst=30，作用/verify | 不是每账号5次错码封禁，也不是严格固定窗口10次/分钟；不覆盖/user nonce | 使用实际参数/返回429测试，记录暴力破解剩余风险 |
| signup/recover/resend/user | RATE_LIMIT_OTP映射多个请求limiter，已核对版本5分钟补充、各自burst=30 | 不等于一个共享账号计数；/reauthenticate无同一请求limiter路由挂载 | 逐端点测，保留同类发码冷却/总量，必要已有边缘速率规则 |
| IP来源 | 已核对middleware优先可信sbff，否则使用RateLimitHeader；缺失header可能不执行限速 | 不能把伪造X-Forwarded-For视为可信，也不能假设直连仍限流 | 核查既有反代覆盖header/源站端口、无header及伪造路径 |
| 副本/重启 | 源码创建进程内limiter对象；持久用户sent_at与请求limiter是不同机制 | 不保证跨实例共享或重启累计，不能把本机通过当集群保护 | 核查实际拓扑；按实例总预算及既有边缘设施测，不增加共享计数服务 |
| 账号错误次数 | 本次未找到可承诺的独立“每挑战错5次锁定”设置 | 不虚构MAX_OTP_ATTEMPTS等键 | 保持TTL/原生请求限速；记录分布式猜码风险并批准接受/暂停，必要Turnstile/现有边缘规则 |

旧3封/15分钟、5次/挑战、10次/分钟是曾建议值，现已撤销为硬门禁；实际IP速率值、邮件预算必须结合套餐/流量填写，不将缺建议值自动判定需要新基础设施。若原生及最小措施仍不足，可暂停生产开放并向运营报告剩余风险，不擅自扩建。

## Turnstile evaluation

优先Auth原生CAPTCHA而非网站自制校验。已核对路由包括signup、recover、resend、otp、magiclink及部分token请求；不是所有token grant，也不涵盖verify、reauthenticate、user。SDK/Vanilla JS前端传captchaToken，Auth验证供应商token；仅显示widget不能阻止直调。启用会同时影响既有登录/重发，必须一起适配，不用新增npm包装库。

评估在真实用户网络中的加载/失败恢复、键盘与辅助操作、隐私告知、站点域名限制、Auth到供应商验证出口。Turnstile token是短时一次凭证，防重放由原生调用供应商校验；过期、复用、缺失、供应商不可用测试用官方测试key，仅隔离环境，日志不存token。本次未创建Cloudflare站点或启用功能。采用或暂缓须写明理由，不能将其当验证码错误次数限制或所有API的防刷保证。

## Shared quota and notification failure

实际Resend套餐/余量待人工脱敏确认，不把历史免费额度写当前配置。若REST和SMTP归同一账号，Key分离不隔离日/月及吞吐配额；Auth内邮件限速也不计REST。预算至少考虑：注册1封；近期普通改密成功通知1封；旧session改密验证码+通知2封；找回验证码+通知2封；重发及可能可达的邮箱变更另计。

记录Auth/REST日常用量、峰值、日/月剩余、安全通知预留、告警阈值与负责人；优先既有供应商统计/运维告警和限制非关键业务调用。不新建共享队列/自动重试平台，不承诺绝对优先级隔离。通知失败可发生在密码成功之后；SMTP受理也不保证到达，安全告警不能输出完整邮箱/原文。

## Enumeration and privacy

通用发码反馈：如果该邮箱可用于本次操作，我们会发送验证码，请检查收件箱及垃圾邮件。语法错误可提示，不前查注册用户。原始存在/不存在响应、SMTP错误/耗尽及时序仍测量；差异只说明风险和最小措施，不宣称绝对不可枚举，不借此新增网关。

Auth审计/内置警告可能含user_email或上游错误。2026-12-07运营批准必要且受控原生审计完整邮箱及现有官方配置无法消除行为的有限例外；核查依据与ACL/传播/保留未知项在最终验收报告G1表，不假称生产已核验。维护者在既有维护窗口核查并由运营确认访问人/保留期，不关闭必要审计或新建平台。项目console/业务日志仍严格脱敏；密码、验证码、令牌、Key泄漏或非批准公开传播仍为实质缺陷，须报告并另授权治理，不适用例外、不擅改源码。正常SDK会话存储保留；新增OTP临时状态/业务缓存/URL/埋点不存凭据。生产证据只安全类别、场景、关联ID、耗时和聚合，供应商个人日志不复制进仓库。
