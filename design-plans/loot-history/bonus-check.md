# REQ-238 · 九季套装效果核对

本机预览使用九份独立版本档案重建文本。保留原客户端证据、历史索引和两季本地数据。未操作线上数据库，未改游戏目录，未提交或推送。旧版 [bonus-data.md](bonus-data.md) 记载了前七季输入资料的产生方法，九季预览采用下列版本和接口。

## 数据口径

| 赛季 | 当季归档 | 专精 | 两件与四件说明 | 含攻击或法术强度系数 | 与原说明不同 |
|---|---|---:|---:|---:|---:|
| 巨龙时代 S1 | [10.0.7.48999](https://github.com/simulationcraft/simc/tree/55ae9ea4b9e8e5b7ae3f90a0c42cc4a921a53b94/engine/dbc/generated) | 38 | 76 | 1 | 24 |
| 巨龙时代 S2 | [10.1.7.51754](https://github.com/simulationcraft/simc/tree/1a6fb8cbbeedb510ccc655b9a8a24f4c4f329126/engine/dbc/generated) | 39 | 78 | 5 | 22 |
| 巨龙时代 S3 | [10.2.6.54205](https://github.com/simulationcraft/simc/tree/67b7525ab7952f10a4fcecbeac1ddd0f017be131/engine/dbc/generated) | 39 | 78 | 10 | 10 |
| 巨龙时代 S4 | [10.2.7.55261](https://github.com/simulationcraft/simc/tree/e455ac57441bd332c8b5467c5df097774f86233a/engine/dbc/generated) | 39 | 78 | 7 | 7 |
| 地心之战 S1 | [11.0.7.58911](https://github.com/simulationcraft/simc/tree/4f75b99bf5ef9d5c5602911581e5b4b9d242f507/engine/dbc/generated) | 39 | 78 | 1 | 7 |
| 地心之战 S2 | [11.1.7.61609](https://github.com/simulationcraft/simc/tree/ff7dacc3322afc988d9a5dd183831dfc623edcee/engine/dbc/generated) | 39 | 78 | 10 | 21 |
| 地心之战 S3 | [11.2.7.64772](https://github.com/simulationcraft/simc/tree/4588b135617254cc4d32fcbfe934b73b33087c36/engine/dbc/generated) | 39 | 156 | 19 | 19 |
| 至暗之夜 S1 | [12.0.7.68275](https://github.com/simulationcraft/simc/tree/e78bd0f37e0d0080f87bc3db4f3b3917b7273dba/engine/dbc/generated) | 40 | 80 | 4 | 74 |
| 至暗之夜 S2 | [12.1.7.71586](https://github.com/simulationcraft/simc/tree/75d9aed5cea43212684dc3a05ee7f008ae2c40b7/engine/dbc/generated) | 40 | 80 | 10 | 35 |
| 合计 | 117 套、585 件 | 352 | 782 | 67 | 219 |

每项说明按赛季、专精、英雄天赋分支和件数计数。共 626 个不同的套装法术编号。219 条差异含文案、公式和数值变化，不能全部视作旧数据错误。固定归档只代表标注的版本，未追溯赛季首日或每次在线热修，也没有用游戏角色测量实际伤害。

- 当季归档提供套装、两档件数、职业、专精、英雄天赋、法术关系和每件套装的物品编号。五个部位逐个对照国服 12.1.7.71586 索引。中文用国服客户端的机制说明，依据当季英文模板修订回溯时被后续版本改写的条件。保留七季各自的职业范围，巨龙 S1 无增辉，至暗之前无噬灭。
- 巨龙时代 S4 的[外观和套装效果分开投票](https://us.forums.blizzard.com/en/wow/t/choose-your-own-gear-in-dragonflight-season-4/1760899)。用同专精的完整两件、四件法术编号对照，沿用前三季各 8、8、23 组。按 S4 独立计算后，13 组与原赛季文案或参数有差异。例如恩护的 393644 在 S1 提高逆转治疗爆击几率，在 S4 提高治疗量。当前客户端对 S4 有 8 个专精共 16 处法术映射与当季档案不同，采用历史关系。
- 地心之战 S3 共 39 个英雄天赋分支，每个分支覆盖同职业的两个专精，每专精有两条分支。每个分支按专精分别解析。例如同一法术 1236424 在武器体现压制，在狂怒体现怒击。时空守卫按[暴雪英雄天赋说明](https://worldofwarcraft.blizzard.com/en-us/news/24038519)补入历史天赋表遗漏的增辉。分支独立展示，不相加。
- 至暗的原始 S1、S2 中有 33 个专精两件和四件说明整组重复，17 条说明含未替换的数值标记。两季现按各自 80 个当季法术重新生成，按职业及专精双键接回旧版记录，保留站内 UUID。两季之间不再存在同一专精整组文本重复。

## 参数和差异处理

- 使用归档的基础点数、效果序号、持续时间、层数、技能范围和周期间隔。非固定伤害或治疗量用攻击强度、法术强度的基础系数表示。周期总量按完整基础持续时间计算。专精精通按当季对应的精通法术系数换算，倍率最多保留四位小数。未模拟角色装备、额外光环、急速跳数或实际战斗结算。模板仅标注「有几率」且未明确概率时照录。
- 比较 704 条当季法术模板中的参数，共 13 处中英文参数组合不同，生成脚本限定具体法术号，新增差异会使构建失败。其他已确认机制变化单列中文修订，包括巨龙 S1 暗牧的精神灼烧、巨龙 S2 织雾的灵牙注魂及地心 S2 的以太调谐。法术 1236403 采用 11.2.7 的四个冷却参数并按专精分别计算。
- 校正部分已失效的效果下标。巨龙 S2 生存四件的 410167 只有一个 40% 效果，持续 8 秒，与[同期生存攻略](https://www.wowhead.com/guide/classes/hunter/survival/dragonflight-season-2)一致。灵牙注魂的 3 秒恢复 3% 法力值同时对照了[法术 410007](https://www.wowhead.com/spell=410007/soulfang-infusion)。法术 411375、422912 延续原核对口径。巨龙 S3 神圣回响的敌方伤害取 423379 唯一周期效果，8 秒内每秒 12% 法术强度。
- **留待实物确认**。至暗 S2 恢复德鲁伊二件 1296609 的国服说明另列自然迅捷必定触发，英文档案及[赛季套装表](https://www.wowhead.com/guide/midnight/season-2-tier-set-bonus-appearance-overview)只将其列入四件 1296610。二件说明展示共同部分并在原位置标注分歧，不据此断言二件必然触发。按本地及同版法术表，源生基础 8 秒，四件延长 8 秒。

## 本机复现与接口

所有目录相对 `%LOCALAPPDATA%/WoWButler/preview`。原输入位于 `loot-history` 的 `sets.json`、`bonuses.json`、`bonus-proof.json`、`simc-trait_data.inc`、`simc-thewarwithin-tier.inc` 及 `loot-refresh/raw.json`。27 张公开数据表保存在 `nine-1225/refs/bonuses`，固定提交号和每版本三表合并校验值。先读取套装，再按说明、法术表顺序校验。原输入和比较明细只供本机对账。

```powershell
# 仅当缺少历史公开快照时使用
node design-plans/loot-history/bonus-check.cjs --fetch
# 离线重建
node design-plans/loot-history/bonus-check.cjs
# 离线核对，重算后逐项比较，仅读取文件
node design-plans/loot-history/bonus-check.cjs --check
```

脚本默认在 `nine-1225/pack/bonuses/effects.json` 生成本机用的结果，在 `nine-1225/refs/bonuses/comparison.json` 写入逐项对照。生产数据源未变。路由调用 `require('./bonus-check.cjs').load()`。返回的 `bonuses` 为前七季 272 个专精，`tierSets` 为至暗两季 80 个专精。两者均含 `season`、`setId`、`specId`、`class_id`、`spec_id`、`bonus_2`、`bonus_4`、`spellIds`、`bonusBuild`、`bonusSource`。仅巨龙 S4 含 `inheritedSeason`。地心 S3 项取 `heroes` 内分支的名称、说明及法术号。顶层说明供纯文本回退。

验证包括离线重算、782 条说明的未解析标记检测、585 件物品编号逐件匹配、跨季专精号及职业对应检查，以及五种内存损坏样例。缺分支、数值占位、继承季错误、两季法术串用及沿用新版机制均会被拒绝。离线校验没有新增玩家操作，不产生访问统计，无 SQL。本记录只覆盖数据构建和回读。页面与埋点由整体验收记录另列。
