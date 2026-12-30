'use strict';

// 仅供隔离测试和本机预览，PGlite 依赖由仓库外提供。永不连接站点数据库。
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

async function createUpdateDb({db, dataDir, adminId = randomUUID(), root = path.resolve(__dirname, '../..'), through = 81} = {}) {
  if (!db) {
    const {PGlite} = require(process.env.WB_PGLITE_PATH || '@electric-sql/pglite');
    db = new PGlite(dataDir);
  }
  await db.exec(`
    DO $$ DECLARE r text; BEGIN
      FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = r) THEN
          EXECUTE format('CREATE ROLE %I', r);
        END IF;
      END LOOP;
    END $$;
    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY, raw_app_meta_data jsonb NOT NULL);
  `);
  await db.query("INSERT INTO auth.users (id,raw_app_meta_data) VALUES($1,'{\"role\":\"superadmin\"}') " +
    "ON CONFLICT (id) DO UPDATE SET raw_app_meta_data = excluded.raw_app_meta_data", [adminId]);
  const migrate = async (last = 81) => {
    for (const file of ['77_req245_updates.sql','78_req245_update_art.sql','79_req245_urgent_until.sql','81_req245_display_window.sql']) {
      if (parseInt(file,10) <= last) await db.exec(await readFile(path.join(root, 'sql', file), 'utf8'));
    }
  };
  await migrate(through);

  async function write(method, endpoint, params = {}) {
    if (method !== 'POST') throw Error('本机公告库只支持 RPC');
    let sql, values;
    if (endpoint === '/rest/v1/rpc/portal_update_command') {
      sql = 'SELECT public.portal_update_command($1::uuid, $2::text, $3::jsonb) AS result';
      values = [params.p_actor, params.p_action, JSON.stringify(params.p_input)];
    } else if (endpoint === '/rest/v1/rpc/portal_updates_lead') {
      sql = 'SELECT public.portal_updates_lead() AS result';
      values = [];
    } else if (endpoint === '/rest/v1/rpc/portal_updates_active') {
      sql = 'SELECT public.portal_updates_active() AS result';
      values = [];
    } else if (endpoint === '/rest/v1/rpc/portal_updates_public') {
      sql = 'SELECT public.portal_updates_public() AS result';
      values = [];
    } else throw Error('本机公告库不支持此接口');
    try {
      const result = await db.transaction(async tx => {
        await tx.exec('SET LOCAL ROLE service_role');
        return tx.query(sql, values);
      });
      return {status: 200, body: result.rows[0].result};
    } catch (err) {
      return {status: 400, body: {message: err.message}};
    }
  }
  const get = async () => { throw Error('本机公告库只支持 RPC'); };
  return {db, adminId, get, write, migrate, close: () => db.close()};
}

module.exports = {createUpdateDb};
