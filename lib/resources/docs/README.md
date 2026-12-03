# 资源后台服务边界（REQ-221）

```text
lib/resources/
├── access.cjs       每次核对认证服务当前网站超管身份
├── catalog.cjs      资料/槽位校验、来源解析与公开投影
├── glb.cjs          模型引用、访问器、循环与渲染预算校验
├── storage.cjs      有界分片、SHA校验、不可变文件及安全暂存清理
├── jobs.cjs         持久任务领取、隔离处理、重试与结果登记
├── releases.cjs     文件准备、事务激活、回退验证及引用保护清理
├── routes.cjs       HTTP协议、公开资源、私有预览与任务恢复
└── docs/README.md   本目录契约
```

`requireSuperadmin(req, authenticate)` 返回核验通过的账号；未登录401、非超管403、认证服务异常503。调用者必须注入不缓存角色的认证函数，不能把用户自填元数据或公会权限当作网站超管。

`server.js` 注入认证、数据库和请求体助手。资源表不加入通用数据库代理写白名单。SQL再次核对数据库当前角色，变更共用事务维护锁。页面元数据写入统一经cloudCrud并回读，二进制分片为独立协议。

私有GET admin/state返回草稿/文件及最近50个版本、本人的50个任务，页面30条分页。POST entries/save接受kind/key/data/bindings/expectedRevision；entries/delete只标记删除。uploads创建任务，PUT uploads/:id/chunks/:n只接受4MiB以内二进制，uploads/:id/complete排队；jobs/:id回读，jobs/:id/cancel|retry取消/重试；objects/:sha为鉴权预览，不缓存。

POST releases接受baseRelease/idempotencyKey，返回持久任务，文件准备成功后SQL检查草稿代次并事务激活。rollback先验证目标文件。references只给聚合计数；cleanup最终重查引用并置deleting，磁盘清理后才删记录，阻止并发新绑定。所有保留版本都有对象引用，固定清单永不物理清理。

公开GET /api/resources/catalog只输出已发布资料、绑定和对象；不返回操作者、任务或磁盘路径。目录no-cache+ETag，版本资源immutable，新对象须有已发布绑定才开放。旧20261203-v1按固定清单保留。见[运行与接管](../../../docs/REQ-221-资源后台运行与接管.md)。2026-12-04首次本地实现，默认关闭；未上线。
