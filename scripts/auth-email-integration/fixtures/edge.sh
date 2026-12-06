#!/bin/sh
set -eu
# 本轮本地CA；只复制公共根，不输出或导出CA私钥。
caddy run --config /integration/Caddyfile --adapter caddyfile &
edge_pid=$!
trap 'kill "$edge_pid" 2>/dev/null || true; wait "$edge_pid" || true' TERM INT HUP
attempt=0
while [ ! -s /data/caddy/pki/authorities/local/root.crt ]; do
  kill -0 "$edge_pid"
  attempt=$((attempt + 1))
  [ "$attempt" -lt 60 ] || exit 1
  sleep 1
done
cp /data/caddy/pki/authorities/local/root.crt /state/test-ca.pem
chmod 644 /state/test-ca.pem
wait "$edge_pid"
