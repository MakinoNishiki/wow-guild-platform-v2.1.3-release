# 生产事实安全只读核查命令

2026-12-06生产采集后：部署路径/版本/网络/配额及RLS-RPC附件已回传；Auth缺省按固定v2.189.0源码解释。关键缺口为未配RATE_LIMIT_HEADER导致相关IP limiter跳过，整改候选为Caddy强制覆盖专用头，不信任公网/整个Docker段或动态容器IP。world_boss_loot、28零策略表和6个anon DEFINER仍须有效ACL/定义核查；尤其SQL59的公会/通知撤权不能只凭策略存在判断。生产差异、必要只读查询与发布步骤见scripts/auth-email-live/docs/production.md及launch.md。4/7、历史47风险接受和REQ-226归档不变，不改生产、账号或执行SQL。

2026-12-06：准备阶段基本版本/47账号聚合已经验收，无需重复跑这些已确认步骤。本轮网站开发没有生产安全连接，仍不读取.env、密钥或真实用户。新增需运营在受控流程补的仅为历史邮箱归属结论、原始入口可达/行为、其他业务资产引用、可信IP/副本、SMTP/模板/配额负责人。覆盖recover/otp/magiclink/GET和POST verify及PUT/user邮箱/身份变更，不能仅据确认时间放行。集中处置方案见[实施报告](../../../../../docs/REQ-227-网站认证实现与验收.md)；只返回聚合与风险结论，勿发账号行/请求凭据或展开配置。

代理未连接生产。用户已回传2026-12-05T14:44:12Z的image ID/digest、health v2.189.0及部分白名单环境，见evidence。DB阶段因旧命令PGSERVICE空值失败，下方已改env -i移除继承变量。以下由已登录正确主机、具有既有只读权限的操作方执行；不读取.env、私钥、SMTP密码、JWT密钥、密码hash或验证码。集中版为[scripts/auth-email/production-readonly.sh](../../../../../scripts/auth-email/production-readonly.sh)；不是部署脚本，代理未执行这些生产命令。

仅把脱敏输出/失败类别回传，不传SSH资料、完整日志、配置文件或用户行。历史服务器/容器名不等于当前目标；第一步核对主机与容器。若权限/本地无密码连接失败即停，不读取凭据补救，不用管理员API导出用户。

补跑状态：用户已回传14:51:49Z的47账号/47确认标记/47无发送时间/47 email身份/36有会籍账号聚合，事务ROLLBACK成功；基本聚合无需重跑。下方命令保留为操作参考，历史邮箱归属与其他业务引用/原始入口核查仍待完成。/dev/null非普通密码文件的警告只表示跳过密码文件读取，本次查询已成功，不需补密码。

## 1. 核对目标与官方镜像

在已登录的Ubuntu服务器shell运行，不在网站前端运行；若需sudo，仅使用操作方既有权限，不修改sudo/Docker设置。

```bash
hostname
date -u '+%Y-%m-%dT%H:%M:%SZ'
docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
```

确认目标后执行。名称是项目历史默认，实际不同先替换这两个非敏感值，不能按猜测操作其他实例。

```bash
auth_container=supabase-auth
db_container=supabase-db
auth_image_id=$(docker inspect --format '{{.Image}}' "$auth_container")
docker inspect --format 'declared_image={{.Config.Image}}' "$auth_container"
docker inspect --format 'image_id={{.Image}} status={{.State.Status}}' "$auth_container"
docker image inspect --format '{{json .RepoDigests}}' "$auth_image_id"
docker inspect --format 'image={{.Config.Image}} status={{.State.Status}}' "$db_container"
```

以容器.Image的实际运行image ID查询digest；Config.Image仅是声明的tag，不能用移动后的tag代替运行身份。只读取窄字段，禁止完整inspect或遍历Config.Env。RepoDigests为空时保留未知，不拉新镜像/重建容器。本机镜像事实不证明所有公网入口都使用它。

## 2. 仅输出白名单非敏感容器环境

下列变量不包含Key、密码、认证token或URL查询。白名单正则限制值，异常只输出INVALID，不回显。UNSET表示未显式注入，不等于false/默认值；要按实际镜像源码解释默认，并在隔离验证实际效果。

