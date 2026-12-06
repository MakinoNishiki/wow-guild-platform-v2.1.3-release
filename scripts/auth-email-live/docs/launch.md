# REQ-227 最终上线操作单（2026-12-06）

状态：仅上线准备，尚未获生产修改、提交推送或部署授权。REQ-226已验收并归档，REQ-227基础SMTP已验收；接受4/7封方案，不再搭隔离环境补发。历史47账号按正常邮箱处理，保持ID、邮箱、确认状态和业务关联；运营接受归属未知及潜在接管风险，不登记为已核验。旧阶段专项归属核验要求由本次裁定替代。

## 现在需要你完成的事项（只读）

已有事实复用：Auth v2.189.0，运行ID sha256:369913f15697d0b2f41fd556ce39f6f979512649f40c2e2e1abf4ed03b5591e7，digest sha256:385184459f57569c54c25209f51f3b2be99ddd7c4ce9e3555b5d3eea8447b7cf；历史47账号/36有会籍聚合已得，不重查账号。生产旧采样autoconfirm=true、JWT3600、SMTP2500且Resend主机/地址未匹配，其他安全开关UNSET不能判成false；隔离SMTP成功不证明这些值已改变。

无已确认的安全生产连接，代理本轮未登录服务器；以下由已登录VM-4-5-ubuntu的操作方执行，仅回传脱敏结论。不要上传.env、完整inspect、compose config、原始日志或用户行。

1. 执行已有[白名单配置核查第2节](../../../openspec/changes/integrate-auth-email/docs/read-only-checks.md)，只核对缺失/已变化的安全配置。既有版本未变化无需重复health/镜像/账号查询。
2. 核对真实部署Compose路径与service名（窄字段，不读秘密）：

```bash
hostname
date -u '+%Y-%m-%dT%H:%M:%SZ'
docker inspect --format 'service={{index .Config.Labels "com.docker.compose.service"}} working_dir={{index .Config.Labels "com.docker.compose.project.working_dir"}} files={{index .Config.Labels "com.docker.compose.project.config_files"}}' supabase-auth wow-guild-cn
docker port supabase-auth
docker port supabase-kong
```

3. 在管理员本地查看现有Caddy/Kong入口配置，只回传：公开Auth域名、是否仍有直连源站/端口绕行、可信代理覆盖的客户端IP头、Auth副本数，以及signup/recover/otp/magiclink/resend、GET/POST verify、PUT user邮箱/密码组合、identities入口是否可达及限流。不要用真实恢复/发码请求试探，不把网站开关当原生入口防线。不要复制可能带鉴权头的完整配置。
4. 执行下列只读元数据查询，不读账号或业务行；回传表的RLS启用情况及策略/函数签名、哈希。由维护者对照仓库sql确认差异；哈希存在本身不是权限通过证据。

```bash
docker exec -i supabase-db env -i \
  PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  PGPASSFILE=/dev/null PGSERVICEFILE=/dev/null PGCONNECT_TIMEOUT=5 \
  psql -X -w -h /var/run/postgresql -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '10s';
SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity,
       count(p.oid) AS policies
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
LEFT JOIN pg_policy p ON p.polrelid=c.oid
WHERE n.nspname='public' AND c.relkind IN ('r','p')
GROUP BY c.oid ORDER BY c.relname;
SELECT tablename, policyname, roles, cmd,
       md5(coalesce(qual,'') || '|' || coalesce(with_check,'')) AS policy_hash
FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;
SELECT p.oid::regprocedure::text AS signature, p.prosecdef,
       has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_execute,
       md5(pg_get_functiondef(p.oid)) AS definition_hash
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prokind='f' ORDER BY signature;
ROLLBACK;
SQL
```

5. 在Resend Dashboard人工记录套餐、当前日/月余量、团队频率限制与重置时间、Auth和公共邮件共同预算、告警负责人和暂停公共非关键邮件的方法；只回传数字/结论，不传Key或邮件正文。不同Key不视为不同额度。给安全通知留余量，限额不得留示例空值。

## Turnstile裁定建议

本期不将Turnstile开发列为必需项：建议暂缓，保留现有原生限流，避免扩范围；这是待运营签核的防刷风险取舍，不是抗滥用测试通过。前提是所有公开入口覆盖、原始IP不可伪造、单副本/多副本限流影响已明确、额度与告警/暂停责任落地。任一前提缺失时先不开生产新流程，不以开启widget替代入口治理。出现异常发码或额度耗尽时暂停敏感入口并另行批准Turnstile接入，不自动开发。

