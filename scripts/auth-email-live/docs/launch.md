# REQ-227 最终上线清单（生产采集后修订）

本单仅准备；未修改生产/账号、发信、运行SQL、推送或部署。REQ-226已归档，REQ-227保留。运营接受4/7邮件验收和47邮箱归属未知风险，不再隔离补发、不专项核验历史账号、不把风险接受写成通过。

## 当前结论

生产目录/容器/网络/Resend配额事实已补齐，详见[生产事实及整改差异](production.md)。Auth当前自动确认true、SMTP2500、原密码/reauth等未显式设置；固定源码推得默认值不能替代整改后有效回读。已确认8443公网关闭，禁止重开；网站不是Compose管理，不猜docker run参数。

## 你现在只需补两项

1. 运行[production.md中的必要只读事务](production.md)，复用原env -i/本地socket/psql命令，补实际表/列ACL、关键策略、六函数owner/search_path。不重查47账号、不调用函数、不执行迁移。尤其核查guild_members/notifications是否符合SQL59的直连撤权，world_boss_loot是否有客户端权限。生产函数体只在管理员私有环境与仓库审阅，不能仅用名称/现有哈希判安全。
2. 复用docs/DEPLOYMENT.md已记录的/usr/local/sbin/deploy-wow-cn。只补当前脚本环境重载与回滚行为：是否仅restart、网站.env是否被容器注入覆盖、重建是否保留原env-file/挂载/app/网络/127.0.0.1:5100。无需再查找脚本；不要粘贴authorized_keys/私钥或.env。

## 获正式上线授权后的最短顺序

