# 邮件离线测试

```text
test/email/
├── helpers.cjs          合成邮件和网络边界替身
├── service.test.cjs     配置、校验、结果与安全日志
├── transport.test.cjs   Provider错误、生命周期与截止
├── cli.test.cjs         独立命令安全门槛及离线示例
├── isolation.test.cjs   主站静态/配置与邮件隔离
└── docs/README.md       本测试边界说明
```

运行 `node --test test/email/*.test.cjs`，随后 `npm test`。只替换外部网络边界，校验/编排/错误处理运行真实模块。默认不读真实.env、不连接Resend或数据库；真实发信不在自动测试内。新增文件/目录均为轻量测试及说明。
