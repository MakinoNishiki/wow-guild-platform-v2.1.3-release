'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = token => ({headers: token ? {authorization:'Bearer '+token} : {}});

test('资源管理：未登录先拒绝，不查询账号或依赖公会', async () => {
  const {requireSuperadmin}=require('../../lib/resources/access.cjs');
  await assert.rejects(requireSuperadmin(request(),()=>{throw Error('不应查询');}),{status:401});
});
test('资源管理：用户可编辑元数据和公会会长不能授予网站超管', async () => {
  const {requireSuperadmin}=require('../../lib/resources/access.cjs');
  for(const actor of [{id:'user',user_metadata:{role:'superadmin'}},{id:'owner',role:'owner',app_metadata:{}}]) {
    await assert.rejects(requireSuperadmin(request('opaque-session'),async()=>actor),{status:403});
  }
});
test('资源管理：可信超管无公会也能通过', async () => {
  const {requireSuperadmin}=require('../../lib/resources/access.cjs');
  const actor={id:'admin',app_metadata:{role:'superadmin'}};
  assert.equal(await requireSuperadmin(request('opaque-session'),async token=>{assert.equal(token,'opaque-session');return actor;}),actor);
});
test('资源管理：每次查询可信身份，撤销超管权限即时拒绝', async () => {
  const {requireSuperadmin}=require('../../lib/resources/access.cjs');
  let calls=0;
  const auth=async()=>({id:'admin',app_metadata:{role:++calls===1?'superadmin':'member'}});
  await requireSuperadmin(request('same-session'),auth);
  await assert.rejects(requireSuperadmin(request('same-session'),auth),{status:403});
  assert.equal(calls,2);
});
test('资源管理：认证失败关闭权限且不暴露上游错误', async () => {
  const {requireSuperadmin}=require('../../lib/resources/access.cjs');
  await assert.rejects(requireSuperadmin(request('opaque-session'),async()=>{throw Error('private upstream detail');}),error=>error.status===503&&!error.message.includes('private'));
  await assert.rejects(requireSuperadmin(request('expired'),async()=>null),{status:401});
});
