# password-credential-management 主规格索引

```text
password-credential-management/
├── spec.md         原生原密码/按需reauth、recovery隔离、全局退出与原始入口
└── docs/README.md  规格来源、职责与维护边界
```

来源：REQ-227于2026-12-07正式归档；[归档任务](../../../changes/archive/2026-12-07-integrate-auth-email/tasks.md)27/27为验收处置完成，不表示维护观察实测通过。与其他两项认证能力共同约束方案A，独立公共REST邮件仍由email-delivery约束。

G1必要原生审计有限例外与O1–O5维护移交见[最终验收报告](../../../../docs/REQ-227-最终集成与上线技术验收.md)。不扩大秘密保护例外，不在本规格保存真实账号或生产配置。后续行为变更仍须新Change，不改写历史验收证据。
