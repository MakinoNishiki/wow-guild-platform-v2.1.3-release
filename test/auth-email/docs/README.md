# 隔离工具离线测试

```text
test/auth-email/
├── harness.test.cjs   真实loopback SMTP/HTTP：内存捕获、真实域拒绝、模板路径白名单
├── stack_test.py      隔离配置及真实Bash/Docker参数边界：拒绝生产、清除libpq继承环境
└── docs/README.md     本说明
```

不连接真实Auth、不读取.env/用户。harness在已确认边界上测试真实本地协议，不Mock原生Auth；stack_test不调用Docker。原生HTTP合同在scripts/auth-email/contracts.cjs，必须另一台Docker主机运行后才能记通过。离线测试与原生合同、真实SMTP/收件验收分别报告。

首次原生运行后harness新增两项合成HTTP边界测试：执行真实base编排验证400/current_password_invalid能继续到正确更新步骤；诊断仅含路径/status/已知错误码，query/body/凭证均不输出。这部分使用替身响应核对工具，不能称原生Auth已验证；同机真实运行以evidence最新回传为准，不再要求另一台主机。

同机v2：stack_test共16个测试方法；Docker/进程组/互斥生命周期为受控边界替身，真实Linux flock、容器限制、信号及原生Auth尚未运行。包括默认拒绝/精确同机选择、资源下限、640MiB/1CPU/禁额外swap、check零创建、失败/中断清理、改写配置拒绝、已有镜像ID复用与有界客户端回收。
# 2026-12-06 网站增量验证

config.test.cjs（3）、service.test.cjs（9）、cloud.test.cjs（7）、templates.test.cjs（2）：21个网站公开接口测试；incremental_test.py（2）：新增原生入口的profile/调度/失败清理替身。完整Node项目218/218；原生323复用，不重跑。本轮Chrome34项使用真实主站及当前SDK，但HTTP Auth为合成替身，脚本在scripts/auth-email/fixtures/website*.cjs，不能称原生RLS/SMTP通过。

目录每层不超过8项，新增文件均小型源码。测试服务放scripts/fixtures避免node --test将监听程序误收为测试；.env显式跳过，合成配置，不接生产。新增incremental.py/cjs原生时间/限速合同尚未执行，未勾选；精确边界/IP信任/REST-RLS-RPC/真实SMTP另验。