1. **私有备份**：在/opt/supabase执行production.md的umask077+mktemp+cp段，备份Auth Compose/.env、Caddy/Kong及网站.env。目录只在服务器保留，不下载或入Git。
2. **入口维护与可信头**：Caddy对整个api.ddctl.com仅允许运营明确公网出口，其他来源503；覆盖X-Req227-Client-IP、XFF、X-Real-IP为TCP对端，不信客户端头或整个Docker段。该阶段影响全部用户API/登录/refresh，需维护公告。验证所有域名/别名/直访与8443无绕行；保持网站MODE=off。先核对容器Caddyfile实际路径，validate成功后reload，失败不加载。
3. **网站与模板**：按已确认部署脚本发布审核后的明确commit/镜像；AUTH_EMAIL_MODE=off。四份固定URL /auth-email/req227-v1/*.html通过公网及Auth容器HTTPS可达和manifest SHA核对。不能原地改旧版本。无SQL迁移由邮件Change要求；远端门户SQL不得因此自动执行。
4. **Auth配置**：在/opt/supabase/.env私下注入专用SMTP Key，Compose的auth.environment显式映射。差异见production.md和lib/auth-email/docs示例：465隐式TLS、smtp.resend.com/resend、魔兽管家/noreply@ddctl.com；自动确认false、原密码/reauth/成功通知/secure email change=true，6位/600秒/60s，10/h邮件操作桶及OTP/verify=10，专用可信头，manual linking/Hook/CAPTCHA=false。DB/JWT/历史账号不动，JWT仍3600。不开Send Email Hook，不加Kong插件。
5. **仅更新Auth**：

```bash
cd /opt/supabase
docker compose -f docker-compose.yml up -d --no-deps --force-recreate auth
```

仅restart不加载新环境；不重建DB、Kong或整个栈。白名单回读新环境与健康，不输出秘密或完整config/inspect。

6. **网站签核与受控启用**：四APPROVED=true及MODE=production通过现有网站脚本加载。LEGACY_OWNERSHIP仅表示运营风险接受；其他签核需实际入口/会话/SMTP和限流证据。仅在维护IP白名单中进行另批账号/邮箱/窗口/总量的注册、近期/旧会话改密、recovery/global退出联调；不能续用旧7封授权。旧会话无样本记待观察，不修改真实session时间。不再另建隔离栈。关键主链路失败停止，不全量开放。
7. **放行与观察**：受控验收后才撤销来源维护限制，观察429/失败/退信、旧账号登录及原业务关联、跨标签、所有通知。每天上线前及观察期每小时人工检查Resend日/月余量，80/2400预警，不当硬额度或独立通知保留。非必要业务邮件不启用，异常先暂停实际API入口，不靠UI开关止损。Turnstile仅在可信头/限流/入口和值守落地并签核后暂缓。

## 回滚

先将API入口全部503、网站MODE=off；按已确认脚本恢复上一兼容镜像/环境。恢复SMTP/模板但保留确认、最终原密码、reauth安全值，不能盲恢复旧.env中的AUTOCONFIRM=true。Auth仅定点重建，DB不还原、不盲降镜像。密码/已撤销refresh不随回滚恢复，access与Node缓存存在已接受有限残留。回读健康与入口结果，未恢复保持维护并记录。

## 阻断与状态

- **已验证/人工回传**：原生/网站/隔离证据、SMTP基础、4/7及Delivered、服务器清理、生产版本/网络/额度元数据、REQ-226归档。
- **风险接受**：47邮箱归属未知、原生recovery真实权限、24h豁免及access有限残留；不算新增测试通过。
- **上线前必须解决**：实际ACL与六函数定义/权限差异、可信头/入口规则现场验证、网站真实发布脚本与回滚、模板可达/有效环境、额度与值守签核、合并后回归与审查。
- **受控上线待执行**：剩余完整真实邮件三主链路、故障与通知观察；另批授权后完成，未提前勾选。

本轮Git合并、最终回归与独审结果见本单末尾执行记录；没有批准推送/部署。master push会触发现有Deploy工作流，需要发布前控制触发或提交[skip ci]；后者不替代人工授权。

## 本轮合并与最终验证

- 基线master=5e52e3f，本地保存6d09583；origin/master已fetch至138e20c，含9个远端提交。Git传输缺失对象下载失败后，使用官方GitHub公开blob/raw及只读连接器补齐，逐个Git SHA匹配才入对象库，不通过手工覆盖源文件替代merge；私有临时下载文件已移除，未暂存。
- 三处冲突：需求台账/JS更新日志保留双方新增；index保留远端门户CSS与脚本，并恢复Auth service→cloud→view顺序，版本统一20261206.211。cloud/server/CSS自动合并后语法核对，远端门户/SQL/蓝帖均保留；邮件Change归档保留。不切换分支、不force、不reset。
- npm test：242总项，239通过、3跳过、0失败。3项为远端可选PGlite数据库测试（未设置WB_PGLITE_PATH）；本轮不装额外库或执行SQL，不把跳过写成通过。该结果覆盖合并后的代码，不重复旧323原生、真实发信或服务器清理。
- server.js/js/cloud.js/js/app.js语法通过；四模板SHA与manifest一致；OpenSpec全量严格6/6、归档检查1/1通过。最终仅文档与无秘密配置示例调整，无Auth行为新增。
- 独立Spec/安全审查：未发现剩余已证实P1/P2；SQL68同签名正文待核、ACL/生产入口与部署脚本仍为门禁。Standards独审无新增已证实P1/P2，61处入口缓存引用统一.211，原远端脚本全部保留。
- Git本地保存曾被密钥钩子拦截，确认仅三个运行时合成连接串/占位后按现有规则登记精确文件白名单，未no-verify；ZIP、.env、真实Key与依赖缓存不进入提交。现有未跟踪integrate-auth-email.zip原样保留，不擅自删除。

提交标题：任务书#227：合并最新主线并补齐上线整改准备 [skip ci]

【改了什么】保留门户/蓝帖与认证邮件，解决合并冲突，补生产可信头、原生限流/额度和必要ACL核查方案。
【范围】仅本地合并与准备；无生产配置、账号、SQL执行、推送、部署、真实发信或REQ-227归档。
【验证】完整回归239通过/3可选SQL测试跳过/0失败，严格规范6/6与归档1/1；生产门禁及受控联调未伪称通过。

空白检查：相对origin/master的本轮增量检查通过；相对合并前HEAD的暂存检查提示若干远端既有末尾空白/Markdown双空格换行，保留同事原内容，不为本轮整理重写无关文件。

本轮最终Git结果：6d09583保存本地，01bafd2完成merge，origin/master=138e20c已合入，无push。补充远端蓝帖Python19/19；脚本入口复用历史已核记录/usr/local/sbin/deploy-wow-cn，当前环境重载/回退行为待核，不把历史摘要写作本轮实测。
