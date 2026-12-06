# REQ-227 生产上线操作历史与验收入口

2026-12-07最终裁定：运营批准G1必要受限原生审计完整邮箱/不可配置消除原生行为的有限例外，密码/验证码/令牌/Key及网站脱敏保护不放宽；G1实际审计ACL、日志传播与保留策略未知，已列明维护核查。O1–O5按风险/责任/触发/后续验收条件正式移交，不标测试通过。7.3/7.5完成验收处置，当前27/27，允许正式归档及同步三项主specs。风险接受不等于风险消除，BUG-148/历史47/原生会话边界/Turnstile既有决定不变。最终依据见docs/REQ-227-最终集成与上线技术验收.md首节；下文未批准/25或21任务状态均为历史。

2026-12-07归档收尾：生产发布/人工三流程已验，不再执行本单旧部署命令。新增轻量回退算法演练9项通过（真实临时Git/Node，Docker/健康替身），不称生产整栈回退通过。当前25/27，G1原生受限审计完整邮箱及上游错误/原始API差异仍需裁定；7.3/7.5未完成，不归档、不push。模板缓存/默认回退和风险处置见docs/REQ-227-最终集成与上线技术验收.md。
2026-12-07生产收尾：用户回传已上线28f64249d00885dec8536fc9bd7537a8afb6d661，后续83d1781821e2e547cd5197bf258695462788a18b仅4份文档变化（用户核对，非本轮独立Git比较）。四模板公网/容器HTTPS与SHA通过，Auth原镜像仅定点重建、32项变量校验通过，SMTP与确认关闭已生效；可信IP真实覆盖、防伪造、原生限流配置及8443关闭已确认；网站6/600/60启用、.env404，用户确认注册/改密/找回/历史兼容通过；维护解除且保留可信头，API根404。上述为用户生产回传，不称代理本轮实测。生产旧会话/global跨标签/限流压力/实际邮件数与逐封Delivered/解除维护后手机公网仍无独立证据。新授权最多6封，不等于6封实发；47归属风险、原生会话边界、Turnstile暂缓和BUG-148延期沿用。本轮任务21/27，2.2/2.4/3.3/6.2/7.3/7.5仍有未明确移交的交付缺口，归档条件未满足；不archive、不写主specs。最终审计以docs/REQ-227-最终集成与上线技术验收.md当前首节为准，后文均历史采样。

2026-12-06，依据已合并代码、两份生产ACL附件和部署脚本人工采样。**本文件是待授权操作，不是执行记录。**本轮未推送、部署、修改生产配置、执行SQL或发信。REQ-226保持归档，REQ-227暂不归档；接受4/7简化验收，不再建隔离栈，不改47历史账号。

**2026-12-07：本单W命令已成为历史操作参考，本轮只登记用户生产结果，禁止因阅读本单再次执行部署/发信。**

标记说明：**R**=现在可以执行的必要只读核对；**W**=取得正式上线授权后才执行；**现场**=必须先填实值/确认结果，不能整页盲粘贴。不要开启shell `set -x`，不要回传.env、完整inspect/config或凭据。

## 0. 准备门禁已收尾；当前推送因Actions排队停止

六个生产函数正文已与最终仓库逐项对照：schema_baseline_v1.sql的三个guild助手与本人通知RPC、SQL46的人员状态触发器、SQL63的公开资源目录。去除psql排版、规范化空白与非字面值大小写后，六段正文词法一致，字符串字面值精确相同；返回类型、STABLE/SECURITY DEFINER、search_path和ACL与先前元数据共同核查。不是执行SQL或仅凭MD5判同源，无需再查询。

DOTENV_ENABLED、DOTENV_READABLE且无AUTH_EMAIL_*容器注入已回传。宿主.env经/app挂载、启动loadDotEnv补入，因此单独修改.env后必须docker restart；既有部署脚本在版本相同时直接退出，不能靠重复调用它加载新环境。

/usr/local/sbin/deploy-wow-cn实际行为已人工审阅：先health_check；OLD_REVISION=git rev-parse HEAD；fetch --prune、检查快进关系、merge --ff-only；node --check /app/server.js、restart、部署后health_check；上述失败调用rollback，reset --hard到OLD_REVISION后restart并检查健康。此内部回滚只覆盖网站Git代码，不覆盖.env、Caddy、Supabase或SMTP，不撤销密码变化。**尚无实际回滚演练，不标为通过。**正式部署前必须确认生产工作区干净、.env未跟踪并独立备份配置；不改现有部署架构。

