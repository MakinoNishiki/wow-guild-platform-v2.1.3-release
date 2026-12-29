'use strict';

const {requireSuperadmin, fail} = require('../resources/access.cjs');
const {UUID} = require('../resources/storage.cjs');
const {hasArt} = require('../../js/updates.js');

const publicPath = '/api/updates';
const adminPath = '/api/portal/admin/updates';
const uuid = id => typeof id === 'string' && UUID.test(id);
const text = (value, max) => typeof value === 'string' && value.trim().length > 0 &&
  value.trim().length <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\ud800-\udfff]/u.test(value);
const key = id => text(id, 160) && !/[\t\n\r]/.test(id) && id === id.trim();

async function rpc(write, name, params) {
  const result = await write('POST', '/rest/v1/rpc/' + name, params);
  if (result.status >= 200 && result.status < 300) return result.body;
  switch (result.body?.message) {
    case 'UPDATE_FORBIDDEN': throw fail(403, '仅网站超管可管理公告');
    case 'UPDATE_CONFLICT': throw fail(409, '公告状态或内容已变更，请刷新后再操作');
    case 'UPDATE_TIME': throw fail(400, '预约时间须晚于当前时间');
    case 'UPDATE_URGENT_UNTIL': throw fail(400, '展示截止时间须晚于当前时间和发布时间');
    case 'UPDATE_INVALID': throw fail(400, '请核对公告内容和发布设置');
    case 'UPDATE_NOT_FOUND': throw fail(404, '公告已删除或不存在');
    default: throw fail(503, '管家更新暂时不可用，请稍后重试');
  }
}

// 每个请求独立校验跳转，避免撤稿后沿用旧地址。单个目标暂时不可用时保留公告正文。
function targetLookup(resolveTarget) {
  const resolve = resolveTarget.scoped?.() || resolveTarget;
  const cache = new Map();
  async function lookup(id) {
    const page = await resolve(id);
    if (!page || page.id !== id || typeof page.href !== 'string' ||
        !/^\/(?!\/)/.test(page.href) || /[\\\x00-\x1f\x7f]/.test(page.href)) return null;
    const {name, tag, label, href} = page;
    return {id, name, tag, label, href};
  }
  return id => {
    if (!key(id)) return null;
    if (!cache.has(id)) cache.set(id, lookup(id));
    return cache.get(id);
  };
}

async function commandInput(input, lookup, validRef) {
  if (!input || !['save','publish','schedule','cancel','withdraw','delete'].includes(input.action) ||
      !uuid(input.id) || !uuid(input.requestId) || !Number.isSafeInteger(input.expectedRevision) ||
      input.expectedRevision < 0 || input.expectedRevision >= 2147483647) {
    throw fail(400, '公告编号、操作或修订号不正确');
  }
  const command = {requestId: input.requestId, id: input.id, expectedRevision: input.expectedRevision};
  if (['cancel','withdraw','delete'].includes(input.action)) return command;
  const {title, body, level, art, target = '', refs = [], action, at} = input;
  if (!text(title, 40) || /[\n\r\t]/.test(title)) throw fail(400, '请填写公告标题，最多 40 字');
  if (!text(body, 180)) throw fail(400, '请填写玩家说明，最多 180 字');
  if (!['B','A','S'].includes(level) || !hasArt(art)) throw fail(400, '请选择提醒范围和配图');
  if (action === 'schedule') {
    if (!Number.isSafeInteger(at) || at <= 0 || at > 253402300799999) throw fail(400, '请填写有效的预约时间');
    command.at = at;
  }
  if (Object.hasOwn(input,'urgentUntil')) {
    const {urgentUntil} = input;
    if (level !== 'S' || !Number.isSafeInteger(urgentUntil) || urgentUntil <= 0 || urgentUntil > 253402271999999)
      throw fail(400,'只有紧急公告可设置有效的展示截止时间');
    if (action === 'schedule' && urgentUntil <= at) throw fail(400,'展示截止时间须晚于预约发布时间');
    // RPC checks the database clock after receipt replay, so a successful retry stays idempotent.
    command.urgentUntil = urgentUntil;
  }
  if (!Array.isArray(refs) || refs.length > 5 || new Set(refs).size !== refs.length ||
      !refs.every(id => key(id) && validRef(id))) throw fail(400, '请选择最多 5 条不同的有效更新日志');
  if (!(action === 'save' && target === '') && !(await lookup(target))) throw fail(400, '请选择有效的跳转入口');
  return {...command, title: title.trim(), body: body.trim(), level, art, target, refs};
}

async function project(snapshot, admin, lookup) {
  const {now, rows} = snapshot;
  if (!Number.isSafeInteger(now) || !Array.isArray(rows)) throw fail(503, '公告读取失败，请稍后重试');
  const visible = admin ? rows : rows.filter(row => row.state === 'live' && row.at > 0 && row.at <= now);
  return {now, rows: await Promise.all(visible.map(async row => {
    const {id, revision, title, body, level, art, target, refs, state, at} = row;
    let page = null;
    try { page = await lookup(target); } catch { /* 暂不提供失效跳转 */ }
    const item = {id, revision, title, body, level, art, target, refs, state, at, page};
    if (level === 'S' && Number.isSafeInteger(row.urgentUntil) && row.urgentUntil > at) item.urgentUntil = row.urgentUntil;
    return item;
  }))};
}

function createUpdateRoutes({auth, write, body, resolveTarget, validRef}) {
  return async function handleUpdates(req, res, cors, pathname) {
    if (pathname !== publicPath && pathname !== adminPath) return false;
    function json(status, value) {
      res.writeHead(status, {...cors, 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store'});
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(value));
      return true;
    }
    try {
      const admin = pathname === adminPath;
      const read = req.method === 'GET' || req.method === 'HEAD';
      if (!read && !(admin && req.method === 'POST')) throw fail(405, '请求方式不正确');
      const actor = admin ? await requireSuperadmin(req, auth) : null;
      const lookup = targetLookup(resolveTarget);
      let snapshot;
      if (admin) {
        let action = 'state', params = {};
        if (!read) {
          const raw = await body(req);
          if (Buffer.byteLength(raw) > 16384) throw fail(413, '公告内容过长');
          let input;
          try { input = JSON.parse(raw); } catch { throw fail(400, '请求格式错误'); }
          params = await commandInput(input, lookup, validRef);
          action = input.action;
        }
        snapshot = await rpc(write, 'portal_update_command', {p_actor: actor.id, p_action: action, p_input: params});
      } else {
        if (new URL(req.url,'http://localhost').searchParams.get('lead')==='1')
          return json(200,await rpc(write,'portal_updates_lead',{}));
        snapshot = await rpc(write, 'portal_updates_public', {});
      }
      return json(200, await project(snapshot, admin, lookup));
    } catch (error) {
      if (res.headersSent) return true;
      if (error.status === 401) return json(401, {message:'请登录后管理公告'});
      if (error.status === 403) return json(403, {message:'仅网站超管可管理公告'});
      if (error.statusCode === 413 || error.status === 413) return json(413, {message:'公告内容过长'});
      if ([400,404,405,409].includes(error.status)) return json(error.status, {message:error.message});
      return json(503, {message:'管家更新暂时不可用，请稍后重试'});
    }
  };
}

module.exports = {createUpdateRoutes};
