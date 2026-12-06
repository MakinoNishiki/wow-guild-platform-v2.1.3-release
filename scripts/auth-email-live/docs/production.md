# REQ-227 生产事实与最小整改（2026-12-06）

2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

2026-12-06最终采集核对完成：六函数正文与仓库最终SQL规范化后词法一致（字符串精确），owner/path/ACL已有附件支持；DOTENV_ENABLED+READABLE、无AUTH_EMAIL_*注入，宿主.env+restart可加载。部署脚本快进/检查/重启/OLD_REVISION回退逻辑已人工审阅，但仅代码回退、实际未演练。BUG-148继续延期，不改历史账号。本轮仅文档提交；origin/master仍138e20c，无需重复回归。发现既有Deploy任务31123501294当前queued（旧head beecfd615fdf05b2ca70c44753fc7e9e9d5829fc），按用户条件停止推送；未取消、触发或执行部署。上线现场IP/模板/SMTP生效和受控流程仍待正式授权。

## ACL补充后的最终裁定（覆盖下文旧“待ACL”状态）

操作方提供REQ-227-production-acl.txt，READ ONLY/ROLLBACK输出支持：anon/authenticated/authenticator均非superuser/BYPASSRLS；anon/authenticated仅USAGE、无public CREATE；guild_members/guilds及公会业务表客户端写已撤销，列级无旁路；notifications无INSERT/表级UPDATE，仅authenticated可UPDATE(is_read)。SQL59关键防线已有实际ACL支持，关闭此前条件性公会自授权限/伪造通知阻断，不要求重复查询。

user_profiles虽有客户端表/列CRUD，四项策略均用user_id=auth.uid限定本人；不因此声称anon可写他人或recovery只可改密码。28个零策略私有域与无客户端授权一起按拒绝设计解释；蓝帖/门户视图客户端SELECT均false，analytics序列USAGE不单独授予受RLS保护表的行访问。未发现本期需新执行SQL的证据。

六函数owner/返回类型/search_path/ACL与仓库声明的结构吻合：三个guild助手与通知RPC由postgres拥有、path=public；req195为supabase_admin/trigger/path=public；resource_public_catalog为supabase_admin/jsonb/空path且PUBLIC EXECUTE已撤。普通角色不能CREATE public，收敛search_path注入面；存在EXECUTE不等于可越权。定义hash与前份附件一致，仅证明两次采样未变，仍缺正文同源证明，不能对原SQL文件算md5代替。最小正文查询与逐函数核对标准集中到launch.md第0节。

world_boss_loot无RLS且anon/authenticated可写已被证实，按运营明确决定延期修复，登记BUG-148，独立范围，不把它说成安全或本期已修复，也不扩大邮件整改；其他既有权限问题独立登记候选，不自动修复。

部署脚本root/755、含ff-only和restart，且网站容器无AUTH_EMAIL_*注入值；server.js的ROOT=/app与loadDotEnv启动加载证明宿主机.env的新开关可在restart后生效，前提是文件可读且WOW_BUTLER_SKIP_DOTENV不为1。脚本reset/rollback关键词不能证明完整回退行为，仍须本地私有检查函数体/调用条件，未演练不写已验证。

附件SHA256：738b28229ab41e7dd5ddcc1e28cfb4f8704319a984d3e1b393979132946c420b。原始附件保留操作方私有位置，不复制全量输出进仓库。


仅方案与只读证据，不是已执行生产变更。沿用原生方案A、4/7邮件验收、REQ-226归档和47账号风险接受；不改账号、不补发、不运行SQL迁移、不重建隔离栈。最终操作入口为[launch.md](launch.md)。

## 最终认证权限对照

