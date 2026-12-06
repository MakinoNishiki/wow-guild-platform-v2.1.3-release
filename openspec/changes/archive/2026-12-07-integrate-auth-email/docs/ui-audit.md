# 认证表单源码审计

## Design language

- 审计表面：index.html登录/注册遮罩、用户中心修改密码；由js/app.js处理事件，js/cloud.js调用Auth；CSS来自main.css。
- 约束来源：DESIGN.md、UI设计规范v2 §2/§3/§4.1/§4.6/§4.7/§8/§9、UI工作方法。按improve-ui仅做源码审计，没有打开浏览器或对像素/可用性作实测结论。
- 复用：auth-container/auth-field/auth-input/auth-error/auth-notice、btn-primary、uc-input/uc-hint、现有密码强度/防重复、modalStack与脏表单机制；暗色底、金色主操作、系统字体。
- 明确取舍：v2 §8桌面优先，两档1366×768/1920×1080；移动端专项封存。v2 §9禁止动画库、新前端构建和未注册组件；不将这些取舍列缺陷。

## Findings

未发现满足源码证据门禁的视觉问题（No supported findings were found）。未把“缺少OTP/找回入口”等功能差异伪装为已测量的视觉缺陷，也不凭源码宣称拥挤/对比度不达标。

## Improve first

无有证据的独立视觉整改建议（No supported recommendation）。用户已明确选择本期认证流程，以下属于该授权范围的功能缺口与交互规格，不是额外优化排期。

## Functional gaps and proposed flow

| 功能缺口 | 代码证据 | 本期动作 | 证据等级 |
|---|---|---|---|
| 注册待验证缺少可继续步骤 | handleRegister无token只回遮罩，index无验码表单 | 增加待验证表单、重发、编辑邮箱/返回登录，未验证不显示正常登录态 | 源码已核对 |
| 找回密码无入口/状态 | authLoginForm仅登录/注册链接，无recovery调用 | 登录下方加忘记密码，独立发码/验码/新密码/完成状态 | 源码已核对 |
| 改密未处理原生重新认证 | ucPwCurrent/New/Confirm与changePassword | 保留原密码，在原生reauthentication_needed时展示绑定邮箱发码/OTP；近期不强制OTP，服务端策略见design | 源码已核对 |
| 恢复事件没有分流 | setupAuthListener仅常规事件 | 临时恢复状态不进入主站初始化；未知网络错误保留字段与明确下一动作 | 源码已核对 |

最短交互路径（本轮已创建独立可点击稿，主站页面未修改）：

```text
注册：邮箱/密码/显示名 → 注册 → 待验证邮箱 + [验证码] [确认] [重发/倒计时]
                                  └─ 更换邮箱 / 返回登录
修改：原密码 + 新密码/确认 → 提交 → 原生近期窗口：成功 → 全局退出/重新登录
                                 └─ 需要重新认证：绑定邮箱(只读) [发码] [验证码] → 补交
找回：注册邮箱 → 通用发码确认 → 验证码 → 新密码/确认 → 重置完成 → 登录
```

OTP采用单个文本框、inputmode=numeric、autocomplete=one-time-code，保留前导零、允许粘贴，完整长度随已批准Auth设置；不引入六格控件库。密码不自动trim。发送与提交分别loading、防重复；错误就地，倒计时禁用不冒充服务端冷却。邮箱切换/退出清掉旧验证码与迟到请求上下文；只遮罩展示绑定邮箱，不隐藏需要用户检查的目标。

原生密码更新成功通知由Auth触发；界面不显示未经证实的“邮件已送达”。近期无需OTP和旧session补码都需交互验收，不能因新增OTP字段恢复“每次必填”的冲突目标。Turnstile如后续采用，沿用原生校验和Vanilla JS，先补网络失败/键盘状态评审，本轮不创建控件。

需要新增控件时先登记局部规范，禁写全局样式覆盖既有表单。状态矩阵覆盖default、hover、focus-visible、active、disabled、loading、error、empty、expanded（不适用项说明）；密码与验证码未保存状态按现有脏表单规则确认离开。独立稿位于[查看说明](../../../../../design-plans/req227-auth-email/docs/README.md)，真实Chrome已检查三流程、错误/冷却/退出及两档桌面，证据见preparation-report。原型没有网络延时，尚不能代表正式loading或Auth竞态验收；人审通过才落地主站，不把源码审计或原型自测当运营验收。
# 2026-12-06 主站实现与验证补记

准备阶段可点击稿已由运营验收，本轮获准主站apply。复用原有暗金auth/uc类、密码规则与账号菜单，不新增视觉体系。实际主站Chrome注册→验码、普通/旧会话改密、A恢复/B保留及B后续改密、编辑/刷新/429等34项；1366×768和1920×1080验证码面板无视口溢出，已查看1920恢复错误截图。用真实本机页面/SDK，Auth HTTP是合成替身，真实发信/原生业务权限不算通过。无移动端扩展、动画库或npm依赖。

四处代码审查问题已修复；真实控制台存在负例HTTP/外网阻断噪音，pageerror0。最终范围、证据和演示见[实施报告](../../../../../docs/REQ-227-网站认证实现与验收.md)。以下保留准备阶段源码审计。