```bash
docker exec "$auth_container" sh -c '
for name in \
  GOTRUE_EXTERNAL_EMAIL_ENABLED \
  GOTRUE_MAILER_AUTOCONFIRM \
  GOTRUE_MAILER_ALLOW_UNVERIFIED_EMAIL_SIGN_INS \
  GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD \
  GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_REAUTHENTICATION \
  GOTRUE_MAILER_NOTIFICATIONS_PASSWORD_CHANGED_ENABLED \
  GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED \
  GOTRUE_MAILER_OTP_LENGTH GOTRUE_MAILER_OTP_EXP GOTRUE_SMTP_MAX_FREQUENCY \
  GOTRUE_RATE_LIMIT_EMAIL_SENT GOTRUE_RATE_LIMIT_OTP GOTRUE_RATE_LIMIT_VERIFY \
  GOTRUE_JWT_EXP GOTRUE_SMTP_PORT GOTRUE_SMTP_LOGGING_ENABLED \
  GOTRUE_SECURITY_CAPTCHA_ENABLED GOTRUE_SECURITY_CAPTCHA_PROVIDER
do
  value=$(printenv "$name" 2>/dev/null) || value=
  if [ -z "$value" ]; then
    printf "%s=UNSET\n" "$name"
  elif printf "%s" "$value" | grep -Eq "^(true|false|turnstile|hcaptcha|[0-9]+([.][0-9]+)?(/[0-9]+(ms|s|m|h))?|[0-9]+(ms|s|m|h))$"; then
    printf "%s=%s\n" "$name" "$value"
  else
    printf "%s=INVALID_OR_UNEXPECTED_REDACTED\n" "$name"
  fi
done
printf "SMTP_HOST_EXPECTED="
[ "$GOTRUE_SMTP_HOST" = smtp.resend.com ] && printf "true\n" || printf "false_or_unset\n"
printf "SMTP_FROM_EXPECTED="
[ "$GOTRUE_SMTP_ADMIN_EMAIL" = noreply@ddctl.com ] && printf "true\n" || printf "false_or_unset\n"
printf "SMTP_BRAND_EXPECTED="
[ "$GOTRUE_SMTP_SENDER_NAME" = 魔兽管家 ] && printf "true\n" || printf "false_or_unset\n"
'
```

不读取SMTP_PASS、RESEND_API_KEY、CAPTCHA_SECRET或JWT_SECRET，甚至不通过读取它们来输出是否存在。以上只能核对显式非敏感环境，不能证明秘密可用、TLS、限流来源/端点或真实发信。复杂duration被标INVALID时由操作方按配置类型核对，不输出原值。

模板四槽、主题、固定URL版本、站点/回调白名单、RateLimitHeader及sbff/代理信任关系由操作方对既有部署文件作定点人工核对，只提交无查询/无userinfo的批准URL、版本和安全结论；不运行全量compose config/env/inspect，不复制文件。SMTP管理员地址只回传是否匹配品牌地址，不输出其他真实地址。

## 3. 可选本地Auth健康版本

如本机已安装Python3，借容器网络地址只GET内部/health，解析后仅打印version；无认证头、无API Key，不调用signup/recover/user。仅在已核对目标容器网络的服务器执行。

```bash
python3 - <<'PY'
import json, re, subprocess, urllib.request, ipaddress
name = "supabase-auth"  # 实际容器不同，先替换
try:
    raw = subprocess.check_output([
        "docker", "inspect", "--format",
        "{{json .NetworkSettings.Networks}}", name
    ], stderr=subprocess.DEVNULL, timeout=5)
    networks = json.loads(raw)
    addresses = [v.get("IPAddress", "") for v in networks.values()]
    versions = []
    for address in sorted(set(filter(None, addresses))):
        addr = ipaddress.ip_address(address)
        if addr.version != 4 or not addr.is_private:
            continue
        # 项目历史Auth内部端口9999；不同则先确认，不自动扫描。
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open("http://" + str(addr) + ":9999/health", timeout=3) as response:
            data = json.loads(response.read(4096))
        version = str(data.get("version", ""))
        versions.append(version if re.fullmatch(r"[vV]?[0-9]+(?:[.][0-9]+){1,3}(?:[-+][A-Za-z0-9.-]+)?", version) else "UNKNOWN_REDACTED")
    print(json.dumps({"auth_health_versions": versions}, ensure_ascii=False))
except Exception:
    print("AUTH_HEALTH_UNCONFIRMED")
PY
```