最后一次fetch仍为origin/master=138e20c，没有新远端提交，无需新合并或重复回归。已确认仓库唯一workflow为deploy.yml，触发为master push和workflow_dispatch；官方[skip ci]机制仅跳过此次push，不控制既有或手动任务。

**本轮实际停止推送**：公开GitHub Actions只读API查到Deploy to production任务31123501294仍为queued、event=push、branch=master、head=beecfd615fdf05b2ca70c44753fc7e9e9d5829fc。其updated_at=2026-08-06T18:25:44Z，属于旧任务，并非证明远端本轮更新；但当前API状态仍排队，不能仅因年代久就断言不会执行。没有取消/触发/修改该任务，也没有推送。

任务地址：https://github.com/MakinoNishiki/wow-guild-platform-v2.1.3-release/actions/runs/31123501294 。需要负责人处理或核实该既有任务，然后再次确认无queued/in_progress/waiting/pending/requested任务，才恢复推送授权。下方W命令仍是未来上线步骤，不能把本文当作本轮执行许可。

## 1. 固定发布版本及防自动部署（W，本机开发工作区）

先解决第0节既有排队任务，重新确认自动部署受控，指定维护出口与新联调预算，再取得正式上线授权。当前本地历史：保存6d09583、merge01bafd2合入origin/master=138e20c、交付d307661；本轮文档尚未提交。不擅自推送。

准备推送时确认最终本地提交带[skip ci]且无未提交有效修改；仅有原未跟踪ZIP不影响，但绝不能暂存它。本轮会保存文档，不需要重复提交。排队阻断解决并重新授权后才执行：

```powershell
Set-Location 'D:\code\wow-guild-platform-v2.1.3-release-master'
git fetch origin
git rev-list --left-right --count HEAD...origin/master
git log -3 --oneline
git diff --check
# 本轮最终文档由代理本地保存；无新修改时不重复commit。
# 若远端再次前进，停止并合并/审查，不force。
# 本次授权不含提前部署；最后一个提交必须带[skip ci]。
git log -1 --format=%s
git rev-parse HEAD
# 记录完整SHA为以下REQ227_TARGET；确认后才推送。
git push origin HEAD:master
```

master push及workflow_dispatch都会触发deploy.yml；[skip ci]只控制此次push触发，不阻止手动派发或其他提交。上线窗口内暂停其他发布、确认无在途部署，推送后核对Actions确实未部署；若不能确认自动部署受控则不push。本轮不改workflow。以下只手工调用一次既有部署脚本，不再同时触发Actions。

## 2. 备份与版本基线（W，服务器root终端）

以下段落在同一个bash会话执行，变量丢失时从私有备份目录恢复实值，不能猜测。

```bash
set -euo pipefail
umask 077
cd /opt/supabase
req227_backup=$(mktemp -d /opt/supabase/req227-backup.XXXXXX)
cp -p .env docker-compose.yml "$req227_backup/"
cp -p volumes/proxy/caddy/Caddyfile "$req227_backup/Caddyfile"
cp -p volumes/api/kong.yml "$req227_backup/kong.yml"
cp -p /opt/wow-guild-platform/.env "$req227_backup/website.env"
cp -p /usr/local/sbin/deploy-wow-cn "$req227_backup/deploy-wow-cn"
git -C /opt/wow-guild-platform diff --quiet
git -C /opt/wow-guild-platform diff --cached --quiet
# .env必须未被Git跟踪；若被跟踪立即停，不在部署窗口擅自改索引。
if git -C /opt/wow-guild-platform ls-files --error-unmatch -- .env >/dev/null 2>&1; then
  echo 'STOP: tracked .env' >&2; exit 1
fi
git -C /opt/wow-guild-platform rev-parse HEAD > "$req227_backup/website-before.sha"
docker inspect --format '{{.Image}}' wow-guild-cn > "$req227_backup/website-image.id"
# 只定位已知Caddyfile的容器挂载目标，不打印全部Mounts/Env。
req227_caddy_config=$(docker inspect --format '{{range .Mounts}}{{if eq .Source "/opt/supabase/volumes/proxy/caddy/Caddyfile"}}{{.Destination}}{{end}}{{end}}' supabase-caddy)
test -n "$req227_caddy_config"
printf 'private_backup=%s caddy_config=%s\n' "$req227_backup" "$req227_caddy_config"
```

