# WJDC 掉落转换与核对（BUG-160，插件 1.0.29）

维护人员在本机用 Python 3.8+ 和 Node.js 18+ 执行。游戏中仅需全量运行一次 `/wjdc all`，完成后 `/reload` 落盘。两次独立导出可做一致性检查。不需要玩家逐个查看装备。原始导出、字典、存量和输出文件保存在仓库外的私有目录。

## 执行流程

**本机 B 批复核**　维护端先在正式服角色上执行 `/reload`，再执行 `/wjdc all`，看到「已导出」后再执行 `/reload`。在此之前不要用文件时间判断采集日期。即使都是 1.0.29，也需要 `loot_scan=tier-union-v1` 及团本、地下城的 `ej-link` 分档通道。采集只读取冒险手册。

```powershell
node scripts/wjdc/check-sample.cjs
python -B scripts/wjdc/review_latest.py
node --max-old-space-size=4096 design-plans/loot-refresh/verify-client-sockets.cjs
```

- 第一项按真实扫描编号找最新全量记录。同秒多账号、文件损坏或新一跑中断均不能回退冒充成功。只给出版本、覆盖和缺项，不打印账号路径。
- 第二项直接读取同一跑，与本机隔离迁移后已核对的 `reviewed-B.json` 比较。须先在 `%LOCALAPPDATA%/WoWButler/preview/loot-refresh` 准备 `raw.json` 和通过审核基准校验的 B 批隔离快照。结果留在仓库外的 `%LOCALAPPDATA%/WoWButler/loot-reviews` 独立目录。即使版本不一致，也可生成差异供复查，退出码 2 表示不能放行。只保留掉落和字典资料，无原始账号目录、角色文件或生产写入。
- 第三项核对本机物品名及奖励树。新构建即使数值一样也会返回 2 提醒开发复核。数量、孔数和名称相同无法验证热修后的实际属性或效果文字。转换器报告没有参考值的档数，保持待核状态。
- 塞塔里斯神庙同名的 7 对物品，仅限 SQL 29 的赛季、副本、化身首领和成对编号。旧编号只允许普通 63 档，返场编号须有史诗 292 档，若另有英雄档必须为 276。每档均须有扫描证据。旧普通记录留在 `legacy_normal` 和核对表，新编号使用自身数值。出现额外编号、异常档位或扫描键缺失时仍须复核。
- 批次 20261219-205844 的客户端为 12.1.7.71586。全量手册原始 413 行、1,211 档，其中本季 330 件共 1,070 个常规档位。旧普通编号 7 条和已核对的无部位物品 5 条单独存证，后者保存为 `non_equipment`。其余记录仍包括世界首领、配方和外观等。不能把手册行数当作网站装备数量。
- `timewalking` 单独记录时空漫游，本次观察 86 档，均为 266。159459、162544 和 158366 在该档观察到两孔，其他已采常规档为一孔。时空漫游不参与当季常规档位与固定槽对账。
- 仅在此版客户端的完整双通道扫描中，按本次实测核对烈毒之渊乌拉特克的 268265。随机档手册只显示致命剧毒减伤 7%，普通、英雄和史诗档均显示两行。相应次要属性提高与降低值依次为 337/56、367/61、433/73。随机档额外效果尚无实物证据，不推断游戏内一定没有该效果。新版本、其他来源及内容变化仍需重新核对。

**手动指定文件的复核方式**

```powershell
node scripts/validate-export.js
python -B scripts/wjdc_convert.py --input "$dump" --dict "$dictionary" --existing "$existing" --outdir "$out" --loot-only --strict
```

- 第一步默认读取本机最新一份正式服导出，指定两份文件时按来源和物品编号核对每档内容。只做文件校验，不联网。
- 第二步每次使用新的输出目录。转换器在写出 `loot-evidence.json` 后自动调用 `node scripts/check-loot-release.cjs --evidence <文件>`。即使核对失败也会保留待审材料。`--strict` 要求提供存量，失败返回非零状态。不带该开关时允许只做转换，留意控制台的未通过说明。
- `scripts/import-boss-loot-batch.js` 已停止数据库写入。沿用以上四个文件参数只会执行严格离线核对。直接运行不带参数返回 2。这里没有读取生产凭据或写入数据库的步骤。所有新增、变更和缺失都要另行复核。
- `--loot-only` 不生成角色资料。独立转换 `/wjdc me` 时不使用这两个开关。不要把带有角色资料的目录或原始导出作为发布证据。

## 输入

需使用同一批字典和存量快照。跨赛季同名实例或首领须先按赛季核实，字典中每个来源键只允许一个候选。存量提供完整行，包含现有字段及各档数据。形状示例为

```json
{
  "raids": [{"id": "raid-id", "name": "团本名", "type": "raid", "season_id": "season-id"}],
  "dungeons": [{"id": "dungeon-id", "name": "副本名", "season_id": "season-id"}],
  "bosses": [
    {"id": "boss-a", "name": "首领甲", "raid_name": "团本名"},
    {"id": "boss-b", "name": "首领乙", "dungeon_name": "副本名"}
  ]
}
```

```json
{
  "boss_loot": [{"boss_id": "boss-a", "official_item_id": 123, "item_name": "装备甲"}],
  "dungeon_loot": [{"boss_id": "boss-b", "dungeon_id": "dungeon-id", "official_item_id": "456", "item_name": "装备乙"}]
}
```

## 输出与审核

- `核对表.md` 列出手册原始范围，含世界首领、非战斗物品和套装兑换物。禁止直接把全部手册记录当成当前赛季的装备池。
- `boss_loot_load.json` 和 `dungeon_loot_load.json` 是待审草稿。团本物品编号为整数，地城编号为字符串。装等、主副属性和效果的平面展示字段只取手册史诗档。缺失时留空，不从基础模板或普通档补数值。旧版无分档效果时仅保留旧效果供比较。
- `loot-evidence.json` 记录导出元信息、待匹配数及每件掉落的来源、物品编号、分档数据。手册档位为 `lfr/normal/heroic/mythic`，不推测实际钥石层数与宝库奖励。每个装等键对应一项 `effect_tiers` 和 `socket_tiers`，空字符串和 0 表示已扫描但未见效果或棱彩空槽，缺键表示没有该项证据。仅记录见到的耐力。固定插槽要另查客户端奖励规则。
- `待匹配清单.md` 单列未知来源、缺编号及重复记录。`对账差异.md` 将同一来源同名异号单列为冲突，同号改名单列为更名，比较主副属性和效果的展示值及各档值。旧赛季缺失不会触发删除。输出文件不能作为数据库批量导入指令。
- 仅在未指定 `--loot-only` 且有角色资料时生成 `character.json`。

## 离线回归

```powershell
node --test scripts/wjdc/check-sample.test.cjs
python -B -m unittest discover -s scripts/wjdc -p 'test_*.py' -v
```

可选的 Python 包 `lupa` 提供 Lua 5.1 模拟环境。若本机同时保留 2026-10-17 的原始导出和历史对账文件，设置 `WJDC_1017_SOURCE` 为对应导出文件路径即可追加实样回归。没有这两项条件时，测试会明确标注跳过。目录中的三个 `mock_savedvariables*.lua` 用于历史格式兼容测试，缺少 1.0.29 的逐档证据，严格核对时应被拦截。
