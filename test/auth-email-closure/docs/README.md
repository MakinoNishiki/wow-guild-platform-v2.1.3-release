# REQ-227归档收尾的定点验证

只补真实缺口，不重跑323原生矩阵、SDK集成、完整回归或真实邮件。全部输入均为合成数据；不连接生产、不读真实.env、不安装Go/Docker或依赖，不改已上线业务代码。

```text
test/auth-email-closure/
├── recovery.test.cjs    实际createAuthEmail服务模块的取消/迟到/退出故障验证
├── sdk-wire.test.cjs    固定真实SDK对本机HTTP合成Auth的请求字段合同
├── security.test.cjs    实际网站错误/模板边界及固定Auth源码审计对应检查
├── rollback_test.py     临时本地Git/Node执行的部署与回退算法演练
└── docs/README.md       本目录职责、证据层级与执行边界
```

本轮结果：恢复编排7/7、SDK回环HTTP1/1、模板及错误隐私4/4、回退算法9/9，合计21项。SDK只允许本机唯一origin/路径且拒绝重定向；真实SDK传输不等于再次运行原生Auth。回退安全审查发现继承GIT_*可绕过-C，已清除并重新验证9项。G1原生审计隐私冲突不由这些测试消除。

回退测试使用自有临时source/bare-origin/website三个Git仓库，固定临时路径和无网络origin。真实执行fetch/快进/Node语法失败/reset旧版本，容器重启与健康检查为明确替身。验证预检失败、同版本不重启、脏源码或被跟踪.env拒绝、正常更新、语法/重启/后健康失败回退、回退健康失败不得报成功；合成.env与Auth配置文件不被Git代码回退覆盖。所有递归清理前检查绝对目标为自有临时根，不触及项目或服务器。

该演练对应人工已审阅生产脚本的算法摘要，**不是直接执行生产脚本**，也不证明生产卷/进程/Caddy/Supabase整体回退已演练。剩余现场事项必须另行明确处置，不通过测试数量冒充原生或生产证据。

```powershell
python -B -m unittest discover -s test/auth-email-closure -p rollback_test.py
node --test test/auth-email-closure/recovery.test.cjs test/auth-email-closure/security.test.cjs test/auth-email-closure/sdk-wire.test.cjs
```

如发现已上线逻辑缺陷，先报告严重程度与影响，不自行修改业务模块。规格映射、来源、实际结果及待裁定事项统一登记现有REQ-227最终验收报告和tasks，目录不另建业务实现。