| 生产对象 | 仓库依据 | 补证结论 |
|---|---|---|
| guild_members/guilds | schema_baseline_v1.sql、59_req212_guild_recruitment.sql及后续撤权 | 本人/公会策略存在，实际表/列写均false；无客户端自授role写旁路，该项关闭 |
| notifications | SQL59 | INSERT=false、表UPDATE=false，仅authenticated的is_read=true；与本人RLS联合限制，关闭伪造内容/归属写门禁 |
| user_profiles | schema_baseline_v1.sql | 有CRUD但策略均user_id=auth.uid；非角色/无public CREATE；恢复JWT仍有本人权限，不承诺恢复会话只改密 |
| is_guild_member/editor/owner | baseline三个函数 | postgres/boolean/path=public及EXECUTE元数据吻合；正文必须确认auth.uid及role条件，hash只保未变 |
| get_unread_notification_count | baseline通知函数 | postgres/integer/path=public元数据吻合；Node已验同一JWT透传；生产正文待确认拒绝异人及本人COUNT |
| req195_person_status_refresh | SQL46 | supabase_admin/trigger/path=public吻合，不是普通RPC；正文待确认仅OLD/NEW关联状态刷新 |
| resource_public_catalog | SQL63 | supabase_admin/jsonb/空path及仅显式anon/auth/service EXECUTE符合结构；正文待确认公开字段边界 |

六函数hash在两个采样相同，本轮不运行数据库生成对照，不把MD5直接比原SQL。没有正文就保留这一最小确认；不要求再导出角色/ACL/用户资料。Recovery会话按auth.uid+authenticated受同一策略/ACL约束，Node继续验用户并校验本人/公会权限，不将网页开关当权限隔离。

## 新事实及证据边界

操作方确认VM-4-5-ubuntu；Supabase=/opt/supabase，Compose=docker-compose.yml，私有.env权限600，service auth/container supabase-auth/v2.189.0，Kong3.9.1/REST14.12。网站wow-guild-cn非Compose管理，目录/opt/wow-guild-platform绑定/app，仅127.0.0.1:5100；DB仅127.0.0.1:5432；Auth/Kong无host port。

api.ddctl.com直指本机，Caddy→kong:8000→auth:9999。Caddyfile=/opt/supabase/volumes/proxy/caddy/Caddyfile；Kong声明=/opt/supabase/volumes/api/kong.yml。8443云防火墙已删除公网放行且外部失败，443正常；UFW未启用，不重开8443。supabase_default的172.19.0.x仅运行采样，不当固定可信地址。

生产已显式AUTOCONFIRM=true、SMTP2500、JWT3600、aud/group authenticated、邮箱登录可用和允许注册。其他安全与限流变量UNSET。网站REST邮件配置已存在，不代表Auth SMTP已配置。完整附件REQ-227-production-rls-rpc.txt是操作者READ ONLY/ROLLBACK的元数据回传，不保存账号行，也不是代理实连生产。

## 固定版本默认与目标差异

下列“默认”仅在没有其他配置来源覆盖时成立，最终仍须重建后白名单回读；不把UNSET一概当关闭。

| 配置 | 固定源码默认/当前 | 本期显式目标 |
|---|---|---|
| MAILER_AUTOCONFIRM | 当前true | false，仅新注册需确认，不清历史确认状态 |
| MAILER_ALLOW_UNVERIFIED_EMAIL_SIGN_INS | false | false |
| SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD | bool零值false | true |
| SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION | bool零值false | true，接受原生24h豁免 |
| MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED | false | true |
| MAILER_SECURE_EMAIL_CHANGE_ENABLED | true | true，不声称原密码规则保护所有邮箱变更 |
| MAILER_OTP_LENGTH / OTP_EXP | 6 / 86400秒 | 6 / 600秒 |
| SMTP_MAX_FREQUENCY | 60秒 | 60s |
| SMTP_PORT | 当前2500 | 465，smtp.resend.com，resend，专用Key，魔兽管家/noreply@ddctl.com |
| SMTP_LOGGING_ENABLED | false | false |
| RATE_LIMIT_HEADER | 空；普通头路径跳过IP limiter | X-Req227-Client-IP，由Caddy覆盖 |
| RATE_LIMIT_EMAIL_SENT | 30 | 10；是原生全局邮件桶的补充限制，不是所有邮件总预算 |
| RATE_LIMIT_OTP / VERIFY | 30 / 30 | 10 / 10，按IP的补充速率，接受burst30等边界 |
| SECURITY_CAPTCHA_ENABLED | false | false，本期有条件暂缓Turnstile |
| SECURITY_MANUAL_LINKING_ENABLED | false | false，不开放身份链接 |
| HOOK_SEND_EMAIL_ENABLED | false | false，保持原生SMTP，不启用Hook |
| JWT_EXP / AUD / DEFAULT_GROUP_NAME | 3600 / authenticated / authenticated | 原值不变 |