[官方CAPTCHA说明](https://supabase.com/docs/guides/auth/auth-captcha)说明需要前端token配合Auth校验；当前网站未实现该链路，因此本次不能只把Auth CAPTCHA开关设true，否则会阻断合法操作。自托管以固定版本和[官方配置](https://supabase.com/docs/guides/self-hosting/auth/config)为准，不套云默认限额。

## 上线前必须闭合

| 门禁 | 通过标准 |
|---|---|
| 生产等价性 | 原密码/reauth/确认/通知的非敏感有效配置及SMTP映射签核；不能靠UNSET推断 |
| 入口及权限 | 全部公开Auth入口、可信IP/副本、RLS/RPC与仓库及已验隔离模型差异审完；recovery具有真实authenticated权限由运营知悉 |
| SMTP与额度 | 采用已验465隐式TLS，smtp.resend.com/resend/专用Key/品牌映射正确；套餐余量及限流具体值签核，不留空 |
| 发布可执行性 | 确认实际Compose文件/service、网站发布方式、固定四模板HTTPS可达、私有配置备份和可回滚版本 |
| Git交付 | 远端成功fetch且差异复核、无凭据/ZIP/缓存暂存、提交推送单独授权；默认master push会触发部署工作流 |
| 上线授权 | 受控真实账号/唯一测试邮箱、窗口及新的逐场景邮件上限另批；旧7封授权不续用 |

47邮箱归属专项核验已由运营风险接受替代，不再列为阻断。Turnstile暂缓须签核上段前提；没有签核仍为待决项。当前不具备直接全量启用条件。

## 授权后执行的更新顺序（现在不要执行）

下面命令中的变量必须替换为上方只读取得的实际值；缺失即停止。Compose命令在对应既有项目目录执行，不新建栈、不重建DB、Kong或全部服务，不打印插值后的config。

1. 运营私有备份网站/Auth/入口配置，记录当前镜像ID和可回退代码版本；不导出用户数据。维护窗口以已有反代定点暂停敏感Auth入口，保留正常密码登录、refresh和GET user；核查所有绕行，告知PUT user暂停会影响资料修改。
2. 网站更新到已批准的明确commit/镜像，先保持AUTH_EMAIL_MODE=off。继续使用既有部署流程，不在生产带未提交文件的检出上盲目pull。本轮无SQL迁移，不升级Auth镜像。
3. 用既有网站发布四份不可变文件；代码路由已支持/auth-email/req227-v1，不需要另搭模板服务。逐份公网HTTPS核对SHA，与auth-email/manifest.json一致，并确认Auth容器能访问，不能原地覆盖已发布内容：

```bash
set -o pipefail
for name in confirmation reauthentication recovery password-changed-notification; do
  curl --fail --silent --show-error --proto '=https' \
    "https://wow.ddctl.com/auth-email/req227-v1/$name.html" | sha256sum || exit 1
done
```

在bash先启用set -o pipefail，使curl失败不能被sha256sum空输入掩盖；输出值逐一人工比对manifest。该命令不发邮件。

4. 在Auth既有受保护环境文件中私下填入[Auth示例](../../../lib/auth-email/docs/auth-smtp.env.example)的映射值，AUTH_SMTP_PORT采用465、HOST=smtp.resend.com、USER=resend、PASSWORD为私下注入专用Key；BASE_URL=https://wow.ddctl.com/auth-email/req227-v1。网站RESEND_API_KEY与Auth密码分别映射，网站.env不会自动进入Auth。保持原有DB/JWT/SITE_URL/redirect allowlist及历史用户数据。
5. 将[Compose候选](../../../lib/auth-email/docs/auth-compose.override.example.yml)中environment项逐项合并到真实Auth service：AUTOCONFIRM=false、ALLOW_UNVERIFIED_EMAIL_SIGN_INS=false、current_password/reauth/成功通知/secure email change=true；OTP6位/600秒、60s重发，四模板/中文主题；SMTP日志false；实际审批的EMAIL_SENT/OTP/VERIFY限额、可信RATE_LIMIT_HEADER。普通JWT group/aud应为authenticated，JWT_EXP不因隔离样本改为180。示例中的587是旧候选，本次明确用已验465，不直接整份覆盖。
6. 仅重建Auth以加载新环境，然后回读白名单配置、健康与模板；仅restart不会更新容器环境：

```bash
# 在实际Auth Compose工作目录，显式指定真实文件和service
docker compose -f "$AUTH_COMPOSE_FILE" up -d --no-deps --force-recreate "$AUTH_SERVICE"
docker inspect --format 'status={{.State.Status}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' supabase-auth
```

7. 四项签核完成后将网站AUTH_EMAIL_MODE=production、AUTH_EMAIL_APPROVED_LEGACY_OWNERSHIP/AUTH_ENTRYPOINTS/SESSION_BOUNDARIES/SMTP_AND_LIMITS=true。LEGACY_OWNERSHIP在本轮表示运营已接受未知风险，不表示归属已核验；保留此记录。仅更新网站容器环境，使用真实网站Compose的同类up --no-deps --force-recreate命令；如果现网不是Compose，须先确认既有发布脚本，不能猜docker run参数。
8. 协调恢复Auth敏感入口和网站开关，只允许授权的指定人员进入受控联调；正常账号数据不批量改变。按新批准邮件预算分别点验注册→收件验码→登录初始化、近期改密、原生旧会话reauth改密、recovery→新密码→global退出、多标签退出与跨账号权限。无旧会话样本时记待观察，不修改真实session.created_at，不要求再建隔离栈。核对成功通知、Resend Delivered与实际收件；未知结果停，不自动重发。随后决定全量开放，受控失败不得按通过放行。
9. 观察拒绝率/429/额度/退信和通知失败；只记录脱敏计数，不能为补通知重复改密。GET /.env应404，匿名访问受保护业务应拒绝，历史账号正常登录及原关联应保持。未验项逐条回填，REQ-227暂不archive。

## 回滚（需上线授权范围内执行）

先暂停实际Auth敏感入口及绕行、网站MODE=off并重建网站环境，保留密码登录。恢复上一已验网站镜像及私有SMTP/模板映射时必须保留邮箱确认、最终原密码和reauth等安全约束，不能用AUTOCONFIRM=true绕过。仅Auth配置变化时定点重建Auth，DB不重建，Auth不盲降级。

已改密码/邮箱与已撤销refresh不会随代码回滚恢复；不能整库还原覆盖上线后数据。access JWT/Node缓存有限残留按原实测边界处理，不承诺瞬时失效。回读健康、配置、正常登录和入口暂停结果，失败停在维护状态，记录未恢复项。

## Git同步、提交与推送方案（尚未执行）

当前master HEAD=5e52e3f；首次fetch连接中断，重试成功后origin/master=c079bb6，本地ahead=0/behind=8，未合并。新增提交涉及蓝帖、首页资源位和网站管理，提交标题中的任务书#226不得直接当作本地邮件REQ-226；须按实际差异核对。工作区包含REQ-227代码、四模板/工具/文档及REQ-226归档；未提交。已有openspec/changes/integrate-auth-email.zip为制品，不得暂存，也不擅自删除。

获准后先git fetch origin并比较HEAD...origin/master；有远端新增时先把已审范围保存为本地提交再merge origin/master，冲突按双方逻辑处理并回归，不reset/force/stash丢现场。逐路径暂存已审有效内容，检查git diff --cached --stat及密钥/制品/无关文件，不git add .；提交标题按项目规范，未获部署授权时使用[skip ci]以免master push触发现有Deploy工作流。普通git push origin master后fetch并核对SHA、ahead/behind及工作区；本轮不执行这些写动作。

## 本轮验证与边界

完整npm test在沙箱首次因本机进程/网络限制失败；允许本机测试后同一完整命令234/234通过，未改业务或测试断言。图标历史间歇性问题继续单列观察，本轮通过不宣布根治。未重复原生容器、真实发信或服务器清理。严格规范与文档检查见本轮交付输出。

来源：[真实邮件最终报告](report.md)、[生产只读证据](../../../openspec/changes/integrate-auth-email/docs/evidence.md)、[Resend官方SMTP](https://resend.com/docs/send-with-smtp)。

最终校验：OpenSpec --all --strict 5/5通过（含已归档邮件主规格），--archived --strict 1/1通过，git diff --check通过，报告/操作单/tasks相对链接检查通过。完整回归234/234仅适用于当前本地工作区；尚未合并的远端8提交不在本轮运行基线，合并后必须再次完整回归。

远端树级差异已核对：与本地重叠的关键文件包括css/main.css、index.html、js/app.js、js/cloud.js、server.js及需求台账；远端还新增sql/64至67及门户Change，不能遗漏或误作为邮件迁移执行。部分克隆的内容级diff尝试等待缺失blob网络，尚未完成逐行冲突评审；树级名称由GIT_NO_LAZY_FETCH=1读取，不修改工作区。合并与冲突解决必须在后续授权阶段完成，不以fetch成功描述为已同步工作区。
