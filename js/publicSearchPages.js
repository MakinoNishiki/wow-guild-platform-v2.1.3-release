// 仅列访客可直接使用的公开入口。服务端和前端共用正式地址与页面说明。
const PublicSearchPages = {
  home: {
    path: '/', route: '#/home', title: '魔兽管家｜魔兽世界玩家的冒险手册与公会大厅',
    description: '魔兽管家是魔兽世界玩家的工具站和公会大厅。查副本掉落、排团队战术、管理装备心愿单，也能看官方蓝帖、查时光徽章价格、逛家宅和体验职业与专精测试。'
  },
  lootdrop: {
    path: '/library/loot/', route: '#/lootdrop', label:'副本掉落', title: '副本掉落｜团队副本与大秘境｜魔兽管家',
    description: '按赛季、首领和装备部位查询团队副本与大秘境掉落，浏览装备属性和外观。'
  },
  sets: {
    path: '/library/sets/', route: '#/lootdrop', label:'套装一览', title: '套装一览｜职业套装与专精效果｜魔兽管家',
    description: '按赛季、职业和专精查询套装部件与套装效果。'
  },
  decor: {
    path: '/housing-decor', route: '#/house/decor', title: '魔兽世界家宅家具图鉴｜获取方式与价格｜魔兽管家',
    description: '查询魔兽世界家宅家具的获取方式、商人和参考价格，按来源、风格或摆放环境筛选装饰，把想收集的家具加入方案单。'
  },
  rankings: {
    path: '/rankings', route: '#/rankings', title: '魔兽世界排行榜｜全球与国服名人堂、大秘境与 PvP｜魔兽管家',
    description: '查看烈毒之渊全球名人堂和国服名人堂的公会排名、服务器与完成时间。也可按服务器、地下城或竞技赛制查询国服大秘境和 PvP 成绩。'
  },
  tactics: {
    path: '/raid-planner/', title: '乌拉特克战术规划器｜魔兽管家',
    description: '导入团队出战名单，编辑史诗乌拉特克全程站位、搬蛋分工与减伤安排，回放机制并导出团队作业。'
  },
  trial: {
    path: '/trial/', title: '职业与专精测试｜雾中的车辙｜魔兽管家',
    description: '在东瘟疫之地护送一车药，跟随选择找到适合你的魔兽世界职业专精，并把冒险手记分享给朋友。'
  },
  fonts: {
    path: '/font-manager/', title: '魔兽世界国服字体管理器｜字体预览与替换｜魔兽管家',
    description: '切换魔兽世界国服正式服、无限服和怀旧服，预览任务、聊天、姓名板和战斗数字字体，检查角色名缺字，按游戏版本应用或恢复字体。'
  }
};
if (typeof module !== 'undefined' && module.exports) module.exports = PublicSearchPages;
