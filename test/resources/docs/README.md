# 资源后台测试

```text
test/resources/
├── access.test.cjs    可信身份、无公会访问与撤权
├── admin.test.cjs     回环HTTP鉴权、公开目录与二进制路由边界
├── business.test.cjs  替换/解绑、失败保留最后验证版本
├── catalog.test.cjs   稳定键、槽位、参数与公开投影
├── formats.test.cjs   GLB外链、空网格、越界和截断拒绝
├── releases.test.cjs  文件准备、草稿代次、过期基准及缺文件拒绝回退
├── upload.test.cjs    实际磁盘分片、重启恢复、指纹、空间与暂存边界
├── jobs.test.cjs      处理失败、持久结果、重试与重启幂等
└── docs/README.md     验证命令与边界
```

运行 `node --test`。不访问正式站、不读取个人会话。真实PostgreSQL事务测试为 `node --test scripts/resources/verify-db.cjs`，需独立PGlite工具。浏览器证据见修改报告；单元测试通过不代替浏览器CRUD、目录授权或生产验收。