失败只记录未确认；不安装工具、开放端口、重启服务或搜索环境凭据。健康版本还须与tag/digest交叉核对，不能只信一个字符串。

## 4. 数据库事务内只读聚合

下例使用既有容器本地Unix socket、5432端口、postgres角色和postgres库；env -i清除继承环境，不读连接密码、.env/PGPASSWORD或远程URI。-w禁止密码提示，PGPASSFILE/PGSERVICEFILE指向/dev/null，不读已有密码/服务文件。不能设置PGSERVICE为空字符串：libpq仍会查找空名称service。失败即停，不读凭据补救、不升级权限。事务READ ONLY及statement_timeout保护数据库，不创建表/函数/扩展。

```bash
docker exec -i "$db_container" env -i \
  PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  PGPASSFILE=/dev/null PGSERVICEFILE=/dev/null PGCONNECT_TIMEOUT=5 \
  psql -X -w -h /var/run/postgresql -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '10s';
SELECT now() AT TIME ZONE 'UTC' AS sampled_at_utc;
SELECT count(*) AS total,
       count(*) FILTER (WHERE nullif(email, '') IS NOT NULL) AS has_email,
       count(*) FILTER (WHERE email_confirmed_at IS NOT NULL) AS confirmation_marker,
       count(*) FILTER (WHERE email_confirmed_at IS NULL) AS no_confirmation_marker,
       count(*) FILTER (WHERE invited_at IS NOT NULL) AS invited_marker
FROM auth.users;
SELECT email_confirmed_at IS NOT NULL AS has_confirmation_marker,
       count(*) AS accounts,
       count(*) FILTER (WHERE confirmation_sent_at IS NULL) AS no_confirmation_send_marker
FROM auth.users
GROUP BY email_confirmed_at IS NOT NULL;
SELECT provider, count(*) AS identities, count(DISTINCT user_id) AS accounts
FROM auth.identities GROUP BY provider ORDER BY provider;
SELECT u.email_confirmed_at IS NOT NULL AS has_confirmation_marker,
       count(*) AS accounts_with_guild_membership
FROM auth.users AS u
WHERE EXISTS (SELECT 1 FROM public.guild_members AS gm WHERE gm.user_id = u.id)
GROUP BY u.email_confirmed_at IS NOT NULL;
ROLLBACK;
SQL
```

若真实schema缺上述列/表，ON_ERROR_STOP使其失败，连接关闭回滚；先取得非敏感列名再修核查命令，不盲改数据库。这里只覆盖会籍引用，不等于全部个人/公会资产；其余user_profiles/认领/家宅等引用按sql单一真源扩充聚合，不能用用户行导出来补。

confirmation_sent_at在密码更新等原生流程可被清理；其为空/非空均不能证明从未/曾经真实验证。以上计数也不能划分全部自动确认账号。自动确认时间区间、导入/管理员创建、匿名/SSO和可用验证审计来源仍由管理员做只读聚合核对；不导出payload/identity_data/密码字段/验证码。无来源证据统一写可信度未知，不给出虚假“已验证数量”。

## 5. 安全回传表与非本轮动作

| 项目 | 回传内容 |
|---|---|
| 目标 | 采样时间、主机非敏感别名、容器/官方tag/digest、是否同一公网Auth |
| 配置 | 上述白名单及UNSET解释，四模板版本/无秘密URL、限流来源与副本数、安全通知开关 |
| 账号 | 聚合计数、历史来源可信度未知/有证据结论、业务关联覆盖范围，不附清单 |
| 现有暴露 | 既有反代配置中recover、otp、magiclink、GET/POST verify及user邮箱/identity变更可达性结论；不发实际恢复/OTP请求探测 |
| 待隔离验证 | current_password、24h边界、secure email change、global/access、限流、通知失败 |
| 供应商 | 操作方已知套餐/余量/预算结论；不调用需Key接口，不回传供应商含个人信息的截图 |

生产登录/验证码请求、SMTP测试、数据库账号修复、调整反代或Auth配置均不属于上述只读命令。即使获取了事实，本次也不apply或执行这些动作。