有未提交生产源码、挂载目标为空或命令失败即停。若Caddy挂的是父目录而非单文件，管理员本地确认实际文件路径再设变量；不猜/etc路径。备份目录0700、.env沿用600权限（其余文件保留原权限，由私有父目录隔离），含真实配置，不下载、提交或输出正文；保存位置供回退。

## 3. Caddy维护入口与可信头（W，现场编辑）

先在/opt/supabase/volumes/proxy/caddy/Caddyfile的**现有api.ddctl.com站点**合并以下两项，保留其他站点、独立资源挂载及原Kong路由。不信任客户端XFF，不配置整个Docker网段，不使用采样容器IP作永久信任；8443始终不重开。

```bash
sudoedit /opt/supabase/volumes/proxy/caddy/Caddyfile
```

在现有route内、reverse_proxy之前加入来源维护（示例IP必须替换为本次批准运营出口）：

```caddyfile
@req227_denied {
    not remote_ip 203.0.113.10/32
}
respond @req227_denied 503
```

在现有reverse_proxy kong:8000块中合并：

```caddyfile
header_up X-Req227-Client-IP {remote_host}
header_up X-Real-IP {remote_host}
header_up X-Forwarded-For {remote_host}
```

现场确认：该整API维护会影响其他用户登录/refresh/REST，先公告；所有API域名、别名、直访均同一限制或拒绝。网站Node后端可能经公网回环访问Auth；受控人员验收包含Node代理时，必须确认其实际TCP出口并仅在本次维护窗口追加精确来源（不能据采样IP猜测、不能加整个Docker网段）。暂时不能确认时保持维护，不为“通过”移除限制；这不是新增可信代理列表。

```bash
docker exec supabase-caddy caddy validate --config "$req227_caddy_config"
docker exec supabase-caddy caddy reload --config "$req227_caddy_config"
```

只有validate成功才reload。两个公网来源核对允许/503及伪造XFF/专用头不能绕过；不发送验证码来探测。Kong保持现有不信任转发头配置、专用头原样透传，无需新增rate-limiting插件；发布期间确认专用头不为空，不能只看变量已设置。此步骤尚未现场执行，不提前填通过。

## 4. 网站先off，再发布固定代码及模板（W）

```bash
sudoedit /opt/wow-guild-platform/.env
```

先写以下无秘密值（有同名项则改原行，不重复追加）：

```dotenv
AUTH_EMAIL_MODE=off
AUTH_EMAIL_APPROVED_LEGACY_OWNERSHIP=false
AUTH_EMAIL_APPROVED_AUTH_ENTRYPOINTS=false
AUTH_EMAIL_APPROVED_SESSION_BOUNDARIES=false
AUTH_EMAIL_APPROVED_SMTP_AND_LIMITS=false
```

原REST Resend配置保留，不复制到前端。随后在服务器私有终端填第1节记录的实际完整发布SHA：

```bash
read -r -p 'Approved full commit SHA: ' REQ227_TARGET
[[ "$REQ227_TARGET" =~ ^[0-9a-f]{40}$ ]]
git -C /opt/wow-guild-platform fetch origin
test "$(git -C /opt/wow-guild-platform rev-parse origin/master)" = "$REQ227_TARGET"
sudo -n /usr/local/sbin/deploy-wow-cn
test "$(git -C /opt/wow-guild-platform rev-parse HEAD)" = "$REQ227_TARGET"
curl --fail --silent --show-error http://127.0.0.1:5100/api/auth-email-config
```

最后应为enabled=false；否则停。脚本执行中还会fetch，需维护发布冻结，前后SHA不符即停，不悄悄接受另一版本。网站代码挂载/app，四模板随同版代码发布，不另复制/覆盖线上HTML，不执行远端门户SQL。

```bash
for name in confirmation reauthentication recovery password-changed-notification; do
  curl --fail --silent --show-error --proto '=https' \
    "https://wow.ddctl.com/auth-email/req227-v1/$name.html" | sha256sum
done
```