证据：[固定配置定义与applyDefaults](https://github.com/supabase/auth/blob/v2.189.0/internal/conf/configuration.go)、[IP limiter空头行为](https://github.com/supabase/auth/blob/v2.189.0/internal/api/middleware.go)、[桶映射/频率/突发](https://github.com/supabase/auth/blob/v2.189.0/internal/api/apilimiter/apilimiter.go)。模板四槽及中文主题沿用manifest与Compose示例，固定版本URL不原地覆盖。

## 不依赖容器IP的可信头

最小方案不设置KONG_TRUSTED_IPS为公网、Docker网段或采样IP，不增加rate-limiting插件/Redis/网络平台。Kong当前real_ip_header X-Real-IP、recursive off且无set_real_ip_from，保留其不信转发头的现状。Auth使用专用普通HTTP头，Caddy在唯一公网边界覆盖客户端输入，因此不依赖Kong推导real IP。Kong重建后无需更新IP白名单。

在现有api.ddctl.com的reverse_proxy kong:8000块中合并，而非覆盖整份Caddyfile：

```caddyfile
header_up X-Req227-Client-IP {remote_host}
header_up X-Real-IP {remote_host}
header_up X-Forwarded-For {remote_host}
```

不配置trusted_proxies；当前直接公网入口的{remote_host}是TCP对端，不能使用客户端XFF/CF-Connecting-IP。若以后接Cloudflare/负载均衡须另审，不原样沿用本方案。显式覆盖XFF还约束Auth日志/CAPTCHA取址。Kong需确认无插件删除/改写专用头；Auth=GOTRUE_RATE_LIMIT_HEADER=X-Req227-Client-IP。缺头会跳过相关限制，不能只验证配置存在。

覆盖边界：所有公网域名、别名和443路由必须汇聚同一覆盖块；8443继续公网关闭；不开放Auth/Kong宿主端口。Docker内部可直达Auth的受控服务和宿主root属于可信边界，若这些容器被攻陷可伪造专用头，本方案不防此威胁；不以“无host port”声称网络内不可绕行。部署前审Kong全部routes及Caddy全部站点，未知别名/转发路径未审则阻断。

受控上线时优先在Caddy对整个api.ddctl.com站点作来源IP白名单（运营固定公网出口/32或/128）限制，非白名单返回503，OPTIONS也不放行：

```caddyfile
# 放在同一api站点的route内、现有reverse_proxy之前；替换示例出口。
@auth_denied {
    not remote_ip <运营出口IP/CIDR>
}
respond @auth_denied 503
```

该阶段会影响其他用户全部API（登录/refresh/REST），明确安排维护窗口，不假称无影响；整个API站点来源限制避免仅枚举Auth路径的编码/尾斜杠漏网。其他可达业务入口和Node代理仍须核对，不能声称JWT已经撤销。操作方出口变化须先更新批准规则，绝不临时信任所有来源。Node登录验证可能从网站容器内经公网访问Auth，须在本机核实实际出口及是否会被维护规则阻断；维护期禁止非测试业务写入，可接受停止业务，不为通行把Docker网段加白。原始Auth API同样受此限制，网站开关仅控制UI。

授权后只用不触发邮件的health/无效空请求和独立两个公网出口验证允许/拒绝及伪造XFF/专用头不改变边界；不要为验证429而向真实邮箱发码。未现场验证此Caddy规则与真实现有route顺序，配置适配失败或来源证据未知则不切换。

## 限流/预算的实际保证

固定mail.go的统一sendEmail在AUTOCONFIRM=false时覆盖包括reauth和成功通知在内的模板发送操作；当前生产AUTOCONFIRM=true会跳过该非零邮件桶。目标10/h在关闭自动确认后生效，但secure email change等一次操作可有两封，不是Resend实际封数硬上限，也不覆盖REST。IP OTP/verify目标10是每300秒补充速率、可突发30、端点分桶，缓存TTL1h；不是严格每IP每5分钟总共10次，也不是验证码错误尝试锁号。GET reauthenticate没有挂相同IP middleware。重启/副本可使进程内预算重新获得，单副本约束须维护，不通过横向扩容规避。

Resend人工采样：免费100/日用4余96，3000/月用5余2995，团队API10 req/s，域名1/3；仅本次采样，不保证上线当日仍相同。SMTP/REST共用额度，不同Key不隔离。10/h不等于每日80、月2400或独立安全通知保留额度。

管理员每日上线前/上线观察期至少每小时在Dashboard检查日/月已用、剩余、Delivered/失败/429；达到80/2400触发人工预警，提前检查增长趋势，记录时间/数字/责任人，不取完整正文。无已证实可用的自动预警规则时使用日历/值班提醒，不能声称已自动告警。初期没有公共业务触发器；不要启动公共smoke或新增非关键调用，保留REST模块但不开非必要业务邮件。

异常增长、接近100/3000或达到预警且无值守时：先在Caddy对所有来源暂停整个API站点（移除允许例外，保持503），网站MODE=off；这会中断正常登录与refresh，须告知。已在途请求可能仍投递，暂停不是原子撤回；检查其他内网调用来源。只有邮件凭据泄露/持续滥用时另行授权在Resend撤销对应发送Key，不扩大Key查询权限，认证与公共Key分离但仍共享额度。不得把关闭网站开关作为止损完成，不为通知再改一次密码。

Turnstile有条件暂缓：可信头、全部入口、单副本原生限制、Dashboard值守和停止手段必须先落地/验证并获风险签核；否则仍阻断全量启用。暂缓不叫安全测试通过，也不新增widget开发。

## 数据库差异：已知与未知

附件61表/60 RLS/91策略/57函数；28张无策略表包含门户/蓝帖/资源/家宅等服务端受控域，无策略对普通非owner且非BYPASSRLS默认拒绝，不等于缺陷。必须核对真实角色/列ACL、owner、函数与视图是否绕过，不仅看RLS标志。

- world_boss_loot无RLS，仓库相应建表脚本也无启用项；实际anon/auth表/列权限未提供，暂不能断言暴露或无风险。若可写应先定点审批收敛，不自动加RLS导致合法公开字典失效。
- 六anon SECURITY DEFINER为get_unread_notification_count、is_guild_editor/member/owner、req195_person_status_refresh、resource_public_catalog。trigger函数不是普通RPC；会员助手在仓库绑定auth.uid，通知函数按auth.uid约束，公共资源目录有公开边界；生产哈希不能仅凭名字证明相同，须补函数体/owner/search_path与grant核对。
- guild_members INSERT策略的生产hash与本人插入类一致；仓库基础策略只约束user_id=auth.uid，sql/59撤销直连INSERT是关键防线。如果生产仍允许普通角色写role则存在自加入/自授权限风险，不能靠Node代理遮蔽。必须先查实际ACL及策略内容。
- sql/59同时撤销notifications客户端INSERT/UPDATE并仅开放UPDATE(is_read)；生产旧insert策略存在本身不代表可写，需ACL配合。user_profiles/notifications本人策略、公会读写策略和is_guild_*助手必须对照当前最后一次CREATE OR REPLACE/策略重建及ACL。recovery JWT有authenticated权限，所有本人及公会权限同样适用，不宣称恢复会话只能改密码。
- 生产函数哈希是pg_get_functiondef的服务端格式MD5，不能直接对SQL文件md5比对；策略表达式也有服务端格式差异。本机无PG且不再建隔离栈，不伪造哈希一致。以下只读补证后可逐定义审查；无需导出业务行。

必要补充查询：以原来的env -i/本地socket/psql -X -w -v ON_ERROR_STOP=1方式执行下列事务。只返回元数据；函数体由管理员本地查看并脱敏确认（禁止包含密钥/动态凭据），不要粘贴任何secret配置。

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='10s';
SELECT r.rolname,r.rolsuper,r.rolbypassrls FROM pg_roles r
WHERE r.rolname IN ('anon','authenticated','authenticator');
SELECT role,has_schema_privilege(role,'public','USAGE') AS usage,
 has_schema_privilege(role,'public','CREATE') AS create_objects
FROM (VALUES ('anon'),('authenticated')) r(role);
SELECT c.relname, pg_get_userbyid(c.relowner) AS owner, r.role,
 has_table_privilege(r.role,c.oid,'SELECT') AS sel,
 has_table_privilege(r.role,c.oid,'INSERT') AS ins,
 has_table_privilege(r.role,c.oid,'UPDATE') AS upd,
 has_table_privilege(r.role,c.oid,'DELETE') AS del,
 has_any_column_privilege(r.role,c.oid,'INSERT') AS any_col_ins,
 has_any_column_privilege(r.role,c.oid,'UPDATE') AS any_col_upd
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) r(role)
WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname,r.role;
SELECT table_name,column_name,grantee,privilege_type FROM information_schema.column_privileges
WHERE table_schema='public' AND table_name IN
 ('world_boss_loot','guild_members','notifications','user_profiles')
