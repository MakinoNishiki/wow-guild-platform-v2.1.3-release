#!/bin/sh
# ---- 生产只读：仅用户已确认的VM-4-5-ubuntu，绝不读取秘密变量 ----
set -eu
[ "$(hostname)" = "VM-4-5-ubuntu" ] || { printf '%s\n' TARGET_HOST_MISMATCH; exit 1; }
audit_context=$(command docker context show)
audit_endpoint=$(command docker context inspect "$audit_context" --format '{{.Endpoints.docker.Host}}')
case "$audit_endpoint" in unix://*) ;; *) printf '%s\n' NONLOCAL_DOCKER_REFUSED; exit 1 ;; esac
docker() { command docker --context "$audit_context" "$@"; }

hostname
date -u '+%Y-%m-%dT%H:%M:%SZ'
docker ps --format '{{.Names}}\t{{.Image}}\t{{.Status}}'

auth_container=supabase-auth
db_container=supabase-db
auth_image_id=$(docker inspect --format '{{.Image}}' "$auth_container")
docker inspect --format 'declared_image={{.Config.Image}}' "$auth_container"
docker inspect --format 'image_id={{.Image}} status={{.State.Status}}' "$auth_container"
docker image inspect --format '{{json .RepoDigests}}' "$auth_image_id"
docker inspect --format 'image={{.Config.Image}} status={{.State.Status}}' "$db_container"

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

python3 - "$audit_context" <<'PY'
import json, re, subprocess, urllib.request, ipaddress, sys
name = "supabase-auth"  # 实际容器不同，先替换
try:
    raw = subprocess.check_output([
        "docker", "--context", sys.argv[1], "inspect", "--format",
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