在已有pipefail下逐一比对/opt/wow-guild-platform/auth-email/manifest.json的四SHA；还需Auth容器能通过该HTTPS URL访问且证书正常。缺少容器内curl时不要安装工具或假称已验证，可在授权受控模板加载中留证；未证明可达不能全量放行。固定URL不可原地改内容，后续改模板需新版本。

## 5. Supabase SMTP/安全配置（W，现场编辑）

```bash
sudoedit /opt/supabase/.env /opt/supabase/docker-compose.yml
```

.env私下设置：

```dotenv
AUTH_SMTP_HOST=smtp.resend.com
AUTH_SMTP_PORT=465
AUTH_SMTP_USER=resend
AUTH_TEMPLATE_BASE_URL=https://wow.ddctl.com/auth-email/req227-v1
AUTH_EMAIL_SENT_RATE=10
AUTH_OTP_RATE=10
AUTH_VERIFY_RATE=10
AUTH_RATE_LIMIT_HEADER=X-Req227-Client-IP
```

AUTH_SMTP_PASSWORD在同一私有编辑器中填专用Resend Key，不把实值写聊天、命令参数或Git；不扩大Key权限。仅修改auth.environment相关项，合并仓库lib/auth-email/docs/auth-compose.override.example.yml的environment映射（不要覆盖整个Compose或把示例当独立栈）：

- EXTERNAL_EMAIL_ENABLED=true，MAILER_AUTOCONFIRM=false，ALLOW_UNVERIFIED_EMAIL_SIGN_INS=false。
- SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD=true，REAUTHENTICATION=true，MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED=true，MAILER_SECURE_EMAIL_CHANGE_ENABLED=true。
- MAILER_OTP_LENGTH=6，MAILER_OTP_EXP=600，SMTP_MAX_FREQUENCY=60s。
- SMTP_HOST/PORT/USER/PASS映射上述AUTH_SMTP_*；ADMIN_EMAIL=noreply@ddctl.com，SENDER_NAME=魔兽管家，LOGGING_ENABLED=false。
- SECURITY_MANUAL_LINKING_ENABLED=false，SECURITY_CAPTCHA_ENABLED=false，HOOK_SEND_EMAIL_ENABLED=false。
- 四个MAILER_TEMPLATES_*与MAILER_SUBJECTS_*逐字沿用示例，固定版本req227-v1；RATE_LIMIT_EMAIL_SENT/OTP/VERIFY/HEADER映射上述10/10/10/专用头。

以上变量均带GOTRUE_前缀，完整键名以已审核示例为准，不创建“日80/月2400”虚构变量。DB/JWT/URL/redirect白名单、image v2.189.0及历史账号数据不动；JWT仍3600/aud和group authenticated。旧Compose若用其他环境项覆盖同名值，改为唯一定义，不能只改.env却没映射。网站.env不会自动配置Auth。

```bash
chmod 600 /opt/supabase/.env
cd /opt/supabase
# 只作静默语法/插值校验，禁止把展开后的完整config输出。
docker compose -f docker-compose.yml config --quiet
docker compose -f docker-compose.yml up -d --no-deps --force-recreate auth
docker inspect --format 'status={{.State.Status}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' supabase-auth
```

不重建DB/Kong/整套Supabase，不拉新Auth镜像。Auth健康通过后，仅运行已有[非敏感配置白名单核查第2节](../../../openspec/changes/archive/2026-12-07-integrate-auth-email/docs/read-only-checks.md)回读目标；不printenv全部、不输出SMTP密码。确认Docker环境修改真正进入容器。复核可信头/无发信入口行为，UNSET不能算目标已生效。

## 6. 网站受控启用（W，先签核再true）

函数正文已完成核对；只有入口可信头/无绕行、会话边界、SMTP和限流配置已签核，才编辑网站.env改为：

```dotenv
AUTH_EMAIL_MODE=production
AUTH_EMAIL_APPROVED_LEGACY_OWNERSHIP=true
AUTH_EMAIL_APPROVED_AUTH_ENTRYPOINTS=true
AUTH_EMAIL_APPROVED_SESSION_BOUNDARIES=true
AUTH_EMAIL_APPROVED_SMTP_AND_LIMITS=true
```

LEGACY_OWNERSHIP=true仅表示运营接受47邮箱归属未知风险，不伪称邮箱已核验。其他三项不能用风险接受替代必要现场配置确认。API仍保持来源维护。

