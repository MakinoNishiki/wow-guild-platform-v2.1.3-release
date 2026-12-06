# 网站原生邮箱认证

```text
js/auth-email/
├── service.js       注入 SDK 的状态编排；隔离注册/恢复及最终密码更新
├── view.js          现有表单委托、中文状态、倒计时和两阶段退出重试
└── docs/README.md   本说明
```

CloudSync 持有主 SDK 和业务上下文；service 只使用原生 Auth API，临时客户端不持久化，不生成 OTP。网站 view 负责现有表单、反馈和倒计时；服务端开关默认关闭。恢复 JWT 是普通 authenticated 权限，内存隔离不构成 RLS/服务端权限缩减。

最终集成裁定：CloudSync注入canCoordinate，缺少WebLocks时新增邮箱认证操作在请求前明确拒绝；不回退至旧版无原密码改密流程，已有密码登录保留。真实浏览器已复现无锁跨标签迟到注册覆盖，拒绝方案避免再造锁算法；服务层默认能力供单上下文隔离合同使用。见[最终验收](../../../docs/REQ-227-最终集成与上线技术验收.md)。
