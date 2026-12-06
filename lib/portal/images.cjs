'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const {Transform} = require('node:stream');
const {pipeline} = require('node:stream/promises');
const {fail} = require('../resources/access.cjs');
const {isolatedInspect} = require('../../scripts/resources/worker.cjs');

const maxBytes = 32 * 1024 * 1024;
const imagePath = /^\/api\/portal\/admin\/images\/([a-f0-9]{64})$/;
function isPortalImageUpload(req) {
  return req.method === 'POST' && imagePath.test((req.url || '').split('?')[0]);
}

function imageSummary(row) {
  return {id:row.id,kind:row.kind,mime:row.mime,status:row.status,bytes:row.bytes,
    metadata:{name:row.metadata?.name || '',width:row.metadata?.width,height:row.metadata?.height}};
}

function createPortalImages({get, storage, rpc, inspect = isolatedInspect}) {
  const active = new Map();

  async function rows(params) {
    const result = await get('/rest/v1/resource_objects?' + new URLSearchParams({
      kind:'eq.image', status:'eq.ready', mime:'eq.image/png', ...params
    }));
    if (result.status !== 200 || !Array.isArray(result.body)) throw fail(503, '读取图片素材失败');
    return result.body;
  }
  async function upload(req, actor, hash) {
    if (!storage) throw fail(503, '首页素材存储未配置');
    if ((req.headers['content-type'] || '').split(';')[0].toLowerCase() !== 'image/png') throw fail(415, '请上传已转换的 PNG 图片');
    const declared = req.headers['content-length'];
    if (declared !== undefined && (!/^\d+$/.test(declared) || +declared > maxBytes || +declared < 1)) throw fail(413, '图片须小于等于 32 MiB');
    if (active.size >= 4 || active.has(actor.id)) throw fail(429, '请等待正在校验的图片完成，再上传下一张');
    const job = randomUUID();
    active.set(actor.id, job);
    try {
      const input = {kind:'image', bytes: declared ? +declared : maxBytes, sha256:hash};
      await storage.begin(job,input);
      const stage = path.join(storage.jobDir(job),'assembled'), digest = createHash('sha256');
      let bytes = 0;
      const limit = new Transform({transform(chunk, encoding, done) {
        bytes += chunk.length;
        if (bytes > maxBytes) return done(fail(413,'图片须小于等于 32 MiB'));
        digest.update(chunk);
        done(null,chunk);
      }});
      await pipeline(req,limit,fs.createWriteStream(stage,{flags:'wx',mode:0o600}),{signal:AbortSignal.timeout(120000)});
      if (!bytes || (declared && +declared !== bytes) || digest.digest('hex') !== hash) throw fail(400,'图片内容或指纹不完整，请重新选择文件');
      // Identical bytes from a previous upload can be reused. A new object must pass the existing isolated PNG decoder.
      const existing = await rows({id:'eq.'+hash,select:'*',limit:'1'});
      if (existing.length && existing[0].bytes === bytes) {
        try {
          const stored = await fs.promises.stat(storage.objectPath(existing[0]));
          if (stored.isFile() && stored.size === bytes) return imageSummary(existing[0]);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      const description = await inspect(stage,'image','简中');
      const {width,height} = description.metadata || {};
      if (description.mime !== 'image/png' || !Number.isInteger(width) || !Number.isInteger(height) ||
          width < 1 || height < 1 || width*height > 40000000) throw fail(400, '图片解码或尺寸校验失败');
      const object = await storage.accept(stage,description,{...input,bytes});
      const saved = await rpc('resource_command',{p_actor:actor.id,p_action:'object',p_input:object});
      if (saved?.status !== 'ready' || saved.kind !== 'image') throw fail(409, '图片仍在处理中，请稍后重试');
      return imageSummary(saved);
    } finally {
      try { await storage.pruneWork(job); } finally { active.delete(actor.id); }
    }
  }
  return {
    async handle(req, pathname, actor, json, stream) {
      if (pathname === '/api/portal/admin/images' && req.method === 'GET') {
        const list = await rows({select:'id,kind,mime,status,bytes,metadata',order:'created_at.desc,id',limit:'250'});
        return json(200,{objects:list.map(imageSummary)});
      }
      const match = imagePath.exec(pathname);
      if (!match) throw fail(404, '未找到素材');
      if (req.method === 'POST') return json(201,await upload(req,actor,match[1]));
      if (!['GET','HEAD'].includes(req.method)) throw fail(405,'请求方式不正确');
      const [object] = await rows({id:'eq.'+match[1],select:'storage_key,mime',limit:'1'});
      if (!object) throw fail(404,'未找到素材');
      return stream(object, true);
    }
  };
}
module.exports = {createPortalImages,isPortalImageUpload};
