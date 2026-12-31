'use strict';

const fs = require('node:fs');
const {requireSuperadmin, fail} = require('../resources/access.cjs');
const {createStorage, UUID} = require('../resources/storage.cjs');
const {createPortalImages,isPortalImageUpload} = require('./images.cjs');

const modules = ['trial', 'fonts', 'planner', 'review', 'drops', 'token', 'news', 'wishlist', 'ranks', 'collection', 'keystone'];
const imagePath = /^(?:\/trial\/(?:road\.png|scene-[1-6]\.webp)|\/api\/portal\/media\/[a-f0-9]{64})$/;
const site = 'https://wow.ddctl.com';

function destination(raw) {
  if (typeof raw !== 'string' || !raw || raw.length > 2048 || /[\\\x00-\x1f\x7f]/.test(raw) ||
      (!/^\/(?!\/)/.test(raw) && !/^https:\/\/[^/]/i.test(raw))) {
    throw fail(400, '请填写站内路径或 HTTPS 链接');
  }
  let url;
  try { url = new URL(raw, site); } catch { throw fail(400, '跳转链接格式无效'); }
  if (url.username || url.password || url.protocol !== 'https:') throw fail(400, '请使用无账号凭据的 HTTPS 链接');
  if (url.origin !== site) return url.href;
  const relative = url.pathname + url.search + url.hash;
  if (relative.startsWith('//')) throw fail(400, '站内路径格式无效');
  return relative;
}

function commandInput(input) {
  if (!input || typeof input !== 'object' || !UUID.test(input.requestId || '') ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 || input.expectedRevision > 2147483647) {
    throw fail(400, '无效操作编号或修订号，请刷新后重试');
  }
  const common = {requestId: input.requestId, expectedRevision: input.expectedRevision};
  if (input.action === 'order') {
    const order = input.order;
    if (!Array.isArray(order) || order.length !== 3 || ![0,1,2].every(slot => order.includes(slot))) throw fail(400, '三个资源位须各出现一次');
    return {...common, order};
  }
  if (input.action === 'modules') {
    const cards = input.modules;
    if (!Array.isArray(cards) || cards.length < 2 || cards.length > 8 ||
        new Set(cards).size !== cards.length || !cards.every(card => modules.includes(card))) throw fail(400, '请选择 2 到 8 张不同的功能卡');
    return {...common, modules: cards};
  }
  if (!['save','publish','withdraw','delete'].includes(input.action) || !UUID.test(input.id || '')) throw fail(400, '活动或操作无效');
  common.id = input.id;
  if (input.action !== 'save') return common;
  const draft = input.draft;
  if (!draft || typeof draft.name !== 'string' || !draft.name.trim() || draft.name.trim().length > 100 ||
      ![0,1,2].includes(draft.slot) || !['商务合作','自营推荐'].includes(draft.kind) || !imagePath.test(draft.img || '')) {
    throw fail(400, '请核对活动名称、位置、类型与图片');
  }
  if (!Number.isSafeInteger(draft.start) || !Number.isSafeInteger(draft.end) || draft.start < 0 ||
      draft.start >= draft.end || draft.end > 253402300799999) throw fail(400, '结束时间须晚于开始时间');
  const note = draft.note ?? '';
  if (typeof note !== 'string' || note.length > 500) throw fail(400, '备注最多 500 字');
  return {...common, draft: {name: draft.name.trim(), slot: draft.slot, target: destination(draft.target),
    kind: draft.kind, img: draft.img, start: draft.start, end: draft.end, note}};
}

function createPortalRoutes({auth, get, write, body, monthlyDir, root = '', legacyRoot = '', minFree}) {
  const storage = root ? createStorage({root, legacyRoot, minFree}) : null;
  async function rpc(name, params) {
    const result = await write('POST', '/rest/v1/rpc/' + name, params);
    if (result.status >= 200 && result.status < 300) return result.body;
    const message = result.body?.message || '';
    if (message.includes('PORTAL_FORBIDDEN') || message.includes('RESOURCE_FORBIDDEN')) throw fail(403, '仅网站超管可管理首页');
    if (message.includes('PORTAL_CONFLICT')) throw fail(409, '配置已更新，请刷新后再操作');
    if (message.includes('PORTAL_IMAGE')) throw fail(400, '请选择已校验的图片');
    if (message.includes('PORTAL_INVALID')) throw fail(400, '配置参数无效');
    if (message.includes('PORTAL_NOT_FOUND')) throw fail(404, '活动已删除或不存在');
    throw fail(503, '首页运营配置暂时不可用，请稍后重试');
  }
  const images = createPortalImages({get, storage, rpc});
  return async function handlePortal(req, res, cors, pathname) {
    if (!pathname.startsWith('/api/portal/')) return false;
    const read = req.method === 'GET' || req.method === 'HEAD';
    function json(status, value) {
      res.writeHead(status, {...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'});
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(value));
      return true;
    }
    async function stream(object, privatePreview) {
      if (!storage) throw fail(503, '资源目录未就绪');
      const file = storage.objectPath(object), stat = await fs.promises.stat(file);
      res.writeHead(200, {...cors, 'Content-Type': object.mime, 'Content-Length': stat.size,
        'Cache-Control': privatePreview ? 'private, no-store' : 'no-cache', 'X-Content-Type-Options': 'nosniff'});
      if (req.method === 'HEAD') res.end();
      else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
      return true;
    }
    try {
      if (pathname === '/api/portal/home' && read) return json(200, await rpc('portal_home', {}));
      const asset = /^\/api\/portal\/media\/([a-f0-9]{64})$/.exec(pathname);
      if (asset && read) {
        const object = await rpc('portal_media', {p_id: asset[1]});
        if (!object) throw fail(404, '资源不存在');
        return await stream(object, false);
      }
      if (!pathname.startsWith('/api/portal/admin/')) throw fail(404, '未找到首页接口');
      const actor = await requireSuperadmin(req, auth);
      if (pathname === '/api/portal/admin/images' || pathname.startsWith('/api/portal/admin/images/')) {
        return await images.handle(req,pathname,actor,json,stream);
      }
      if (read && pathname === '/api/portal/admin/shop') {
        return json(200,require('../trading-post/monthly-status.cjs').adminStatus(monthlyDir));
      }
      if (read && pathname === '/api/portal/admin/state') {
        return json(200, await rpc('portal_command', {p_actor: actor.id, p_action: 'state', p_input: {}}));
      }
      if (req.method !== 'POST' || pathname !== '/api/portal/admin/command') throw fail(405, '请求方式不正确');
      const input = JSON.parse(await body(req));
      const params = commandInput(input);
      return json(200, await rpc('portal_command', {p_actor: actor.id, p_action: input.action, p_input: params}));
    } catch (error) {
      if (res.headersSent) return true;
      return json(error.status || (error instanceof SyntaxError ? 400 : 503),
        {message: error.status ? error.message : error instanceof SyntaxError ? '请求格式错误' : '请求未完成，请稍后重试'});
    }
  };
}

module.exports = {createPortalRoutes,isPortalImageUpload};
