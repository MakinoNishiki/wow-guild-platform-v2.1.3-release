# 字体管理器的中文选字与覆盖标识

基线为 `da7d7fc` 的公开页面 `/font-manager/`。用户要在国服聊天、任务和角色名里挑到喜欢的字形，并能判断简繁混排是否适用。

| 界面审计发现 | 可复核的依据 | 本次改动 |
| --- | --- | --- |
| 首次选择只有 14 个简中家族。 | 基线目录共 248 家族，其中简中 14、繁中和香港繁中 23、外文 211。列表初始条件为来源语种「简中」。 | 增补有原文件、许可、字形覆盖和场景样张的中文家族，允许按风格浏览。 |
| 列表只显示名字，判断混排需逐项点开。 | 旧版已有 `s`、`b` 两项实测计数。24 个家族通过简中测试，22 个通过繁中测试，15 个两组全部通过。其中包含多个繁中来源家族。 | 行内标记、按覆盖筛选与排序，都使用选中字面同一份测试结果。满分并列。来源语种与实测覆盖分别呈现。 |
| 办公字体要先读取电脑再查找。 | 先前交互稿的「读取电脑字体」要求授权，返回结果还取决于用户安装了哪些字面。用户要求直接在原有三个语种分类里选用。 | 移除电脑字体读取和单独的办公字体分类。所有内置字体按家族的来源语种进入简中、繁中或外文。列表标注熟悉的 Word 名称和实际字体，复用现有预览及应用入口。 |

保留深色面板、已有金色当前选项、统一场景尺寸和按需读取样张。简中按 GB 2312 的 6,763 字、繁中按 Big5 常用区的 5,401 字逐字核对；合并去重为 8,836 字。生僻角色名继续用「检查角色名」单独验证。

