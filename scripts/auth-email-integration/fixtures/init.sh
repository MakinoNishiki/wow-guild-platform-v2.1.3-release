#!/bin/sh
set -eu
# 只由本轮全新Postgres entrypoint运行；原10-auth.sh已经创建auth schema。
psql -X -v ON_ERROR_STOP=1 --username postgres --dbname postgres <<EOSQL
CREATE ROLE anon NOLOGIN NOINHERIT;
CREATE ROLE authenticated NOLOGIN NOINHERIT;
CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD '${POSTGRES_PASSWORD}';
GRANT anon, authenticated, service_role TO authenticator;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
-- auth.uid由原生Auth首次迁移创建；PostgREST兼容体在迁移成功后的setup.sql处理。
EOSQL