AND grantee IN ('PUBLIC','anon','authenticated') ORDER BY table_name,column_name,grantee;
SELECT c.table_name,c.column_name,r.role,
 has_column_privilege(r.role,format('public.%I',c.table_name),c.column_name,'INSERT') AS ins,
 has_column_privilege(r.role,format('public.%I',c.table_name),c.column_name,'UPDATE') AS upd
FROM information_schema.columns c CROSS JOIN (VALUES ('anon'),('authenticated')) r(role)
WHERE c.table_schema='public' AND c.table_name IN
 ('world_boss_loot','guild_members','notifications','user_profiles')
ORDER BY c.table_name,c.column_name,r.role;
SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies
WHERE schemaname='public' AND tablename IN
 ('guild_members','guilds','user_profiles','notifications') ORDER BY tablename,policyname;
SELECT p.oid::regprocedure AS signature,pg_get_userbyid(p.proowner) AS owner,
 p.prorettype::regtype AS returns, p.prosecdef,
 ARRAY(SELECT v FROM unnest(p.proconfig) v WHERE v LIKE 'search_path=%') AS search_path, p.proacl,
 md5(pg_get_functiondef(p.oid)) AS definition_hash
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN
 ('is_guild_member','is_guild_owner','is_guild_editor',
 'get_unread_notification_count','resource_public_catalog','req195_person_status_refresh');
