# 乌拉特克场景单位及团队标记

单位库、地图、持蛋徽标和导出共用 `formation-art.js` 的单位标识及 `art/formation/` 内的文件。单位图片来自《魔兽世界》正式服游戏模型，采用头像裁切。团队标记由魔兽管家按游戏中的八种颜色和轮廓重新绘制，位图、矢量图都可离线使用。

## 单位身份与图片

核对版本为正式服 12.1.7.71087、zhCN、冒险指南首领 2895。表中“手册行”是 JournalEncounterCreature 行号。厄鳞之卵与贪婪的厄鳞的外形由技能章节的 IconCreatureDisplayInfoID 指定。虚弱和贪婪的厄鳞有不同的 NPC ID，使用相同的模型和不同的边框。模型及原始美术归 Blizzard Entertainment。[首领手册单位数据](https://wago.tools/db2/JournalEncounterCreature?build=12.1.7.71087&locale=zhCN&filter%5BJournalEncounterID%5D=2895) · [首领手册技能章节](https://wago.tools/db2/JournalEncounterSection?build=12.1.7.71087&locale=zhCN&filter%5BJournalEncounterID%5D=2895)

| 单位标识 | 游戏单位 | NPC | 手册行 | 外形 ID 与原图 | 裁切 x, y, 边长 |
| --- | --- | ---: | ---: | --- | --- |
| boss | 乌拉特克 | 268956 | 6186 | [140369](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-140369.jpg) | 210,179,190 |
| tail | 血腥响尾 | 259555 | 6211 | [141466](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-141466.jpg) | 185,116,232 |
| egg | 疫鳞子嗣 | 265644 | 6201 | [144566](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-144566.jpg) | 98,105,398 |
| wretch | 疫鳞畸体 | 263942 | 6239 | [145907](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-145907.jpg) | 118,150,224 |
| hatchling | 疫鳞幼体 | 261874 | 6188 | [145471](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-145471.jpg) | 237,148,113 |
| viper | 疫鳞蝰蛇 | 261915 | 6187 | [142993](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-142993.jpg) | 145,103,219 |
| heart | 烈毒之心 | 267460 | — | [145052](https://wow.zamimg.com/modelviewer/live/webthumbs/npc/156/145052.webp) | 77,155,430 |
| guard | 厄鳞守卫 | 264045 | 6229 | [143901](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-143901.jpg) | 114,74,224 |
| centralEgg | 疫鳞卵簇 | 263535 | 6202 | [143812](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-143812.jpg) | 104,185,364 |
| doomEgg | 厄鳞之卵 | 268164 | 技能章节 | [145392](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-145392.jpg) | 94,89,403 |
| weakened / ravenous | 虚弱的厄鳞 / 贪婪的厄鳞 | 269200 / 263900 | 技能章节 | [145464](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-145464.jpg) | 103,164,155 |
| cauldron | 厄鳞大锅 | 268205 | — | [145352](https://wow.zamimg.com/modelviewer/live/webthumbs/npc/200/145352.webp) | 0,62,566 |
| slithering | 滑行的卵簇 | 271194 | 6232 | [146650](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-146650.jpg) | 155,172,285 |
| screamer | 疫鳞尖啸者 | 273577 | 6241 | [147462](https://render.worldofwarcraft.com/us/npcs/zoom/creature-display-147462.jpg) | 174,134,140 |

裁切以左上角为原点，以 600 × 600 为统一坐标，取正方形后用双三次插值缩放至 128 × 128。烈毒之心和厄鳞大锅取 Wowhead 模型查看器发布的对应外形缩略图，300 像素原图使用表中坐标的一半，透明区垫底色 `#191919`。

P1 中央单位为附有「剧毒母体」的疫鳞畸体，复用 `wretch` 的模型再叠加状态。独立的疫鳞卵簇使用 `centralEgg`。持蛋状态用 `egg` 头像标在持有者身上。[剧毒母体，法术 1303620](https://www.wowhead.com/cn/spell=1303620)

## 八种地标

星星（金）、大饼（橙）、菱形（紫）、三角（绿）、月亮（银蓝）、方块（蓝）、叉子（红）、骷髅（象牙白）均采用 48 × 48 矢量画布和深色轮廓。地图上可直接看形状区分，名称由编辑器提供。SVG 内含切面与边缘高光，缩放和导出均使用同一份原图。
