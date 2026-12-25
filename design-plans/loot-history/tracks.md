# 副本掉落历史装等复核

依据《开发规范》《UI 工作方法》和《代码仓库内容与存放规范》，仅用于本机交互稿。按当季 PvE 原始数字记载，历史数值不与当前客户端的压缩装等相加。来源逐季列在 [tracks.js](tracks.js)，下表给出关键核对依据。

|时期|适用口径与证据|
|---|---|
|10.0|[勇气点数与评分](https://warcraft.wiki.gg/wiki/Valor)只适用于大秘境装备。第 7–13 级评分要求依次为 600、1000、1000、1400、1700、2000、2400。宝库高于 415 的装备不再升。[当季钥石表](https://www.wowhead.com/guide/dungeons/dragonflight-season-1-mythic-plus)列至 +20。|
|10.1|[统一升级机制](https://worldofwarcraft.blizzard.com/en-us/news/23923485)首发五轨。[10.1.5](https://worldofwarcraft.blizzard.com/en-us/news/23968772)追加神话 441、444、447，追溯最初生成档。英雄 5/5 的 441 不自动转神话。赛季初 +16 以上宝库沿用原数值，无神话升级。|
|10.2|[10.2 更新说明](https://worldofwarcraft.blizzard.com/en-us/news/24020034)将英雄从 5 增至 6、神话从 3 增至 4。|
|10.2.6|[暴雪难度调整与两季对照](https://worldofwarcraft.blizzard.com/en-gb/news/24072151)及 [Method 第四季](https://www.method.gg/guides/dragonflight-season-4-end-of-dungeon-and-great-vault-rewards)确认 +10 宝库 522。[青铜锭兑换](https://www.method.gg/guides/antique-bronze-bullion-dinar-vendor-location-in-dragonflight-season-4)有单独的 12 或 14 级觉醒轨道，不能把普通首领掉落都设成 535。|
|11.0|[国服赛季日程](https://wow.blizzard.cn/news/24117143/index.html)、[升级档位](https://www.method.gg/guides/the-war-within-season-1-end-of-dungeon-and-great-vault-rewards)。+10 宝库 623，神话 6/6 为 639。|
|11.1|[国服 5 月 15 日涡轮加速](https://wow.blizzard.cn/news/24195999/)增加两级。[赛季回顾](https://warcraft.wiki.gg/wiki/The_War_Within_Season_2)列英雄 8/8 与神话 4/8 为 671，采用这个值，未采用早期部分资料中的 672。|
|11.2|[11.2.5 上线日](https://wow.blizzard.cn/news/24229033/index.html)与[国服分阶段说明](https://wow.blizzard.cn/news/24230698/index.html)。10 月 9 日已开启额外两级，10 月 23 日才解除纹章上限。[赛季数值](https://warcraft.wiki.gg/wiki/The_War_Within_Season_3)使用压缩前一列。|
|12.0|[常规掉落和 6 级轨道](https://www.method.gg/guides/midnight-season-1-dungeon-raid-and-great-vault-rewards)与[虚空熔炉条件](https://wow.blizzard.cn/news/24271858/)分开。[额外晋升](https://news.17173.com/content/05142026/215111402.shtml)仅说明符合条件的满级武器及饰品。|

## 使用边界

- [国服停运与回归](https://finance.sina.com.cn/tech/discovery/2024-08-01/doc-inchavup5104986.shtml)跨越巨龙时代第二、第三赛季。第一赛季仅开过前段，第四赛季在[地心之战前夕](https://wow.blizzard.cn/news/24117138/)恢复。国际服历史表不证明国服全程开放过这些奖励。
- 轨道、初始装等和核对来源分别存储。常规团本区间不含特殊稀有、兑换、制造或额外投掷，不能用区间给缺记录的某件物品硬配数值。钥石表仅表示该层的结算及宝库档位，最后一行覆盖更高层的同档奖励。前期英雄或神话档位取 earlyTracks，初始装等不随追加档位上调。
- 这里尚未核准分部位费用、个人减免和每件历史装备的原始属性与法术缩放。表内数值是历史规则证据，不证明游戏目前仍按当时规则掉落或可升级。不改正式站数据，不上报真实访问。
- `node design-plans/loot-history/verify-tracks.cjs` 已通过浏览器全局与 Node 数据同源、8 季 102 层 204 档奖励、32 个团本难度区间、3 份早期规则检查。自动化结果用于验证表内关联，不代表 204 档均有历史客户端实物。
