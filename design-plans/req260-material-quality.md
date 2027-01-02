# REQ-260 制作材料品质 · 独立对照稿

## 设计语言

- 审计范围为家宅房屋 → 家宅图鉴 → 制造家具详情的直接材料、基础原料和加工明细。基于 e666589 与单独待验的材料图标稿 jan02-integrate。保留原版预览，不改正式站。
- 依据为 DESIGN.md「物品图标品质描边（REQ-179）」、UI 设计规范 v2 §4.6、§8、§9。复用 css/main.css 的 --item-quality-0 至 7、js/decorDict.js 的 QUALITY_NAMES 和 css/decor-public.css 的 .dh-q0 至 7。桌面优先与既有动效约束属已知取舍。品质描边没有其他豁免。
- 已测量。index.html 的 #page-decor 由 js/app.js 的 ensureDecorMounted 挂载 js/decorData.js。图标稿 showMaterialIcons 使用物品编号找图，recipeHtml 生成三处名词。来源为同版客户端的 Item.IconFileDataID 和 ItemSparse.OverallQualityID。家具自身已有 .dh-modal-icon[data-item-quality] 和 .dh-modal-title.dh-q*。

## 问题清单

|序号|问题|证据|修正|范围|置信|
|---|---|---|---|---|---|
|1|材料图标没有标示自身品质|DESIGN.md 要求新物品图标共用品质边框。图标稿 js/decorData.js 的 showMaterialIcons 仅填 src，css/decor-public.css 第 318 行的图标选择器固定中性边框。材料行和加工明细都经过此路径|用材料编号查物品品质，将 data-item-quality 设置在材料图上，默认边框仅兜底|三组材料图标|高|

## 建议与验收

优先修正第 1 项。运营希望辨认材料品质。沿用家宅图鉴和站内装备图标的物品稀有度，避免将可选制造星级、家具等级或图标本身当成物品品质。原先图标稿中物品名为正文色。试用图标标准色细边与同色系名称，避免新增行或误导为按钮，图标及名词上可查品质中文。蓝紫小字需按暗底对比度实测适度提亮。数量仍为 --gold，加工步骤动词、数量和备注仍用原色。纯描边占地相同但 20px 缩略图中的识别范围更小。受益人群为看配方的玩家，识别效率改善尚未实测。

1. scripts/decor/recipe-icons.py、js/decorRecipeIcons.json、scripts/decor/export-recipe-icons.cjs 按 ID 合并小索引。核对构建、热修、同名可替代项。原 PNG、清单和配方数据不变。大表、证据和截图留在仓库外的本机预览目录。
2. js/decorData.js、css/decor-public.css 只给明确品质的材料着色。质量信息缺失用中性样式，图片失败保留文字。数量、加工说明、总行宽不变。明细折叠和统计沿用原逻辑，不引入点击事件或后台写入。
3. scripts/decor/test_recipe_icons.py 与 verify-recipes.cjs 检查完整图包、同图不同品质、文字可读性、首次加载、失败、重试和折叠。Chrome 核验 14624 与 2460，分别对照加工和同屏四种品质。无保存、登录和数据库变更。仅供本机点验。
