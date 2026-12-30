# REQ-257 角色分位与最近查询 · 隔离样稿

基线 5f9cff3，2026-12-30。仅本机评审，保留正式站和用户已发布公告。

## 设计语言及证据

- 范围为 /#/rankings/keystone/plan，index.html → js/cnLeaderboards.js → js/mythicPlanner.js 的 mount、regions、loadProfile。沿用 css/mythicPlanner.css 的 mp-rail、mp-link、mp-region、mp-method 和表单交互。按 DESIGN.md、《魔兽管家UI设计规范v2》REQ-257、§8/9，暗色为主，金色操作，文字标明口径，桌面优先，窄屏做回归。
- improve-ui 源码审计。以下为已测量的现状，交互方案为暂时假设。资料库与攻略不在本次范围。

| 问题 | 证据 | 建议 | 范围 | 可信度 |
|---|---|---|---|---|
| 头衔参考和角色百分位混用 | 原 mpHeading、前 0.1% 文案与 lib/mythicPlanner.cjs 的 titleContext 并非同一字段。S2 国服同一响应两者差 0.01 | 角色前 1%、前 0.1% 同行，头衔单列说明。分数可直接试算 | 两季六区 | 高 |
| 查询后再次使用角色需重输 | setActor 清空输入且无最近查询入口。用户已明确提出不想每次重输 | 保留输入清理，帮助行加入最近查询和本机管理 | 两种查询 | 高 |

## 取舍与验收

[Raider.IO 地区切线](https://raiderio.com/mythic-plus/cutoffs/season-mn-2/cn)将地区、赛季和人群分开。本页复用既有请求，仅取全阵营 overall。点击分位直接更新两种路线，保留原有头衔参考，全球不推算头衔。按已记录角色而非账号统计。空值禁用，不用相邻档补齐。[数据源](https://raiderio.com/api/v1/mythic-plus/cutoff-analysis/summary?region=cn&season=season-mn-2)。

重复查询的用户节省重新输入，适合反复冲分与查小号。覆盖率尚未验证。历史按本浏览器、站内账号分开，不上传原链接、成绩和历史。访客共用同一浏览器的记录，可清除或停止记录。跨设备保存暂不做。试用后看最近查询使用量与成功读取量，无法还原单个玩家。


## 本期边界

本期只取规划器分位、最近查询及统计。公告跳转、管理和提醒另行验收。角色检索相关审计与最终发布验证见[本期发布记录](../docs/RELEASE-20261231-规划器角色检索.md)。