验收沿现有公开入口，核对跨来源查找、并列满覆盖结果、缺字名字、样张延迟加载、免系统字体授权选择办公字体、隔离目录内的应用及原件恢复。[微软字体再分发说明](https://learn.microsoft.com/en-us/typography/fonts/font-faq) · [Microsoft 365 云字体](https://support.microsoft.com/en-us/office/fonts/cloud-fonts-in-office)

## 2026-12-01 本机结果

从首页进入「字体管理器」，在左栏将「字表覆盖」切到「简繁均全」。也可直接[打开简繁覆盖榜](http://127.0.0.1:65418/font-manager/?coverage=both)。详情中输入自己的角色名，可以单独检查常用字表以外的字。

| 按字体来源 | 变更前 | 本次增加 | 变更后 |
| --- | ---: | ---: | ---: |
| 简中 | 14 | 7 | 21 |
| 繁中（含香港） | 23 | 8 | 31 |
| 外文 | 211 | 4 | 215 |
| 合计 | 248 | 19 | 267 |

39 款覆盖整份简中常用字表，35 款覆盖整份繁中常用字表，28 款两表均全。按覆盖排序时，先比 8,836 个测试字的实际命中数，同分再按字体映射到的 Unicode 统一表意文字码点数排列。仙人掌明體（Cactus Classical Serif）为 54,672，朱古力黑體为 31,665，霞鹜文楷为 30,512，源泉圓體为 29,978。区域字形和个人字形偏好可通过实际样张比较。[统一表意文字属性表](https://www.unicode.org/Public/17.0.0/ucd/PropList.txt)

- 每个新增家族均保留作者发布源、SIL OFL 1.1 许可、原件 SHA-256 和从该原件渲染的字体及游戏场景样张。原有 211 个外文家族已按 Google Fonts 分类补充风格。
- 全库校验逐一对照目录计数和样张字形表。Chrome 核对覆盖榜排序、中文别名和圆体筛选、慢载和重试、390 像素视口及仅加载当前样张。
- Chrome 从作者站下载源泉圓體并写入隔离目录，回读的字节与目录指纹一致。刷新后在网页点击「删除已应用字体」，恢复先前文件。另用隔离目录回归五个游戏版本的切换、应用与恢复。游戏客户端内显示待玩家点验。

### 在语种分类中选用办公字体

在简中搜索「微软雅黑」、在繁中搜索「新細明體」或在外文搜索「Calibri」。点击结果即可预览。「全部」可跨语种搜索。列表给出实际应用的字体，区分 Office 同款家族、版式兼容与风格参考。选中已有字库里的家族会沿用它在简中、繁中或外文分类的样张、缺字数据和应用记录。浏览器无需扫描系统字体，自备字体仍可手动导入。[打开本机字体管理器](http://127.0.0.1:65418/font-manager/)

15 个提供站内原件的家族归入简中 4 款、繁中 2 款、外文 9 款，已包含在上表 267 款之内。微软云字体清单列出的 Adobe Source Sans Pro Regular 2.02 对应站内收录的 2.020 原件。其余 14 款分别提供版式兼容或风格相近的开源选择。站内原件共 105.7 MiB，按需下载单个文件，各自附完整的授权与版权声明。逐项验证 15 个字体文件的长度、SHA-256 及对应的许可文件。[映射与来源依据](../font-manager/office/README.md)

Chrome 从旧评审链接进入全库，核对三个语种列表的并集覆盖完整目录，每个字体只出现在一个语种中。选字与预览按需加载样张。在外文列表点击「应用到游戏」后，读取本站的 Source Sans Pro，验证隔离目录文件指纹。刷新后选择「删除已应用字体」恢复原文件。另验证传输内容不符时禁止写入，点击重试能应用 Carlito。

本次无 SQL。字体改动已随 `161f68b` 推送。12 月 2 日运营确认「字体管理器已经走查过了，没问题」，本轮点验通过。该提交的独立部署任务已取消，生产发布状态单独跟踪。[部署记录](https://github.com/MakinoNishiki/wow-guild-platform-v2.1.3-release/actions/runs/46674969935) · [简繁覆盖榜截图](../docs/evidence/req215-font-coverage.png) · [原分类内选用办公字体截图](../docs/evidence/req215-font-office.png)


## 2026-12-02 字体原件与正式服简中槽位

运营重新打开验收。上线前的两项遗漏为 BUG-140 和 BUG-141。旧交互给外链失败的玩家显示「下载作者原件」，用户还需解压选文件。旧用途名照搬竞品的场景分类，漏掉多个控件共享同一字体文件的行为。

### 在玩家端的变化

三个语种中的 267 款字体沿用原家族、原样张和原始 SHA-256。原有 15 份办公字体继续使用原路径，补齐其余 252 份完整游戏字体和对应许可，压缩发行的字体在入库时取出。列表和场景预览仍按需加载，玩家在已经授权的游戏目录点「应用到游戏」并确认即可。网络错误或校验失败可在同一按钮重试。自备字体目录仍是独立的可选入口。

应用下拉框、确认框、写入回执和当前文件卡按文件解释用途。已有备份仍以原文件名寻址。正式服简中参考如下，插件可覆盖默认字体，其他版本单独提示以客户端为准。

| 文件 | 对应依据 |
| --- | --- |
| ARKai_T.TTF | SystemFont_World、SystemFont_Med1、QuestFont_Large、GameTooltipHeader 的简中成员。玩家实测角色选择及部分任务界面也受影响。 |
| ARHei.TTF | ChatFontNormal 和 ChatFontSmall 分别继承 NumberFont_Shadow_Med 和 NumberFont_Shadow_Small，两者的简中成员均用此文件。Tooltip_Med 和 Tooltip_Small 也使用它。 |
| ARKai_C.TTF | 包括正式服 PriceFont、SystemFont_Outline 的简中成员及战斗数字用途。 |
| FRIZQT__.TTF | SystemFont_World、SystemFont_Med1 等字体的 roman 成员。 |
| ARIALN.TTF | PriceFont、NumberFont_Shadow_Med 等字体的 roman 成员。 |

[暴雪界面共享字体定义](https://github.com/Gethe/wow-ui-source/blob/24eddc041c9e1a3786a55c0e7609965af6f71be8/Interface/AddOns/Blizzard_Fonts_Shared/Shared/Fonts.xml) · [正式服聊天继承的字体定义](https://github.com/Gethe/wow-ui-source/blob/24eddc041c9e1a3786a55c0e7609965af6f71be8/Interface/AddOns/Blizzard_Fonts_Shared/Mainline/Fonts.xml) · [界面数字与价格定义](https://github.com/Gethe/wow-ui-source/blob/24eddc041c9e1a3786a55c0e7609965af6f71be8/Interface/AddOns/Blizzard_Fonts_Shared/Mainline/GameFonts.xml)

### 复核与发布

- 已发布的是此前推送的 `161f68b`。第一次生产任务在 Deploy 步骤取消，重跑的中国站任务成功。回取正式站目录、安装脚本、分类脚本与 Carlito 原件，核对版本和内容。Chrome 从正式站的外文列表选 Carlito，应用至隔离目录后核对哈希并删除恢复。[发布任务与两次尝试](https://github.com/MakinoNishiki/wow-guild-platform-v2.1.3-release/actions/runs/46674969935)
- 本次补丁在本机公开入口以隔离目录逐款点选 267 个家族，确认应用，回读 SHA-256，再删除并核对原文件；全程无站外字体请求。分别验证过得意黑、寒蝉团圆体、隨峰體 Plus 的压缩发行原件，中文界面和中文聊天两个槽位分别写入与恢复。另覆盖五版本切换、取消授权、文件损坏和重试。真实游戏目录只读核对，插件每个控件的最终字体仍取决于插件设置。
- 复核命令为 `node scripts/verify-font-library.cjs`、`node scripts/verify-font-review-install.js`、`node scripts/verify-font-preview-resilience.cjs`。启动本站后，执行 `node scripts/verify-font-catalog-install.cjs http://127.0.0.1:65418/font-manager/` 可重跑逐款点击。
- 本次无 SQL，本地补丁待运营点验、提交和发布。[本机交互稿](http://127.0.0.1:65418/font-manager/)
