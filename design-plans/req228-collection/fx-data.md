# REQ-228 · 基希克斯破封装备光效复核

2026-12-17，本机国服正式服客户端 `12.1.7.71423`。范围为图鉴中六件装备的四种基础配色。数据从本机客户端读取，与[首轮模型](model-notes.md)共用物品、外观来源、显示记录与体型映射。本页记录数据层核对结果，页面表现和全身动作另见[光效评审](effects-review.md)。

## 六件装备能还原哪些效果

| 装备 | 客户端中实际关联的效果 | 试穿时的处理 |
| --- | --- | --- |
| 露瑟拉玛，圣光之裁 | 每色有独立发光贴图，亮度轨道 5.8 秒。另有四层流光，其中三层混合模式 7，一层模式 4 | 发光贴图和底色共用主 UV，流动纹理走第二套 UV，4 秒循环。独立层跟随手持挂点 |
| 圣洁骑士的凰刃 | 每色有独立发光贴图，亮度轨道 5.8 秒。另有三层模式 7 的流光 | 与双手款分别读取贴图和几何，流动纹理 4 秒循环 |
| 侵蚀巨怪罩帽 | 每体型一层常规透明材质和两层流光。流动轨道 3 秒、91 个关键帧 | 按种族、体型和客户端明确的兼容关系找到对应几何，附着到头部挂点 11。未选中的子网格 2702 不参与 |
| 畸变指挥官护手 | 子网格 401 的主材质引用独立发光贴图，亮度轨道 3.333 秒 | 在原有骨骼蒙皮表面应用贴图。材质表还提供第 4 类贴图，但本件子网格未引用，不额外叠加。机械侏儒两种体型按原规则隐藏 |
| 具象恐惧护胸 | 子网格 2201 仅有底色和环境反射。共享模型另有发光子网格 402，属于其他部位 | 保留客户端反射图，不能将 402 的光效挪到胸前。[BUG-156](preview-fixes.md) 已去除额外布面流光 |
| 虚空编织者护腿 | 使用角色图集，无独立模型、发光材质或关联的装备法术 | 保留角色贴图，已去除额外布面流光 |

原始导出只读取显示记录中的主贴图。本轮通过 [ItemDisplayInfoModelMatRes](https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions/ItemDisplayInfoModelMatRes.dbd) 按显示编号、模型槽位和贴图类型找回其他材质。取同材质的唯一漫反射文件，遇到未识别的材质、着色器或绑定就停止。手持和护手共 12 色找到了独立发光贴图。罩帽 4 色另有独立流光，共 16 色有客户端动画依据。

核对 [ItemDisplayInfo](https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions/ItemDisplayInfo.dbd) 的物品视觉、粒子颜色与状态、收起和拔出时的法术视觉记录，24 项均为零。再沿 [ItemXItemEffect](https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions/ItemXItemEffect.dbd) 与 [ItemEffect](https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions/ItemEffect.dbd) 检查，四件护甲没有额外关联。两件手持各有一项装备效果，法术号为 1309762、1310252，不将战斗触发效果作为常驻发光。对应的 115 个模型逐一检查了 MD21 内的灯光、飘带和粒子发射器计数，均为零。

## 复现和核对

先准备[首轮资源](model-notes.md)，然后在仓库根目录运行以下命令。第一条生成本机光效文件，第二条从客户端重取元数据与几何，对照已生成的索引和图层，检查贴图容器头与长度。

```powershell
node design-plans/req228-collection/export-fx.cjs
node design-plans/req228-collection/export-fx.cjs --check
```

两步均已通过。文件仅位于 `%LOCALAPPDATA%/WoWButler/preview/req228/12.1.7.71423/fx/`，共 196 个文件约 5.18 MiB，不含新版卡面。164 份几何文件含 496 个绘制层、31,420 个三角形，30 个纹理文件供不同图层复用。其余两份为运行时索引和本机核对记录。角色沿用此前已验证的动作数据，原商栈包保持不变。

- `index.json` 的 `refs` 按试穿键和体型编号指向图层，手持统一使用 `all`。每份图层保留原着色器号、混合模式、贴图、UV 与关键帧，两张纹理分别取 `vertices` 的 UV 和 `uv2`。
- `materials` 提供原材质引用的环境反射图 `env`、可选发光图 `emissive` 与发光强度轨道 `alpha`。时间以毫秒计。发光强度来自第三个采样器的权重，独立于第二张图的 UV 运动。
- `audit.json` 保留原物品号、显示记录、各类替换贴图号、子网格及体型数。它不需要传到浏览器。效果颜色、亮度与混合在网页端近似呈现，未经游戏内逐帧比对。