ROLLBACK;
```

若any_col_ins/upd与表级结果不同，再仅查相应表的column_privileges，不全量导出资料。查询仅筛选search_path，不输出其他proconfig自定义值。需生产函数体时只选择上述6个定义，在私有本地与仓库逐项比对；当前附件的hash可作为后续内容未变化指纹，不能独立闭合定义差异。

### 合并后SQL64–68对照结论

64门户私有表/函数、65蓝帖表及交互函数、66管理视图保留服务端授权，67补PTR信息；没有理由因邮件上线自动执行它们。附件已有对应域表/函数，但未含视图/序列ACL，不能证明整套迁移版本一致。68替换已存在同签名analytics_overview_channels(timestamptz,timestamptz,text,text,uuid,text)，附件hash=05bbd78edd537b8de15de508a2db0ddf；函数名存在不等于新版正文已部署。68仍仅授权service_role，不扩大recovery权限。上线前由现有门户负责人确认68正文版本及65–67现网状态，邮件Change无独立SQL迁移，不自动执行任一脚本。

必要时在同一只读事务补以下视图/序列元数据（无业务行）：

```sql
SELECT c.relname,c.relkind,pg_get_userbyid(c.relowner) AS owner,r.role,
 CASE WHEN c.relkind='S' THEN has_sequence_privilege(r.role,c.oid,'USAGE')
 ELSE has_table_privilege(r.role,c.oid,'SELECT') END AS can_use_or_read
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) r(role)
WHERE n.nspname='public' AND c.relkind IN ('v','m','S') ORDER BY c.relname,r.role;
```

## 复用已记录的实际网站发布入口

仓库docs/DEPLOYMENT.md及RELEASE-REQ185-20261106.md已记录实际受限SSH入口为/usr/local/sbin/deploy-wow-cn：快进更新、Docker重启、本机健康检查；2026-12-03只读摘要确认脚本存在并使用--ff-only、未命中git clean。Actions deploy.yml在master push/workflow_dispatch触发SSH，不在仓库内保存服务器脚本。复用这些证据，不再要求重新寻找脚本，也不读取authorized_keys或密钥。

仍需管理员本地核对当前脚本如何重载网站环境：若只是docker restart，旧容器注入的env不会改变；但仅由/app/.env经server loadDotEnv读取的新开关会在进程启动读取。确认四APPROVED/MODE没有被旧容器环境覆盖，再在网站.env中配置并通过既有入口重启。若需要改变容器注入值，必须由现行脚本按原env-file/mount/network/127.0.0.1:5100完整重建，不猜docker run参数。当前完整脚本及回滚分支未现场审计，不把历史摘要当本轮环境重载实测。

现在只需管理员本地确认存在与行为，不执行部署：

```bash
stat -c '%a %U %n' /usr/local/sbin/deploy-wow-cn
docker inspect --format '{{range .Mounts}}{{if eq .Source "/opt/supabase/volumes/proxy/caddy/Caddyfile"}}{{.Destination}}{{end}}{{end}}' supabase-caddy
# 在服务器私有终端审阅该脚本，只回传是否restart/重建、env来源和回滚机制；不回传含秘密正文。
```

正式授权且入口/备份/模板及配置前置完成后，网站更新复用sudo -n /usr/local/sbin/deploy-wow-cn，不在本轮调用。该脚本会pull远端，故必须先把已批准merge普通推送，并防止push自动部署抢在前置配置之前；[skip ci]提交+审核后手动触发已有workflow或调用固定脚本，不要同时双触发。回滚必须按现行脚本已支持且已确认的旧版本机制，未确认则保持阻断。

待正式授权的最少命令顺序：

```bash
cd /opt/supabase
umask 077
req227_backup=$(mktemp -d /opt/supabase/req227-backup.XXXXXX)
cp -p .env docker-compose.yml "$req227_backup/"
cp -p volumes/proxy/caddy/Caddyfile "$req227_backup/Caddyfile"
cp -p volumes/api/kong.yml "$req227_backup/kong.yml"
# 网站.env在其原位置私有备份，不输出内容。
cp -p /opt/wow-guild-platform/.env "$req227_backup/website.env"
```

备份包含真实配置，只存服务器root受限目录，不下载/入Git。随后管理员本地编辑Caddy与Auth Compose/.env：先维护规则及可信头，执行caddy validate --config /etc/caddy/Caddyfile（须先以窄Mounts确认容器实际路径，本路径是候选），通过才caddy reload；无成功验证不得加载。网站按已确认脚本发布且MODE=off；核对四模板SHA/容器内HTTPS可达后才：

```bash
cd /opt/supabase
docker compose -f docker-compose.yml up -d --no-deps --force-recreate auth
```

不重建DB/Kong；本方案不改Kong插件，Kong已有配置需先核对专用头透传。Auth更新后白名单回读与无发信的入口验证；再由已确认网站脚本加载production+四签核值，在IP维护白名单内进行另行授权的受控真实联调。LEGACY_OWNERSHIP=true仅代表风险已接受，不造归属验证记录。受控通过后才移除来源限制并全量开放。8443始终不重开。

回滚：先Auth入口全暂停、网站MODE=off；使用已确认脚本恢复上一镜像/环境，SMTP/模板回到已验映射但不把AUTOCONFIRM改回true或关原密码/reauth；Auth配置定点重建，DB不动。旧密码、已撤销refresh不随回滚恢复，access有限残留按实测解释。备份旧.env若含不安全值不能整份盲覆盖，应保留安全差异。操作方需确认当前脚本环境重载/回滚行为和容器配置路径后才能把本单变成可直接逐条执行的发布单。

附件索引：操作方提供REQ-227-production-rls-rpc.txt，SHA256=39a5b6e37ec9a70766bcc90ed502b5125faf0901bb9fc22733b99a58cc3edeaa；原件保留操作方私有存储，仓库仅保留脱敏结论。

本轮最终合并：保存提交6d09583，merge提交01bafd2合入origin/master=138e20c；无push。Node242项中239pass/3skip/0fail，蓝帖Python19/19，OpenSpec全量6/6、归档1/1；Spec/安全与Standards独审均无新增已证实P1/P2。生产权限与现场验证仍未闭合。

最终函数附件索引：REQ-227-production-functions.txt，SHA256=1b1b0c8883e1ff2de71c2417f1b72c824381875027597b05876fbec14d54fb30。正文规范化匹配结果保留为脱敏结论，不复制终端原件或真实资料；先前“正文待核对”是历史状态，以顶部最终裁定为准。
