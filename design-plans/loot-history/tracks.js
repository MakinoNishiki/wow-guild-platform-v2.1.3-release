// 赛季归档，按当时的数字呈现。与正式站当前赛季的掉落、测算和存档完全隔离。
(function () {
  'use strict';
  const names = ['探索者','冒险者','老兵','勇士','英雄','神话'];
  const ref = (title, url) => ({title,url});
  const wiki = (series,n) => ref('当季装等表', 'https://warcraft.wiki.gg/wiki/' + series + '_Season_' + n);
  const blizz = (title,n) => ref(title,'https://worldofwarcraft.blizzard.com/en-us/news/' + n);
  const cn = (title,n) => ref(title,'https://wow.blizzard.cn/news/' + n + '/');
  const method = (title,slug) => ref(title,'https://www.method.gg/guides/' + slug);
  const icy = (title,slug) => ref(title,'https://www.icy-veins.com/wow/' + slug);
  const raids = (lfr,normal,heroic,mythic) => ({lfr,normal,heroic,mythic});
  // 按历史逐级表切出交叠区。层数对应的轨道单独列出，禁止用当前装等反推玩家的轨道。
  const tracks = (points, lengths) => lengths.map((n,i) =>
    ({name:names[i+6-lengths.length],levels:points.slice(i*4,i*4+n)}));
  const base = s => s.map(({name,levels})=>({name,levels:levels.slice(0,name==='英雄'||name==='神话'?6:8)}));
  const df2 = tracks([376,379,382,385,389,392,395,398,402,405,408,411,415,418,421,424,428,431,434,437,441,444,447],[8,8,8,8,5,3]);
  const df3 = tracks([415,418,421,424,428,431,434,437,441,444,447,450,454,457,460,463,467,470,473,476,480,483,486,489],[8,8,8,8,6,4]);
  const df4 = tracks([454,457,460,463,467,470,473,476,480,483,486,489,493,496,499,502,506,509,512,515,519,522,525,528],[8,8,8,8,6,4]);
  const tww1 = tracks([558,561,564,567,571,574,577,580,584,587,590,593,597,600,603,606,610,613,616,619,623,626,629,632,636,639],[8,8,8,8,6,6]);
  const tww2 = tracks([597,600,603,606,610,613,616,619,623,626,629,632,636,639,642,645,649,652,655,658,662,665,668,671,675,678,681,684],[8,8,8,8,8,8]);
  const tww3 = tracks([642,645,649,652,655,658,662,665,668,671,675,678,681,684,688,691,694,697,701,704,707,710,714,717,720,723,727,730],[8,8,8,8,8,8]);
  const mid1 = tracks([220,224,227,230,233,237,240,243,246,250,253,256,259,263,266,269,272,276,279,282,285,289],[6,6,6,6,6]);
  const valor = [{name:'勇气点数',levels:[376,379,382,385,389,392,395,398,402,405,408,411,415],
    ratings:[0,0,0,0,0,0,600,1000,1000,1400,1700,2000,2400]}];
  // 独立编码结算与宝库的起始轨道和等级。V 老兵、C 勇士、H 英雄、M 神话。
  function rewards(list,drops,vaults) {
    const decode = code => {
      const name = {V:'老兵',C:'勇士',H:'英雄',M:'神话'}[code[0]];
      const rank = Number(code.slice(1));
      return [list.find(t=>t.name===name).levels[rank-1],name,rank];
    };
    const weekly = vaults.split(' ');
    return drops.split(' ').map((code,i)=>{
      const [drop,dropTrack,dropRank] = decode(code);
      const [vault,vaultTrack,vaultRank] = decode(weekly[i]);
      return {level:i+2,drop,dropTrack,dropRank,vault,vaultTrack,vaultRank};
    });
  }
  const modern = list => rewards(list,'C2 C2 C3 C4 H1 H1 H2 H2 H3','H1 H1 H2 H2 H3 H4 H4 H4 M1');
  const interruption = ref('国服停运与回归','https://finance.sina.com.cn/tech/discovery/2024-08-01/doc-inchavup5104986.shtml');
  const reentry = cn('国服前夕开放',24117138);
  const dfChanges = blizz('地下城难度与奖励调整',24072151);
  const data = {
    df1: {
      title:'巨龙时代 第1赛季',patch:'10.0',phase:'勇气点数 · 全球赛季',
      rule:'大秘境装备可用勇气点数升至 13/13，7 级起有评分要求，升至 415 需 2400 分。',
      note:'国服仅经历前段。团本掉落不走勇气升级，宝库 418、421 已超过升级上限。',
      tracks:valor,raidLevels:raids('376–385','389–398','402–411','415–424'),
      keystones:[376,376,379,379,382,385,385,389,392,392,392,392,395,398,398,402,402,405,405].map((drop,i)=>{
        const vault=[382,385,385,389,389,392,395,395,398,402,405,408,408,411,415,415,418,418,421][i];
        return {level:i+2,drop,vault,dropTrack:valor[0].name,dropRank:valor[0].levels.indexOf(drop)+1,
          vaultTrack:vault>415?null:valor[0].name,vaultRank:valor[0].levels.indexOf(vault)+1||null};
      }),
      sources:[ref('勇气与评分','https://warcraft.wiki.gg/wiki/Valor'),ref('钥石与宝库','https://www.wowhead.com/guide/dungeons/dragonflight-season-1-mythic-plus'),wiki('Dragonflight',1),interruption]
    },
    df2: {
      title:'巨龙时代 第2赛季',patch:'10.1',phase:'10.1.5 起 · 国际服',
      rule:'飞珑石与暗影烈焰纹章。赛季初最高为英雄 5/5，10.1.5 追加神话 3 级。',
      note:'国服停运期间。原生 441、444、447 可追溯神话轨道，英雄升到 441 仍是英雄。450 超出轨道。',
      tracks:df2,earlyTracks:df2.slice(0,5),raidLevels:raids('402–411','415–424','428–437','441–450'),
      keystones:rewards(df2,'V1 V2 V2 V3 V3 V4 V4 C1 C1 C2 C2 C3 C3 C4 C4 H1 H1 H2 H2','C1 C2 C3 C3 C4 C4 H1 H1 H2 H2 H3 H3 H4 H4 M1 M1 M2 M2 M3'),
      sources:[blizz('统一升级机制',23923485),blizz('10.1.5 追溯规则',23968772),wiki('Dragonflight',2),icy('钥石与宝库','dragonflight-mythic-plus-season-2-guide'),icy('团本掉落','aberrus-the-shadowed-crucible-raid-guide-for-dragonflight'),interruption]
    },
    df3: {
      title:'巨龙时代 第3赛季',patch:'10.2',phase:'梦境纹章 · 国际服',
      rule:'飞珑石与梦境纹章。英雄增加至 6 级，神话增加至 4 级。',
      note:'国服停运期间。按当时的钥石层数查询，最高奖励对应 +20。',
      tracks:df3,raidLevels:raids('441–450','454–463','467–476','480–489'),
      keystones:rewards(df3,'V1 V2 V2 V3 V3 V4 V4 C1 C1 C2 C2 C3 C3 C4 C4 H1 H1 H2 H2','C1 C2 C3 C3 C4 C4 H1 H1 H2 H2 H3 H3 H3 H4 H4 H4 M1 M1 M2'),
      sources:[blizz('10.2 升级变化',24017505),dfChanges,wiki('Dragonflight',3),icy('团本掉落','amirdrassil-the-dreams-hope-raid-guide-for-dragonflight'),interruption]
    },
    df4: {
      title:'巨龙时代 第4赛季',patch:'10.2.6',phase:'觉醒赛季 · 全球规则',
      rule:'飞珑石与觉醒纹章。钥石难度重排，+10 起宝库为神话 2/4。觉醒团本掉落与青铜锭兑换分开。',
      note:'国服回归时已在地心之战前夕。兑换装备通常 12 级至 528，部分极稀有可达 14 级至 535。',
      tracks:df4,raidLevels:raids('480–489','493–502','506–515','519–528'),
      keystones:rewards(df4,'C2 C3 C3 C4 C4 H1 H1 H2 H2','H2 H2 H3 H3 H4 H4 M1 M1 M2'),
      sources:[dfChanges,method('钥石与宝库','dragonflight-season-4-end-of-dungeon-and-great-vault-rewards'),method('青铜锭兑换','antique-bronze-bullion-dinar-vendor-location-in-dragonflight-season-4'),icy('觉醒团本','awakened-raids-guide/'),wiki('Dragonflight',4),reentry]
    },
    tww1: {
      title:'地心之战 第1赛季',patch:'11.0',phase:'神勇石与纹章',
      rule:'神勇石与先驱纹章。前四条轨道各 8 级，英雄、神话各 6 级。',
      note:'当季 +10 结算英雄 2/6，宝库神话 1/6。装等沿用当季数值。',
      tracks:tww1,raidLevels:raids('584–593','597–606','610–619','623–632'),
      keystones:rewards(tww1,'C1 C1 C2 C3 C4 H1 H1 H2 H2','C4 H1 H1 H2 H2 H3 H4 H4 M1'),
      sources:[cn('第1赛季日程与奖励',24117143),method('钥石与宝库','the-war-within-season-1-end-of-dungeon-and-great-vault-rewards'),icy('升级轨道','news/tww-gearing-guide/'),icy('团本掉落','nerubar-palace-raid-guide/')]
    },
    tww2: {
      title:'地心之战 第2赛季',patch:'11.1',phase:'涡轮加速 · 2025 年 5 月 15 日起',
      rule:'神勇石与安德麦纹章。英雄上限由 665 提至 671，神话由 678 提至 684。',
      note:'赛季初英雄和神话均为 6 级。活动开放后各增加 2 级，未改变初始掉落档。',
      tracks:tww2,earlyTracks:base(tww2),raidLevels:raids('623–632','636–645','649–658','662–671'),
      keystones:modern(tww2),sources:[cn('国服涡轮加速',24195999),wiki('The_War_Within',2),method('钥石与宝库','the-war-within-season-2-end-of-dungeon-and-great-vault-rewards')]
    },
    tww3: {
      title:'地心之战 第3赛季',patch:'11.2',phase:'11.2.5 · 2025 年 10 月 9 日起',
      rule:'神勇石与虚灵纹章。英雄上限由 710 提至 717，神话由 723 提至 730。',
      note:'10 月 9 日英雄和神话由 6 级增至 8 级，10 月 23 日才解除纹章上限。按压缩前装等展示。',
      tracks:tww3,earlyTracks:base(tww3),raidLevels:raids('671–678','684–691','697–704','710–717'),
      keystones:modern(tww3),sources:[cn('国服涡轮加速',24230698),cn('版本更新时间',24229033),wiki('The_War_Within',3),method('钥石与宝库','the-war-within-season-3-end-of-dungeon-and-great-vault-rewards')]
    },
    mid1: {
      title:'至暗之夜 第1赛季',patch:'12.0',phase:'曙光纹章 · 压缩后',
      rule:'五条轨道各 6 级，使用对应曙光纹章和金币。英雄上限 276，神话上限 289。',
      note:'12.0.5 起，符合条件的满级武器和饰品可用晋升虚空核心额外升至英雄 285 或神话 298。',
      tracks:mid1,raidLevels:raids('233–243','246–256','259–269','272–282'),
      keystones:modern(mid1),sources:[wiki('Midnight',1),method('首领与钥石','midnight-season-1-dungeon-raid-and-great-vault-rewards'),cn('虚空熔炉',24271858),ref('晋升装等','https://news.17173.com/content/05142026/215111402.shtml')]
    }
  };
  if (typeof module === 'object' && module.exports) module.exports = data;
  else window.WBHistoryTracks = data;
})();