```bash
docker restart wow-guild-cn
curl --fail --silent --show-error http://127.0.0.1:5100/api/auth-email-config
curl --silent --output /dev/null --write-out '%{http_code}\n' https://wow.ddctl.com/.env
```

应分别enabled=true/6位/600秒/60秒与404。此时没有自动发送邮件，不能将enabled=true写成实际Auth流程通过。

## 7. 受控联调与全量放行（W，另定发信授权）

使用本人控制邮箱和新批准的账号/45分钟等明确窗口及总邮件上限；旧7封授权已结束，不自动续用。只通过真实网站完成新注册→验码→初始化、近期改密、原生旧会话reauth改密、recovery→新密码→global退出；检查Node代理、跨标签及正常历史账号原关联。没有旧会话样本就记待观察，不改生产session时间、不再建隔离环境。每封分别核对Resend受理/Delivered与实际收件，通知失败不重复改密，未知结果停止。

关键主链路失败即保持维护；全部适用受控门禁通过并运营确认后，编辑Caddy只移除@req227_denied及对应respond，保留三个覆盖头，validate再reload。不能从备份整份恢复Caddy而丢失可信头。8443保持关闭。风险接受与未覆盖场景分别记账，REQ-227仍不自动归档。

保持认证优先，不启用非必要公共邮件；10/h是原生发送操作桶，OTP/verify有burst30/端点分桶/进程内计数，不是总量硬保留。Dashboard日80/月2400人工预警，观察期至少每小时核对额度/失败/429及负责人值守；当前96/2995仅历史采样，发信前重查。异常先关闭实际API入口，不靠网站开关，停止在途外新增请求；Turnstile按既定前提有条件暂缓。

## 8. 失败关闭与回滚（W，仅发生失败时）

1. Caddy整个API站点临时`respond 503`（放在现有route首位、覆盖所有来源），validate/reload；网站.env MODE=off并docker restart。先止损、通知维护，不声称JWT已瞬时失效。
2. 若只是模板/SMTP映射问题，私有比对备份只回退对应SMTP/模板项；保留确认false、current_password/reauth/成功通知等安全设置及可信头，再定点重建Auth。禁止盲复制旧.env把AUTOCONFIRM恢复true；DB/JWT/账号不动。
3. 脚本失败时已有内部代码回退逻辑，已人工审阅但未演练；先核对是否实际回到OLD_REVISION及健康结果，不重复触发部署。若需要人工补救而尚未自动恢复，可在确认版本与工作区无未提交生产修改后，人工按以下仅源码工作树回退；它不reset历史、不修改数据库或.env：

```bash
# 必须仍在上述同一窗口，req227_backup为已记录的真实备份目录。
req227_before=$(cat "$req227_backup/website-before.sha")
[[ "$req227_before" =~ ^[0-9a-f]{40}$ ]]
git -C /opt/wow-guild-platform diff --quiet
git -C /opt/wow-guild-platform diff --cached --quiet
git -C /opt/wow-guild-platform cat-file -e "$req227_before^{commit}"
git -C /opt/wow-guild-platform restore --source="$req227_before" --worktree -- .
docker restart wow-guild-cn
```

此步骤恢复已跟踪源码并留下可核对的工作区差异，保留本次提交历史及未跟踪.env；新代码也仍在Git中，不使用reset --hard或clean。回退后不要再调用自动部署脚本，也不直接全量开放；保留维护、记录当前HEAD和dirty状态，由后续授权修复/恢复干净发布状态。若存在未提交生产代码，前置quiet失败即停，先保全，不强制覆盖。
4. 旧代码和新Auth安全配置未必兼容，故不把“restart成功”当恢复业务成功。健康/正常登录/权限等受控检查后，才能决定恢复对外API；已改密码、已撤销refresh不因代码回滚恢复，access有限残留按已接受边界解释。**脚本回滚逻辑已审阅、实际演练未执行；配置回退另行负责，不能用代码reset替代。**

## 交付状态

六函数、有效ACL及环境加载/脚本语义准备门禁已关闭；当前Git推送因既有部署排队停止。可信头/模板/配置生效及线上联调是授权后执行的现场门禁。本轮只文档，不重复242项回归/323原生/真实邮件/清理；复用既有239通过3跳过、Python19/19与独立审查。四模板未改，历史账号不改，BUG-148延期。本单不授权任何W动作。
