# REQ-238 · 10.x 与 11.x 历史副本装备索引

按《开发规范》和《代码仓库内容与存放规范》执行。仅本机演示，未修改正式掉落、数据库、游戏安装或玩家存档。

## 本版能回答的问题

- 按下表的赛季轮换定位团本、大秘境分区，再查今天的国服客户端手册记录的装备、套装兑换物、部位、物品编号、首领和图标。国际赛季序列不表示国服当年同步开放。
- 每季有 8 个大秘境分区。巨龙时代第 4 季列出三个觉醒团本。永恒黎明、塔扎维什分别按首领顺序 1–4 / 5–8、1–5 / 6–8 拆分，麦卡贡只收车间 5–8。同一个物品的来源保留到每位首领。相同序号同名首领的同物品合并手册行，迷时战场两个阵营均保留证据。
- 当前客户端 12.1.7.71586 与当年客户端并非同一时间的快照。手册未单列难度的装备仅作为来源线索，无法证明每一档实际掉落、赛季中途热修、隐藏装备解锁、装备等级、特效、升级花费或服务器实际发奖。例外活动团本、世界首领、非赛季普通地下城、材料、配方和坐骑不在本清单。

## 赛季与抽查

| 赛季及暴雪轮换依据 | 团本 | 装备或兑换物来源数 | 去重物品号 |
| --- | --- | ---: | ---: |
| [巨龙时代 S1](https://worldofwarcraft.blizzard.com/en-gb/news/23892221/dragonflight-season-1-content-update-notes) | 化身巨龙牢窟 | 315 | 315 |
| [巨龙时代 S2](https://worldofwarcraft.blizzard.com/en-us/news/23935247) | 亚贝鲁斯 | 309 | 309 |
| [巨龙时代 S3](https://worldofwarcraft.blizzard.com/en-gb/news/24025831/dragonflight-season-3-is-now-live) | 阿梅达希尔 | 316 | 316 |
| [巨龙时代 S4](https://worldofwarcraft.blizzard.com/en-us/news/24073146/) | 前三季觉醒团本 | 493 | 451 |
| [地心之战 S1](https://worldofwarcraft.blizzard.com/en-us/news/24137817) | 尼鲁巴尔王宫 | 321 | 321 |
| [地心之战 S2](https://worldofwarcraft.blizzard.com/en-us/news/24177506/the-war-within-season-2-begins-march-4) | 解放安德麦 | 323 | 323 |
| [地心之战 S3](https://worldofwarcraft.blizzard.com/en-us/news/24226730) | 法力熔炉 | 302 | 302 |

共 48 座副本，按分区 50 项，221 个首领位置，1,866 条来源，1,824 个不同物品号。跨季复用来源单独筛选，逐季合计会重复计数。其中 1,350 条有至少一个客户端外观显示记录，尚不能据此推断可试穿或配色对应的难度。

## 本机构建与复核

在项目目录执行下列命令。依赖本机已缓存的 wow.export、DB2 字段定义、国服正式服构建和核准的本机只读适配器。不会联网下载缺失资源。先解析手册和装备元数据，再提取本地 BLP，最后生成页面数据。

```
node --max-old-space-size=7000 design-plans/loot-history/build-archive.cjs
node --max-old-space-size=7000 design-plans/loot-history/build-archive.cjs --images
node design-plans/loot-history/build-archive.cjs --compose
```

- 输出在 `%LOCALAPPDATA%/WoWButler/preview/loot-history`。公开预览只应允许 archive.json、icons 和 art 中使用的 PNG，其他 JSON 为临时审计资料。换构建后重新核对布局、赛季与文件索引。
- JournalInstance → JournalEncounter → JournalEncounterItem → Item / ItemSparse，按物品号精确关联。显式限定难度的地下城装备要求 JournalItemXDifficulty 含 8。已知更晚资料片装备剔除。角色装备保留武器与护甲类别，团本另保留四类套装代币和珍玩。巨龙团本 DisplaySeasonID=23 的兑换物只供觉醒季，原季仅显示其余兑换物。物品和副本均须按 seasonKeys 过滤。难度关系空数组表示手册未列限制。
- 图标优先读取 Item.IconFileDataID，再取同物品 ItemModifiedAppearance → ItemAppearance.DefaultIconFileDataID，普通修饰优先。178708 的 Item 图标和外观号全为 0，核实 [物品提示](https://nether.wowhead.com/tooltip/item/178708?dataEnv=1&locale=0) 及[触发法术图标](https://www.wowhead.com/spell=330747/unbound-changeling)后在本机 ManifestInterfaceData 验证文件 838551 并提取。副本画面来自 JournalInstance.LoreFileDataID。

- archive.json 的 SHA-256 为 842ca97980855d098c5524cd3edb3dcedf28c7e2ac725397fa8713fc14ec8f52。页面实际引用的 1,294 个图标和 48 个副本图绘共 16,389,370 字节，逐一核对 PNG 头尾及尺寸。仅统计页面引用，导出阶段缓存的其他图标不计入。
