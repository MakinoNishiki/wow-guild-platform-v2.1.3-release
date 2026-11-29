'use strict';

// Read-only WCL export for the local tank planner. Pass public report codes or links.
// node --env-file=.env scripts/req219-wcl-tank-events.cjs --out samples.json REPORT [REPORT ...]
const fs = require('node:fs/promises');
const { codeFrom, readReport } = require('../lib/wclTankEvents.cjs');
const endpoint = 'https://www.warcraftlogs.com';
async function request(url, headers, body) {
  const response = await fetch(endpoint + url, {
    method: 'POST', headers, body, signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw Error('WCL 请求失败，状态码 ' + response.status);
  return response.json();
}
async function queryClient() {
  const { WCL_CLIENT_ID: id, WCL_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) throw Error('缺少现有 WCL 服务端配置。');
  const token = await request('/oauth/token', {
    Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
    'Content-Type': 'application/x-www-form-urlencoded',
  }, 'grant_type=client_credentials');
  if (!token.access_token) throw Error('WCL 授权失败。');
  return async (code, fields) => {
    const result = await request('/api/v2/client', {
      Authorization: 'Bearer ' + token.access_token, 'Content-Type': 'application/json',
    }, JSON.stringify({ query: 'query($code:String!){reportData{report(code:$code){' + fields + '}}}', variables: { code } }));
    if (result.errors?.length || !result.data?.reportData?.report) {
      throw Error('WCL 未返回完整的公开报告 ' + code + '。' + (result.errors?.[0]?.message || ''));
    }
    return result.data.reportData.report;
  };
}
async function main(args) {
  const reports = [], options = {};
  for (let i = 0; i < args.length; i++) {
    if (['--out', '--verified-build'].includes(args[i])) {
      const key = args[i], value = args[++i];
      if (!value || value.startsWith('--')) throw Error(key + ' 缺少值。');
      options[key] = value;
    } else reports.push(codeFrom(args[i]));
  }
  if (!reports.length || !options['--out']) throw Error('需要 --out 新文件.json 和至少一份 WCL 报告。');
  const patch = options['--verified-build'] || '';
  if (patch && !/^\d+\.\d+\.\d+\.\d+$/.test(patch)) throw Error('请填写核实过的完整客户端版本号。');
  const query = await queryClient(), fights = [];
  for (const code of new Set(reports)) fights.push(...await readReport(query, code, patch));
  if (!fights.length) throw Error('这些报告里没有含蛇母之怒、且能对应坦克的史诗乌拉特克战斗。');
  await fs.writeFile(options['--out'], JSON.stringify({ format: 'wb-tank-events/1', fights }), { flag: 'wx' });
  console.log('已导出去名后的 ' + fights.length + ' 场战斗。');
}
if (require.main === module) main(process.argv.slice(2)).catch((error) => {
  console.error(error.code === 'EEXIST' ? '输出文件已存在，请另选文件名。' : error.message);
  process.exitCode = 1;
});
module.exports = { codeFrom, readReport, queryClient };
