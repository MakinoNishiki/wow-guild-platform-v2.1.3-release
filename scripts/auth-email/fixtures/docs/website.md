# 主站接入夹具

```text
fixtures/
├── init.sh         独立原生 DB 初始化（既有）
├── website.cjs     本机主站、真实 vendored SDK、合成 HTTP Auth 替身
├── website-browser.cjs playwright-cli 驱动实际注册/改密/恢复页面
├── website-security-browser.cjs 旧会话、退出重试、多标签及A/B恢复
├── website-edges-browser.cjs 编辑/刷新、错误与两档桌面边界
├── incremental.py/cjs 新增原生边界运行入口（尚未执行）
└── docs/           README.md（原生边界）、website.md（本说明）
```

只绑定 127.0.0.1:18228/18229，不加载 .env，拒绝非本机网络。内存账户仅 example.test，固定测试码 012345，不是真实 OTP。适配器只在测试进程替换 HTTPS 到本机 HTTP；生产 server 不降级 HTTPS。无真实 SMTP/数据库，不证明原生授权或真实投递。Ctrl+C 关闭两个监听，重启清空合成状态；禁止部署本夹具。
