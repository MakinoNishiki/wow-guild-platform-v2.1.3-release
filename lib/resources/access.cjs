'use strict';

// ---- 资源后台：按请求核验网站身份，不继承公会角色或旧会话缓存 ----
function fail(status, message) {
  return Object.assign(new Error(message), {status});
}

async function requireSuperadmin(req, authenticate) {
  const header = req.headers?.authorization;
  const token = typeof header === 'string' && header.length <= 16384
    ? /^Bearer ([A-Za-z0-9._~-]+)$/i.exec(header)?.[1] : null;
  if (!token) throw fail(401, '请登录后管理资源');
  let actor;
  try {
    // authenticate 必须调用认证服务当前用户接口，不能注入带旧角色的缓存查询。
    actor = await authenticate(token);
  } catch {
    throw fail(503, '暂时无法核验账号权限，请稍后重试');
  }
  if (!actor?.id) throw fail(401, '登录状态已失效，请重新登录');
  if (actor.app_metadata?.role !== 'superadmin') throw fail(403, '仅网站超管可管理资源');
  return actor;
}

module.exports = {requireSuperadmin, fail};
