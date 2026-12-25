# REQ-238 · 九赛季装备面板补充与复核

本机预览。按赛季和目录物品 ID 计数，同一物品跨季分别计算。范围以原掉落索引和套装件为准，代币不套用装备公式。未改快照、游戏插件、生产表或正式接口。

| 赛季 | 锁定的 SimC 数据 | 装备 | 主副属性与耐力档数 | 护甲 | 武器 | 已证实带固定插槽 | 无固定主副属性 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 巨龙时代 S1 | [10.0.7.48999](https://github.com/simulationcraft/simc/tree/55ae9ea4b9e8e5b7ae3f90a0c42cc4a921a53b94/engine/dbc/generated) | 360 | 5760 | 249 | 50 | — | 0 |
| 巨龙时代 S2 | [10.1.7.51754](https://github.com/simulationcraft/simc/tree/1a6fb8cbbeedb510ccc655b9a8a24f4c4f329126/engine/dbc/generated) | 353 | 8472 | 238 | 53 | — | 0 |
| 巨龙时代 S3 | [10.2.6.54205](https://github.com/simulationcraft/simc/tree/67b7525ab7952f10a4fcecbeac1ddd0f017be131/engine/dbc/generated) | 360 | 8640 | 245 | 52 | — | 0 |
| 巨龙时代 S4 | [10.2.7.55261](https://github.com/simulationcraft/simc/tree/e455ac57441bd332c8b5467c5df097774f86233a/engine/dbc/generated) | 495 | 11880 | 302 | 94 | — | 0 |
| 地心之战 S1 | [11.0.7.58911](https://github.com/simulationcraft/simc/tree/4f75b99bf5ef9d5c5602911581e5b4b9d242f507/engine/dbc/generated) | 365 | 9360 | 241 | 61 | — | 5 |
| 地心之战 S2 | [11.1.7.61609](https://github.com/simulationcraft/simc/tree/ff7dacc3322afc988d9a5dd183831dfc623edcee/engine/dbc/generated) | 367 | 10192 | 247 | 55 | — | 3 |
| 地心之战 S3 | [11.2.7.64772](https://github.com/simulationcraft/simc/tree/4588b135617254cc4d32fcbfe934b73b33087c36/engine/dbc/generated) | 346 | 9604 | 231 | 56 | — | 3 |
| 至暗之夜 S1 | [12.0.7.68275](https://github.com/simulationcraft/simc/tree/e78bd0f37e0d0080f87bc3db4f3b3917b7273dba/engine/dbc/generated) | 372 | 8556 | 245 | 62 | 19 | 0 |
| 至暗之夜 S2 | [12.1.7.71586](https://github.com/simulationcraft/simc/tree/75d9aed5cea43212684dc3a05ee7f008ae2c40b7/engine/dbc/generated) | 374 | 8928 | 237 | 66 | 19 | 2 |
| 合计 | | 3392 | 81392 | 2235 | 549 | 38 | 13 |

## 可核查边界

- 独立解析当季物品分配、部位预算、战斗等级和耐力倍率表。按物品品质取预算，逐档与原始 `attribute-values.json` 核对。6 件目录 ID 和历史 ID 不同的饰品沿用原表 `sourceId`。81,392 档完全相符。这是同源独立算法校验，历史游戏内数值仍可能受热修和奖励修正影响。
- 另将至暗之夜 S2 的 309 条非代币掉落与现行 `lootUpgradeStats.at` 逐件逐档核对。24 档共 7,416 组均相符，含 328、334、341 与 344。使用哪些档位仍由 `lootUpgrades.resolve` 和掉落来源决定。普通地下城手册中随等级缩放的 63、73、214、259 不属于这个升级范围。原核验程序的 615 个客户端档位另行保留。
- 13 条空值都在对应版本的物品表中找到。11 条饰品分别为地心 S1 的 133305、219301、219318、220305，S2 的 219297、219307、219309，S3 的 219309、242396，至暗 S2 的 250224、250244。外观物品为地心 S1 的 182305 和 S3 的 250104。它们的固定属性数量均为 0，不能从中推断没有触发效果。
- 护甲按物品材质、品质及部位相乘后取整，长袍按胸部处理，盾牌用独立表。53,797 档。武器按单手、双手和施法武器类型查表，另按子类区分弓、枪、弩和魔杖。速度由毫秒转换成秒，秒伤取当档表值保留一位小数，伤害区间用取整前的秒伤乘速度再按上下浮幅计算。13,280 档。依据 [装备公式](https://github.com/simulationcraft/simc/blob/75d9aed5cea43212684dc3a05ee7f008ae2c40b7/engine/dbc/sc_item_data.cpp#L892-L970)、[武器分表](https://github.com/simulationcraft/simc/blob/75d9aed5cea43212684dc3a05ee7f008ae2c40b7/engine/dbc/sc_const_data.cpp) 和 [武器伤害上限取整改动](https://github.com/simulationcraft/simc/commit/4fe7b90cc804290013538e57074f7c440d837fce)。按当季归档，10.x 与 11.x 的上限使用旧取整，和新取整方法有最多 1 点差异，未用历史实物逐件校验。
- 巨龙 S3 的 207820 根据[战斗等级类型](https://github.com/simulationcraft/simc/blob/67b7525ab7952f10a4fcecbeac1ddd0f017be131/engine/util/util.cpp)补齐 24 档吸血。地心 S2 的 168974 永不磨损及 228843 的两项随机属性保留文字说明。
- 固定插槽仅收录 `loot-refresh/sockets.json` 与同季 `reviewed-B.json` 一致的 38 条首饰。亚基克星藏骨匣 268265、249920、250247 为 2 孔，其余 35 条为 1 孔。共 893 档。早期七季原表没有标记自带孔，缺少对应的奖励树和手册交叉证据。表中横线表示未证实。角色加孔和随机孔不计。不能将底表自带孔直接视为最终固定孔数，268265 的底表仅记一孔。

## 复跑

在预览工作树执行。首次缺少补充表时，给第二条命令加 `--fetch`，仅下载校验过固定提交、版本号和 SHA-256 的护甲表、武器表。原始输入只读。

```
node design-plans/loot-history/build-attribute-values.cjs --check
node design-plans/loot-history/stat-extra.cjs --build
node design-plans/loot-history/stat-extra.cjs --check
```

原料在 `%LOCALAPPDATA%/WoWButler/preview/loot-history/stat-refs/` 与 `nine-1225/src-stat-refs/`。按季增量在同一预览根目录的 `nine-1225/pack/stats/<season>.json`。复核结果在 `nine-1225/stats-audit.json`。不把原始表写入仓库。

路由调用 `attach(season,items)`。仅补 `items[id].values[level]` 下可选的 `armor`、`weapon`（min、max、speed、dps）、`extra.吸血` 和 `sockets`。从加载后数据复核每个附加字段，并检查同物品随装等变化时护甲和武器区间不倒退、速度与固定孔数不变。数据核验不代替页面交互验收。
