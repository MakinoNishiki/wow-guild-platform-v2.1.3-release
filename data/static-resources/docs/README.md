# 固定资源清单

```text
static-resources/
├── manifest.json       # 固定版本、下载根地址、原包指纹和逐文件指纹
└── docs/README.md      # 清单约束与维护入口
```

清单由已校验原件生成，文件按相对路径排序，使用单行 JSON；生成内容不手工改写。每个文件记录 path/group/bytes/sha256/archive；总数与总字节数必须吻合。只记录五类指定二进制，许可及来源说明保留原位置。

`20261203-v1`：4,925 个文件、1,294,408,468 字节。固定版本不覆盖，资源更新须发布新版本及其完整清单；不可把下载根地址改为可变的 latest 目录来绕过版本缺失。

2026-12-03：REQ-220 初始清单；生成入口为 `scripts/resources/inventory.cjs --initial`。用户不修改 `.gitignore` 的要求由本地 `info/exclude` 与暂存门禁承接。
