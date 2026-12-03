# 图标缓存验证（REQ-222）

`test/item-icons.test.cjs` 以真实本机 HTTP 请求验证缓存接口；上游注入受控 JPEG/故障响应，不连接生产数据库。覆盖同域前端 URL、并发去重、HTTP 缓存、HEAD/ETag、白名单、负缓存、超限/超时、内存限制及匿名预热。

`test/static-resources.test.cjs` 继续验证 REQ-220 的原件恢复和提交门禁，两者职责不同。真实 Chrome 的网络性能证据保存在已有忽略目录 `backup/icon-perf-20261203/`，不把临时下载图片写回资源仓库。
