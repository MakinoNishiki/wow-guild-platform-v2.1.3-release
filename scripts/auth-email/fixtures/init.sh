#!/bin/sh
set -eu
# ---- 只在新建隔离数据库的官方entrypoint运行，密码是本轮随机合成值 ----
psql -v ON_ERROR_STOP=1 --username postgres --dbname postgres <<EOSQL
CREATE USER supabase_admin LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS;
CREATE USER supabase_auth_admin NOINHERIT CREATEROLE LOGIN NOREPLICATION PASSWORD '${POSTGRES_PASSWORD}';
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
GRANT CREATE ON DATABASE postgres TO supabase_auth_admin;
ALTER USER supabase_auth_admin SET search_path = auth;
EOSQL
