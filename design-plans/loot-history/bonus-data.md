# REQ-238 · 巨龙时代及地心之战职业套装效果

仅用于本机历史资料预览。国服中文模板来自本机 12.1.7.71586，法术归属和参数使用 10.2.7.55261、11.2.7.64772 的归档数据。版本口径是每个资料片后期的客户端记录，不能据此推断各季首发值、任意一次热修之后的数值或今天装备旧套装是否生效。未进行角色实战测量。

## 复现与分发边界

沿用 [历史装备索引](archive-data.md) 的本机只读客户端提取环境和套装索引。先备好 `loot-history/sets.json`、`loot-refresh/raw.json` 和本地解析工具的 DB2 清单、SpellName 定义。所有目录均相对于 `%LOCALAPPDATA%/WoWButler/preview/`。

1. 首次运行 `node design-plans/loot-history/build-bonuses.cjs --prepare` 补齐缺少的公开历史快照与表结构。仅将缺少的文件写入仓库外工作区。SimulationCraft 数据固定提交并逐文件校验 SHA-256。
2. 原始文件已在时执行 `node design-plans/loot-history/build-bonuses.cjs`，重新读取本机游戏文件及快照。无需启动游戏、登录或写入游戏目录。
3. 执行 `node design-plans/loot-history/build-bonuses.cjs --cached` 可使用上次提取的 `bonus-proof.json` 重跑归属、条件、数值及说明校验。若更换客户端版本，先重新核对表结构和模板差异，不要直接跳过版本检查。

只有 `loot-history/bonuses.json` 供页面使用。`bonus-proof.json` 为原始客户端证据子集，`bonus-audit.json` 按赛季、职业编号、专精名、英雄天赋名、件数、法术号、说明存放逐项审计记录。两者以及所有中间文件均保留在仓库及静态分发范围之外。无需 SQL，无生产写入。构建工具本身不产生玩家行为，预览操作统计由模块统一处理。

## 识别和对账

- 本地按 `ItemSetSpell` 的套装号、专精号、件数查记录，使用 `Spell`、`SpellEffect`、`SpellMisc`、`SpellDuration`、`SpellAuraOptions`、`SpellRadius`、`TraitSubTree`、`ChrSpecialization` 与子法术核对。表结构参考 [WoWDBDefs](https://github.com/wowdev/WoWDBDefs/tree/8121761b42268d411e6bc2a3c9294e0c93c609e3/definitions)。
- 分别取 [巨龙时代归档](https://github.com/simulationcraft/simc/tree/e455ac57441bd332c8b5467c5df097774f86233a/engine/dbc/generated) 和 [地心之战归档](https://github.com/simulationcraft/simc/tree/4588b135617254cc4d32fcbfe934b73b33087c36/engine/dbc/generated) 中的套装、法术、英雄天赋与说明数据。职业和专精双重定位同名的防护、冰霜、神圣、恢复等专精。客户端「奇袭」对应本地职业表同职业下的「刺杀」。说明中的专精分支按客户端 OrderIndex 解析，无天赋配置时保留适用的分支或范围。
- 巨龙时代 S1 为 38 专精，剔除后来补入的增辉。其余六季各 39 专精，均不纳入 12.x 的新专精。七季共 91 套、272 条赛季专精记录、622 条两件及四件说明、466 个不同法术。
- 巨龙时代 S4 [外观与效果分开选择](https://us.forums.blizzard.com/en/wow/t/choose-your-own-gear-in-dragonflight-season-4/1760899)。按相同专精和完整两件、四件法术对比，S1、S2、S3 分别有 8、8、23 项被继承。当前客户端与当年归档在奥术、火焰、邪恶、恢复萨满、痛苦、恶魔学识、织雾、恩护共 8 专精的 16 处关联不同，取当年的记录。每组同时校验说明一致，不由套装名称推断。
- 地心之战 S3 采用归档中的 39 组英雄天赋两件、四件效果。按天赋树与适用专精关联，每个专精各两条分支，共 156 条说明。[暴雪英雄天赋说明](https://worldofwarcraft.blizzard.com/en-us/news/24038519) 确认时空守卫可用于恩护和增辉，补全归档天赋表遗漏的增辉关系。不能将两条分支相加。
- 用中英文模板逐法术检查数值占位符。465 个一致，法术 1236403 改用 11.2.7 四个冷却时间参数，按狂徒与奇袭分开，避免将新版冷却速度套回历史。法术 411375 和 422912 的旧模板引用空效果位，分别核对 411376 的第一个效果为 50%、422912 自身第一个效果为 10%，客户端和归档数值须同时吻合。校验只覆盖参数与关联，未逐字复原所有旧译名。
- 55 条说明涉及攻击强度、法术强度、角色属性、动态上限或其他非固定量。仅表达变化关系或「一定量」，其余可确定的概率、时长、倍率等仍展示。不能从本机固定角色面板反推所有角色的绝对数值。未解析标记、缺少分支或归属变化都会阻止写入最终文件。

## 页面接口

`bonuses.json` 为数组。每行有 `season`、`classId`、`setId`、`specId`、`class_id`、`spec_id`、`set_name`、`bonus_2`、`bonus_4`、`spellIds`、`heroes`。驼峰编号来自游戏，带下划线的职业和专精键来自本地业务表。按赛季及专精键查询，并检查套装号。法术号按 2、4 两组保留数组。地心之战 S3 应优先读取 `heroes` 中的 `id`、`name`、`bonus_2`、`bonus_4` 和 `spellIds`，按所选英雄天赋展示。顶层说明仅供不能分支选择的场景，已分行注明天赋。
