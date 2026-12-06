# 合成数据库初始化

init.sh仅由本轮全新官方Postgres容器entrypoint运行，创建Auth开发所需角色和auth schema，使用本轮随机合成密码。没有生产主机/URI/文件引用；禁止手工在生产执行。之后迁移由官方Auth镜像原生执行，既有生产schema不复制。

依赖：stack.py把此文件只读挂入全新db服务；contracts的会话老化由stack固定SQL限制到该库的合成old账号。此目录不是生产sql迁移，不新增业务表。
# 网站接入增量夹具

本目录新增 website.cjs、website-browser.cjs、website-security-browser.cjs、website-edges-browser.cjs，仅真实主站/SDK+合成 HTTP 接口检查，说明见 [website.md](website.md)。incremental.py/cjs 使用既有 stack 护栏与固定官方镜像，仅补未执行的原生时间/重发/请求限流合同；本轮尚未运行，不把语法/调度单元测试称为原生通过。

