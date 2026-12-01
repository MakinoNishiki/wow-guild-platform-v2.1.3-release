# 办公字体原件

这里存放可直接应用到游戏的办公字体原件。字体管理器根据字体目录中的语种，将这些家族列入简中、繁中或外文。页面在应用所选字体时单独读取对应原件。每个 TTF 均保留发行者的原始字形、版本、家族名和内嵌版权信息。每款字体对应的完整版权声明与 SIL Open Font License 1.1 位于同名的 `licenses/*.txt`。

- 文件与熟悉的办公字体名称之间的对应关系见 [分类映射](../fonts-office.js)。原件下载地址和 SHA-256 见 [来源索引](../font-install-sources.js)，家族主页及官方许可地址见 [字体目录](../font-review-data.js)。
- Source Sans Pro Regular 来自 Adobe 原始发行版 2.020。微软的 Office 云字体清单也列有这个家族、字重和版本。[Adobe 发行版](https://github.com/adobe-fonts/source-sans/tree/778e10a3656a899e0bc9f8a54d50a1ab4ba55308) · [微软 Office 云字体清单](https://support.microsoft.com/en-us/office/fonts/cloud-fonts-in-office)
- Arimo、Tinos、Cousine 分别按与 Arial、Times New Roman、Courier New 的度量兼容关系标注。本站原件与 Windows 对应常规字重的可打印 ASCII 字宽及升降部度量经过核对。[Fontconfig 度量映射](https://chromium.googlesource.com/external/fontconfig/+/refs/heads/main/conf.d/30-metric-aliases.conf)
- 本站版本 Carlito 1.104 与 Calibri 6.23 的行高度量有差异。Caladea 1.001 与 Cambria 6.99 的部分字符宽度有差异。两组均标为「风格参考」。[Carlito 度量记录](https://github.com/google/fonts/issues/9720) · [Caladea 度量记录](https://github.com/huertatipografica/Caladea/issues/4)
- 「风格参考」可按常见办公字体的名字找到同类字形。中文黑体与宋体分别提供简、繁地区版本。朱雀仿宋沿用作者发行包里的常规 TTF。Consolas 对应的 Inconsolata 由作者列明设计渊源。[朱雀仿宋发行版](https://github.com/TrionesType/zhuque/releases/tag/v0.212) · [Inconsolata 作者说明](https://levien.com/type/myfonts/inconsolata.html)

更新原件时同步核对许可，运行 `node scripts/verify-font-library.cjs`，校验每款文件与目录样张所标识的 SHA-256。
