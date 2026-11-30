(function () {
  'use strict';
  const schema = 'wb-tank-events/1';
  const report = 'YNn3RvaJHy2Fz9fC';
  const specs = ['德鲁伊·守护', '死亡骑士·鲜血', '战士·防护', '圣骑士·防护', '武僧·酒仙', '恶魔猎手·复仇'];
  const protection = new Set([22812, 61336, 871, 6940, 102342, 33206, 48707, 48792]);
  const extras = { 48707: '反魔法护罩', 48792: '冰封之韧', 55233: '吸血鬼之血' };
  const abilities = new Set([...protection, 55233, 22842]);
  const byId = (id) => TacticsAssignment.spellById.get(id);
  const spellName = (id) => byId(id)?.name || extras[id] || String(id);
  const stamp = (ms) => {
    const sec = Math.max(0, Math.floor(ms / 1000));
    return [Math.floor(sec / 60), sec % 60].map((v) => String(v).padStart(2, '0')).join(':');
  };
  const exact = (ms) => stamp(ms) + '.' + String(ms % 1000).padStart(3, '0');
  function calloutTime(ms) {
    const tenths = Math.round(ms / 100);
    return stamp(tenths * 100) + (tenths % 10 ? '.' + tenths % 10 : '');
  }
  const num = (n) => Math.round(n).toLocaleString('zh-CN');
  const fightKey = (f) => f.report + '/' + f.fight;
  const url = (f) => 'https://cn.warcraftlogs.com/reports/' + f.report + '?fight=' + f.fight + '&type=damage-taken';
  /* WCL 2026-11-21 / public report. Columns: pull-relative ms, event, spell, source, target, amount, absorbed. */
  const builtins = [
    {"report":"YNn3RvaJHy2Fz9fC","fight":1,"encounter":3492,"difficulty":5,"patch":"","start":1795264207757,"duration":64001,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15628,"on",55233,20,20],[25538,"on",22812,4,4],[25631,"off",55233,20,20],[26616,"on",61336,4,4],[26999,"cast",1298367,21,4],[27329,"hit",1298369,21,4,0,101191],[27666,"hit",1298369,21,4,0,101191],[28031,"hit",1298369,21,4,0,101191],[28340,"hit",1298369,21,4,73392,27800],[28672,"hit",1298369,21,4,100181,1011],[28987,"hit",1298369,21,4,100180,1011],[29335,"hit",1298369,21,4,100180,1011],[29663,"hit",1298369,21,4,100180,1011],[29990,"hit",1298369,21,4,89353,11839],[32638,"off",61336,4,4],[39545,"off",22812,4,4],[41052,"on",22842,4,4],[41052,"heal",22842,4,4,283267],[42094,"heal",22842,4,4,283267],[43074,"heal",22842,4,4,283268],[44049,"heal",22842,4,4,283267],[44049,"off",22842,4,4],[48304,"on",22842,4,4],[48304,"heal",22842,4,4,328947],[49052,"off",22842,4,4]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":2,"encounter":3492,"difficulty":5,"patch":"","start":1795264336112,"duration":107430,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15992,"on",55233,20,20],[25411,"on",22812,4,4],[25998,"off",55233,20,20],[26688,"on",61336,4,4],[27029,"cast",1298367,21,4],[27361,"hit",1298369,21,4,0,101411],[27687,"hit",1298369,21,4,0,106748],[28036,"hit",1298369,21,4,0,106748],[28356,"hit",1298369,21,4,0,106749],[28561,"on",22842,4,4],[28561,"heal",22842,4,4,0],[28690,"hit",1298369,21,4,0,106749],[29039,"hit",1298369,21,4,0,106749],[29390,"hit",1298369,21,4,0,106748],[29571,"heal",22842,4,4,0],[29725,"hit",1298369,21,4,0,105953],[30041,"hit",1298369,21,4,0,106826],[30577,"heal",22842,4,4,0],[31567,"heal",22842,4,4,0],[31567,"off",22842,4,4],[32688,"off",61336,4,4],[39424,"off",22812,4,4],[40408,"on",22842,4,4],[40408,"heal",22842,4,4,307004],[41392,"on",22842,4,4],[41392,"heal",22842,4,4,290441],[41418,"heal",22842,4,4,290441],[42408,"heal",22842,4,4,290442],[43432,"heal",22842,4,4,290441],[44411,"heal",22842,4,4,277588],[44412,"off",22842,4,4],[48395,"on",22842,4,4],[48395,"heal",22842,4,4,284650],[49392,"heal",22842,4,4,284651],[50400,"heal",22842,4,4,64020],[51388,"heal",22842,4,4,95959],[51388,"off",22842,4,4],[64552,"on",55233,20,20],[72695,"on",22842,4,4],[72695,"heal",22842,4,4,325705],[73703,"heal",22842,4,4,325704],[74570,"off",55233,20,20],[74726,"heal",22842,4,4,310273],[75713,"heal",22842,4,4,310273],[75713,"off",22842,4,4],[82578,"on",22812,4,4],[87711,"on",22842,4,4],[87711,"heal",22842,4,4,391482],[88705,"heal",22842,4,4,391482],[89763,"heal",22842,4,4,391482],[90711,"heal",22842,4,4,371634],[90711,"off",22842,4,4],[96416,"off",22812,4,4],[97048,"cast",1298367,21,20],[97382,"hit",1298369,21,20,402690,135107],[97482,"on",48707,20,20],[97716,"hit",1298369,21,20,0,537797],[98060,"hit",1298369,21,20,0,537797],[98391,"hit",1298369,21,20,268899,268898],[98391,"off",48707,20,20],[98491,"on",55233,20,20],[98724,"hit",1298369,21,20,268899,268898],[99026,"hit",1298369,21,20,256409,281388],[99357,"hit",1298369,21,20,215995,321802],[99724,"hit",1298369,21,20,174785,363012],[100057,"hit",1298369,21,20,268899,268898],[107291,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":3,"encounter":3492,"difficulty":5,"patch":"","start":1795264502761,"duration":101837,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15926,"on",55233,20,20],[25401,"on",22812,4,4],[25875,"off",55233,20,20],[27024,"cast",1298367,21,4],[27371,"hit",1298369,21,4,0,266927],[27598,"on",61336,4,4],[27697,"hit",1298369,21,4,0,106771],[28035,"hit",1298369,21,4,0,106771],[28352,"hit",1298369,21,4,0,106771],[28676,"hit",1298369,21,4,0,106771],[29020,"hit",1298369,21,4,15971,90800],[29358,"hit",1298369,21,4,106369,1074],[29527,"on",22842,4,4],[29527,"heal",22842,4,4,120468],[29685,"hit",1298369,21,4,0,107443],[30011,"hit",1298369,21,4,0,107443],[30514,"heal",22842,4,4,0],[31508,"heal",22842,4,4,0],[32508,"heal",22842,4,4,0],[32508,"off",22842,4,4],[33604,"off",61336,4,4],[39425,"off",22812,4,4],[44383,"on",22842,4,4],[44383,"heal",22842,4,4,374876],[45027,"on",22842,4,4],[45027,"heal",22842,4,4,234436],[45392,"heal",22842,4,4,234436],[46391,"heal",22842,4,4,234435],[47386,"heal",22842,4,4,203409],[48387,"heal",22842,4,4,104663],[48387,"off",22842,4,4],[52984,"on",22842,4,4],[52984,"heal",22842,4,4,260418],[53972,"heal",22842,4,4,260419],[54969,"heal",22842,4,4,0],[55985,"heal",22842,4,4,0],[55985,"off",22842,4,4],[60171,"on",55233,20,20],[70175,"off",55233,20,20],[93789,"on",55233,20,20],[95272,"on",48707,20,20],[96985,"cast",1298367,21,20],[97341,"hit",1298369,21,20,0,572124],[97679,"hit",1298369,21,20,454153,141810],[97679,"off",48707,20,20],[98008,"hit",1298369,21,20,538387,33737],[98338,"hit",1298369,21,20,371881,200243],[98666,"hit",1298369,21,20,225522,346602],[99001,"hit",1298369,21,20,0,572124],[99333,"hit",1298369,21,20,0,572124],[99675,"hit",1298369,21,20,0,572125],[100008,"hit",1298369,21,20,338601,233523],[101668,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":4,"encounter":3492,"difficulty":5,"patch":"","start":1795264741521,"duration":64274,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15826,"on",55233,20,20],[24734,"on",22812,4,4],[25803,"off",55233,20,20],[27006,"cast",1298367,21,4],[27359,"on",61336,4,4],[27360,"hit",1298369,21,4,0,105281],[27706,"hit",1298369,21,4,0,105280],[28030,"hit",1298369,21,4,24078,81202],[28351,"hit",1298369,21,4,98672,6609],[28713,"hit",1298369,21,4,104229,1052],[28714,"on",22842,4,4],[28714,"heal",22842,4,4,213797],[29036,"hit",1298369,21,4,0,105281],[29353,"hit",1298369,21,4,26895,78386],[29705,"hit",1298369,21,4,104229,1052],[29705,"heal",22842,4,4,127605],[30035,"hit",1298369,21,4,0,105281],[30705,"heal",22842,4,4,0],[31711,"heal",22842,4,4,0],[31711,"off",22842,4,4],[33363,"off",61336,4,4],[38745,"off",22812,4,4],[40354,"on",22842,4,4],[40355,"heal",22842,4,4,373757],[41371,"heal",22842,4,4,373756],[42357,"heal",22842,4,4,373757],[43359,"heal",22842,4,4,373756],[43359,"off",22842,4,4],[45133,"on",22842,4,4],[45133,"heal",22842,4,4,492370],[46147,"heal",22842,4,4,492370],[47139,"heal",22842,4,4,492370],[48155,"heal",22842,4,4,492371],[48155,"off",22842,4,4]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":5,"encounter":3492,"difficulty":5,"patch":"","start":1795264916522,"duration":125998,"tanks":[{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"},{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"}],"events":[[15521,"on",55233,20,20],[25111,"on",22812,4,4],[25537,"off",55233,20,20],[26959,"on",61336,4,4],[27006,"cast",1298367,21,4],[27348,"hit",1298369,21,4,0,105953],[27683,"hit",1298369,21,4,0,105953],[28026,"hit",1298369,21,4,0,105953],[28340,"hit",1298369,21,4,31906,74047],[28672,"hit",1298369,21,4,104894,1059],[29008,"hit",1298369,21,4,104894,1059],[29339,"hit",1298369,21,4,104894,1059],[29671,"hit",1298369,21,4,104893,1059],[30024,"hit",1298369,21,4,105759,1068],[30239,"on",22842,4,4],[30239,"heal",22842,4,4,297174],[31240,"heal",22842,4,4,0],[32222,"heal",22842,4,4,0],[32962,"off",61336,4,4],[33224,"heal",22842,4,4,0],[33224,"off",22842,4,4],[39085,"off",22812,4,4],[41074,"on",22842,4,4],[41074,"heal",22842,4,4,364675],[41946,"on",22842,4,4],[41946,"heal",22842,4,4,269479],[42096,"heal",22842,4,4,269478],[43076,"heal",22842,4,4,269479],[44075,"heal",22842,4,4,269478],[45080,"heal",22842,4,4,269478],[45080,"off",22842,4,4],[49627,"on",22842,4,4],[49627,"heal",22842,4,4,239226],[50626,"heal",22842,4,4,99252],[51632,"heal",22842,4,4,0],[52645,"heal",22842,4,4,0],[52645,"off",22842,4,4],[58388,"on",55233,20,20],[68403,"off",55233,20,20],[79831,"on",22812,4,4],[80675,"on",22842,4,4],[80675,"heal",22842,4,4,329880],[81698,"heal",22842,4,4,151285],[82676,"heal",22842,4,4,0],[83697,"heal",22842,4,4,0],[83697,"off",22842,4,4],[89167,"on",22842,4,4],[89167,"heal",22842,4,4,346433],[90169,"heal",22842,4,4,343830],[90417,"on",55233,20,20],[91185,"heal",22842,4,4,0],[92173,"heal",22842,4,4,0],[92173,"off",22842,4,4],[93843,"off",22812,4,4],[97012,"cast",1298367,21,20],[97357,"hit",1298369,21,20,372689,199436],[97694,"hit",1298369,21,20,566403,5721],[98030,"hit",1298369,21,20,529368,42756],[98115,"on",48707,20,20],[98375,"hit",1298369,21,20,0,572124],[98709,"hit",1298369,21,20,0,572125],[99072,"hit",1298369,21,20,152639,419485],[99072,"off",48707,20,20],[99381,"hit",1298369,21,20,572124,0],[99713,"hit",1298369,21,20,548262,23862],[100027,"hit",1298369,21,20,417850,154275],[100419,"off",55233,20,20],[107903,"on",22842,4,4],[107903,"heal",22842,4,4,334990],[108896,"heal",22842,4,4,334990],[109900,"heal",22842,4,4,178620],[110906,"heal",22842,4,4,0],[110906,"off",22842,4,4]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":6,"encounter":3492,"difficulty":5,"patch":"","start":1795265216034,"duration":80110,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15452,"on",55233,20,20],[25457,"off",55233,20,20],[25575,"on",22812,4,4],[26992,"cast",1298367,21,4],[27367,"hit",1298369,21,4,0,266871],[27544,"on",61336,4,4],[27689,"hit",1298369,21,4,0,106749],[28006,"hit",1298369,21,4,0,106748],[28343,"hit",1298369,21,4,0,106748],[28619,"on",22842,4,4],[28619,"heal",22842,4,4,0],[28671,"hit",1298369,21,4,0,106749],[29012,"hit",1298369,21,4,0,106748],[29336,"hit",1298369,21,4,0,106748],[29621,"heal",22842,4,4,0],[29686,"hit",1298369,21,4,0,106749],[30014,"hit",1298369,21,4,0,106748],[30620,"heal",22842,4,4,0],[31620,"heal",22842,4,4,0],[31620,"off",22842,4,4],[33565,"off",61336,4,4],[38228,"on",22842,4,4],[38228,"heal",22842,4,4,0],[39262,"heal",22842,4,4,0],[39573,"off",22812,4,4],[40230,"heal",22842,4,4,0],[41223,"heal",22842,4,4,262417],[41223,"off",22842,4,4],[42805,"on",22842,4,4],[42805,"heal",22842,4,4,321864],[43797,"heal",22842,4,4,321863],[44802,"heal",22842,4,4,321864],[45789,"heal",22842,4,4,321864],[45789,"off",22842,4,4],[55638,"on",55233,20,20],[56701,"on",22842,4,4],[56701,"heal",22842,4,4,394314],[57696,"heal",22842,4,4,394314],[58700,"heal",22842,4,4,394314],[59707,"heal",22842,4,4,5787],[59707,"off",22842,4,4],[65659,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":7,"encounter":3492,"difficulty":5,"patch":"","start":1795265504454,"duration":141024,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15529,"on",55233,20,20],[25245,"on",22812,4,4],[25535,"off",55233,20,20],[27037,"cast",1298367,21,4],[27375,"hit",1298369,21,4,0,266871],[27499,"on",61336,4,4],[27711,"hit",1298369,21,4,0,106748],[28041,"hit",1298369,21,4,0,106749],[28374,"hit",1298369,21,4,0,106749],[28694,"hit",1298369,21,4,0,106749],[29008,"on",22842,4,4],[29008,"heal",22842,4,4,0],[29038,"hit",1298369,21,4,0,106748],[29359,"hit",1298369,21,4,0,106748],[29712,"hit",1298369,21,4,0,106749],[30046,"heal",22842,4,4,0],[30049,"hit",1298369,21,4,0,106748],[31013,"heal",22842,4,4,0],[32032,"heal",22842,4,4,0],[32032,"off",22842,4,4],[33500,"off",61336,4,4],[39230,"off",22812,4,4],[42059,"on",22842,4,4],[42059,"heal",22842,4,4,375528],[43037,"heal",22842,4,4,375527],[44080,"heal",22842,4,4,288867],[45045,"heal",22842,4,4,288868],[45045,"off",22842,4,4],[46080,"on",22842,4,4],[46080,"heal",22842,4,4,231330],[47073,"heal",22842,4,4,197674],[48068,"heal",22842,4,4,64669],[49073,"heal",22842,4,4,231330],[49073,"off",22842,4,4],[54118,"on",22842,4,4],[54118,"heal",22842,4,4,313881],[55102,"heal",22842,4,4,216939],[56134,"heal",22842,4,4,0],[57100,"heal",22842,4,4,0],[57100,"off",22842,4,4],[58508,"on",55233,20,20],[68513,"off",55233,20,20],[81867,"on",22812,4,4],[82753,"on",22842,4,4],[82753,"heal",22842,4,4,374937],[83757,"heal",22842,4,4,374938],[84765,"heal",22842,4,4,111460],[85746,"heal",22842,4,4,0],[85746,"off",22842,4,4],[90743,"on",22842,4,4],[90743,"heal",22842,4,4,0],[91786,"heal",22842,4,4,0],[92768,"heal",22842,4,4,0],[93758,"heal",22842,4,4,260425],[93758,"off",22842,4,4],[95863,"off",22812,4,4],[96131,"on",55233,20,20],[97010,"cast",1298367,21,20],[97361,"hit",1298369,21,20,572124,0],[97692,"hit",1298369,21,20,552120,20005],[98043,"hit",1298369,21,20,507077,65047],[98370,"hit",1298369,21,20,371882,200243],[98708,"hit",1298369,21,20,509508,62616],[98773,"on",48707,20,20],[99069,"hit",1298369,21,20,0,572125],[99354,"hit",1298369,21,20,0,572124],[99714,"hit",1298369,21,20,341978,230147],[99714,"off",48707,20,20],[100029,"hit",1298369,21,20,433498,188376],[106137,"off",55233,20,20],[106866,"on",22842,4,4],[106866,"heal",22842,4,4,303847],[107890,"heal",22842,4,4,303847],[108880,"heal",22842,4,4,253653],[109887,"heal",22842,4,4,253653],[109887,"off",22842,4,4],[118889,"on",22812,4,4],[125412,"on",55233,20,20],[126397,"off",22812,4,4],[133025,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":8,"encounter":3492,"difficulty":5,"patch":"","start":1795265789172,"duration":139992,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[15815,"on",55233,20,20],[25255,"on",22812,4,4],[25817,"off",55233,20,20],[26985,"cast",1298367,21,4],[27103,"on",61336,4,4],[27316,"hit",1298369,21,4,0,105953],[27673,"hit",1298369,21,4,0,105953],[28008,"hit",1298369,21,4,0,105953],[28328,"hit",1298369,21,4,0,105953],[28659,"hit",1298369,21,4,0,105953],[28990,"hit",1298369,21,4,69027,36926],[29325,"hit",1298369,21,4,69078,36875],[29650,"hit",1298369,21,4,105953,0],[30010,"hit",1298369,21,4,96405,9548],[30779,"on",22842,4,4],[30780,"heal",22842,4,4,126221],[31797,"heal",22842,4,4,0],[32798,"heal",22842,4,4,0],[33090,"off",61336,4,4],[33784,"heal",22842,4,4,0],[33784,"off",22842,4,4],[39255,"off",22812,4,4],[43331,"on",22842,4,4],[43331,"heal",22842,4,4,253403],[44322,"heal",22842,4,4,355684],[45337,"heal",22842,4,4,355684],[46365,"heal",22842,4,4,174889],[46365,"off",22842,4,4],[51035,"on",22842,4,4],[51035,"heal",22842,4,4,473815],[52028,"heal",22842,4,4,473814],[53084,"heal",22842,4,4,181052],[53335,"on",55233,20,20],[54045,"heal",22842,4,4,0],[54045,"off",22842,4,4],[57471,"on",48707,20,20],[63005,"off",48707,20,20],[63341,"off",55233,20,20],[71553,"on",22842,4,4],[71554,"heal",22842,4,4,216947],[72571,"heal",22842,4,4,276015],[73571,"heal",22842,4,4,276015],[73885,"on",22842,4,4],[73885,"heal",22842,4,4,276213],[74567,"heal",22842,4,4,276213],[75593,"heal",22842,4,4,248844],[75715,"on",22812,4,4],[76574,"heal",22842,4,4,0],[77570,"heal",22842,4,4,0],[77570,"off",22842,4,4],[89718,"off",22812,4,4],[94533,"on",55233,20,20],[96986,"cast",1298367,21,20],[97335,"hit",1298369,21,20,538700,45862],[97657,"hit",1298369,21,20,554855,29707],[98035,"hit",1298369,21,20,510402,39087],[98036,"on",48707,20,20],[98346,"hit",1298369,21,20,0,549488],[98666,"hit",1298369,21,20,0,549488],[99034,"hit",1298369,21,20,33452,516036],[99034,"off",48707,20,20],[99328,"hit",1298369,21,20,493189,56299],[99663,"hit",1298369,21,20,533027,16461],[100001,"hit",1298369,21,20,578717,5845],[104536,"off",55233,20,20],[127036,"on",55233,20,20],[137031,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":9,"encounter":3492,"difficulty":5,"patch":"","start":1795266055620,"duration":144010,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[38,"on",22842,4,4],[38,"heal",22842,4,4,282674],[1010,"heal",22842,4,4,282674],[2027,"heal",22842,4,4,20672],[3025,"heal",22842,4,4,0],[3025,"off",22842,4,4],[15490,"on",55233,20,20],[25348,"on",22812,4,4],[25486,"off",55233,20,20],[26942,"on",61336,4,4],[27009,"cast",1298367,21,4],[27354,"hit",1298369,21,4,0,100496],[27684,"hit",1298369,21,4,0,100497],[28024,"hit",1298369,21,4,0,100497],[28360,"hit",1298369,21,4,33530,66967],[28429,"on",22842,4,4],[28429,"heal",22842,4,4,42862],[28718,"hit",1298369,21,4,0,100497],[29024,"hit",1298369,21,4,0,100497],[29351,"hit",1298369,21,4,0,100497],[29441,"heal",22842,4,4,0],[29706,"hit",1298369,21,4,0,101191],[30041,"hit",1298369,21,4,0,101191],[30438,"heal",22842,4,4,0],[31436,"heal",22842,4,4,0],[31436,"off",22842,4,4],[32946,"off",61336,4,4],[39368,"off",22812,4,4],[43708,"on",48707,20,20],[47010,"on",22842,4,4],[47010,"heal",22842,4,4,346107],[48028,"heal",22842,4,4,346107],[48998,"heal",22842,4,4,346108],[49040,"off",48707,20,20],[50000,"heal",22842,4,4,166118],[50000,"off",22842,4,4],[59414,"on",55233,20,20],[69420,"off",55233,20,20],[70337,"on",22812,4,4],[84343,"off",22812,4,4],[84736,"on",22842,4,4],[84736,"heal",22842,4,4,229185],[85743,"heal",22842,4,4,229185],[86741,"heal",22842,4,4,229185],[86791,"on",22842,4,4],[86791,"heal",22842,4,4,281005],[87758,"heal",22842,4,4,278894],[88741,"heal",22842,4,4,290049],[89757,"heal",22842,4,4,261007],[90749,"heal",22842,4,4,312361],[90749,"off",22842,4,4],[92159,"on",22842,4,4],[92159,"heal",22842,4,4,344245],[93149,"heal",22842,4,4,0],[94146,"heal",22842,4,4,211487],[95181,"heal",22842,4,4,550791],[95181,"off",22842,4,4],[95651,"on",55233,20,20],[97019,"cast",1298367,21,20],[97370,"hit",1298369,21,20,578717,5845],[97715,"hit",1298369,21,20,563396,58478],[98063,"hit",1298369,21,20,615657,6218],[98148,"on",48707,20,20],[98363,"hit",1298369,21,20,0,621874],[98696,"hit",1298369,21,20,0,621874],[99043,"hit",1298369,21,20,172093,359609],[99043,"off",48707,20,20],[99358,"hit",1298369,21,20,612453,9422],[99690,"hit",1298369,21,20,615656,6218],[100027,"hit",1298369,21,20,505724,116151],[105657,"off",55233,20,20],[110514,"on",22842,4,4],[110514,"heal",22842,4,4,58222],[111508,"heal",22842,4,4,0],[112528,"heal",22842,4,4,43476],[113508,"heal",22842,4,4,0],[113508,"off",22842,4,4],[124062,"on",22842,4,4],[124062,"heal",22842,4,4,347821],[125048,"heal",22842,4,4,347821],[125241,"on",55233,20,20],[126045,"heal",22842,4,4,347821],[127043,"heal",22842,4,4,347821],[127043,"off",22842,4,4],[135240,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":10,"encounter":3492,"difficulty":5,"patch":"","start":1795266383675,"duration":145002,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[12069,"on",55233,20,20],[22107,"off",55233,20,20],[25550,"on",22812,4,4],[27003,"cast",1298367,21,4],[27069,"on",61336,4,4],[27347,"hit",1298369,21,4,0,101169],[27673,"hit",1298369,21,4,0,101169],[28006,"hit",1298369,21,4,0,101169],[28327,"hit",1298369,21,4,0,105953],[28657,"hit",1298369,21,4,0,105953],[28998,"hit",1298369,21,4,0,105953],[29338,"hit",1298369,21,4,0,105953],[29666,"hit",1298369,21,4,0,105953],[30018,"hit",1298369,21,4,0,105953],[33059,"off",61336,4,4],[35595,"on",22842,4,4],[35595,"heal",22842,4,4,5848],[36602,"heal",22842,4,4,0],[37596,"heal",22842,4,4,0],[38604,"heal",22842,4,4,0],[38604,"off",22842,4,4],[39559,"off",22812,4,4],[43479,"on",22842,4,4],[43479,"heal",22842,4,4,318330],[43670,"on",48707,20,20],[44498,"heal",22842,4,4,318330],[45487,"on",22842,4,4],[45487,"heal",22842,4,4,234327],[45489,"heal",22842,4,4,119035],[46486,"heal",22842,4,4,94564],[47499,"heal",22842,4,4,234327],[48503,"heal",22842,4,4,103667],[48503,"off",22842,4,4],[49003,"off",48707,20,20],[54743,"on",55233,20,20],[64741,"off",55233,20,20],[84604,"on",22812,4,4],[85866,"on",22842,4,4],[85866,"heal",22842,4,4,0],[86861,"heal",22842,4,4,10314],[87858,"heal",22842,4,4,61020],[88841,"heal",22842,4,4,0],[88841,"off",22842,4,4],[95476,"on",55233,20,20],[97019,"cast",1298367,21,20],[97355,"hit",1298369,21,20,566403,5721],[97670,"hit",1298369,21,20,283202,288922],[98012,"hit",1298369,21,20,283202,288923],[98356,"hit",1298369,21,20,388670,183455],[98410,"on",48707,20,20],[98608,"off",22812,4,4],[98678,"hit",1298369,21,20,0,572124],[99006,"hit",1298369,21,20,0,572125],[99362,"hit",1298369,21,20,430286,141838],[99362,"off",48707,20,20],[99680,"hit",1298369,21,20,532420,5377],[100011,"hit",1298369,21,20,529610,8187],[105487,"off",55233,20,20],[105974,"on",22842,4,4],[105974,"heal",22842,4,4,0],[106984,"heal",22842,4,4,14478],[107995,"heal",22842,4,4,228669],[108998,"heal",22842,4,4,54969],[108998,"off",22842,4,4],[120932,"on",22842,4,4],[120932,"heal",22842,4,4,232476],[121932,"heal",22842,4,4,232476],[122938,"heal",22842,4,4,57275],[123941,"heal",22842,4,4,0],[123941,"off",22842,4,4],[125389,"on",22812,4,4],[125449,"on",55233,20,20],[131384,"on",22842,4,4],[131384,"heal",22842,4,4,20426],[132385,"heal",22842,4,4,0],[133400,"heal",22842,4,4,0],[134422,"heal",22842,4,4,0],[134422,"off",22842,4,4],[135476,"off",55233,20,20],[139391,"off",22812,4,4],[141041,"on",22842,4,4],[141041,"heal",22842,4,4,0],[142026,"heal",22842,4,4,0],[143018,"heal",22842,4,4,0],[143256,"off",22842,4,4]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":11,"encounter":3492,"difficulty":5,"patch":"","start":1795266812134,"duration":167010,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[37,"on",22842,4,4],[37,"heal",22842,4,4,283061],[1005,"heal",22842,4,4,261165],[2007,"heal",22842,4,4,0],[3007,"heal",22842,4,4,0],[3008,"off",22842,4,4],[15550,"on",55233,20,20],[25549,"off",55233,20,20],[26009,"on",22812,4,4],[26991,"cast",1298367,21,4],[27327,"hit",1298369,21,4,0,266926],[27472,"on",61336,4,4],[27672,"hit",1298369,21,4,0,106771],[27991,"hit",1298369,21,4,0,106770],[28359,"hit",1298369,21,4,0,106771],[28688,"hit",1298369,21,4,0,106770],[29011,"hit",1298369,21,4,0,106771],[29343,"hit",1298369,21,4,24390,82380],[29679,"hit",1298369,21,4,52852,53918],[30020,"hit",1298369,21,4,52852,53919],[31687,"on",22842,4,4],[31687,"heal",22842,4,4,0],[32696,"heal",22842,4,4,0],[33491,"off",61336,4,4],[33692,"heal",22842,4,4,0],[34701,"heal",22842,4,4,0],[34701,"off",22842,4,4],[40000,"off",22812,4,4],[43631,"on",48707,20,20],[47860,"on",22842,4,4],[47860,"heal",22842,4,4,0],[48871,"heal",22842,4,4,0],[49045,"off",48707,20,20],[49860,"heal",22842,4,4,133358],[50865,"heal",22842,4,4,59836],[50865,"off",22842,4,4],[58757,"on",55233,20,20],[68172,"on",22842,4,4],[68172,"heal",22842,4,4,320429],[68756,"off",55233,20,20],[69199,"heal",22842,4,4,320429],[70165,"heal",22842,4,4,0],[71181,"heal",22842,4,4,191900],[71181,"off",22842,4,4],[84663,"on",22812,4,4],[85901,"on",22842,4,4],[85901,"heal",22842,4,4,284776],[86908,"heal",22842,4,4,44784],[87882,"heal",22842,4,4,0],[88581,"on",22842,4,4],[88581,"heal",22842,4,4,266599],[88917,"heal",22842,4,4,17677],[89895,"heal",22842,4,4,0],[90902,"heal",22842,4,4,0],[91885,"heal",22842,4,4,0],[91885,"off",22842,4,4],[95999,"on",55233,20,20],[96391,"on",22842,4,4],[96391,"heal",22842,4,4,385678],[97024,"cast",1298367,21,20],[97375,"hit",1298369,21,20,615656,6218],[97377,"heal",22842,4,4,70197],[97689,"hit",1298369,21,20,615656,6218],[98049,"hit",1298369,21,20,458573,73130],[98189,"on",48707,20,20],[98392,"hit",1298369,21,20,0,590780],[98394,"heal",22842,4,4,0],[98648,"off",22812,4,4],[98724,"hit",1298369,21,20,0,590781],[99054,"hit",1298369,21,20,521748,69033],[99055,"off",48707,20,20],[99389,"hit",1298369,21,20,457681,133100],[99390,"heal",22842,4,4,321398],[99390,"off",22842,4,4],[99715,"hit",1298369,21,20,584873,5907],[100044,"hit",1298369,21,20,584874,5907],[105965,"off",55233,20,20],[107277,"on",22842,4,4],[107277,"heal",22842,4,4,285231],[108257,"heal",22842,4,4,261910],[109288,"heal",22842,4,4,296640],[110281,"heal",22842,4,4,308049],[110281,"off",22842,4,4],[144110,"on",55233,20,20],[154119,"off",55233,20,20]],"phases":[[0,1]]},
    {"report":"YNn3RvaJHy2Fz9fC","fight":12,"encounter":3492,"difficulty":5,"patch":"","start":1795267080089,"duration":143988,"tanks":[{"actor":20,"key":"6f70cff4776d236f","name":"角色01","spec":"死亡骑士·鲜血"},{"actor":4,"key":"028b1feba553c04c","name":"角色02","spec":"德鲁伊·守护"}],"events":[[16073,"on",55233,20,20],[25366,"on",22812,4,4],[26069,"off",55233,20,20],[26993,"cast",1298367,21,4],[27328,"hit",1298369,21,4,0,263202],[27671,"hit",1298369,21,4,87859,175343],[28011,"hit",1298369,21,4,130285,132917],[28098,"on",61336,4,4],[28313,"hit",1298369,21,4,0,105281],[28657,"hit",1298369,21,4,0,105281],[29003,"hit",1298369,21,4,0,105280],[29325,"hit",1298369,21,4,0,105280],[29660,"hit",1298369,21,4,0,105281],[30023,"hit",1298369,21,4,0,105281],[34109,"off",61336,4,4],[39390,"off",22812,4,4],[43782,"on",48707,20,20],[44377,"on",22842,4,4],[44377,"heal",22842,4,4,289457],[45375,"heal",22842,4,4,289456],[46351,"heal",22842,4,4,289456],[47351,"heal",22842,4,4,220986],[47351,"off",22842,4,4],[49035,"off",48707,20,20],[55963,"on",55233,20,20],[65965,"off",55233,20,20],[70814,"on",22842,4,4],[70814,"heal",22842,4,4,340785],[71832,"heal",22842,4,4,340785],[72849,"heal",22842,4,4,0],[73827,"heal",22842,4,4,0],[73827,"off",22842,4,4],[84595,"on",22812,4,4],[86945,"on",22842,4,4],[86945,"heal",22842,4,4,279981],[87937,"heal",22842,4,4,179959],[88937,"heal",22842,4,4,27935],[89948,"heal",22842,4,4,0],[89948,"off",22842,4,4],[94680,"on",61336,4,4],[95841,"on",55233,20,20],[96991,"cast",1298367,21,20],[97345,"hit",1298369,21,20,560206,0],[97652,"hit",1298369,21,20,560205,0],[98005,"hit",1298369,21,20,470189,90016],[98124,"on",48707,20,20],[98338,"hit",1298369,21,20,0,560206],[98597,"off",22812,4,4],[98643,"hit",1298369,21,20,0,560205],[98998,"hit",1298369,21,20,212449,325348],[99001,"off",48707,20,20],[99339,"hit",1298369,21,20,537797,0],[99652,"hit",1298369,21,20,537797,0],[100003,"hit",1298369,21,20,388873,195689],[100685,"off",61336,4,4],[105861,"off",55233,20,20],[127182,"on",55233,20,20],[130719,"off",55233,20,20]],"phases":[[0,1]]}
  ];
  const int = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max;
  function validate(f) {
    if (!f || !/^[A-Za-z0-9]{16}$/.test(f.report) || !int(f.fight, 1, 99999) ||
      f.encounter !== 3492 || f.difficulty !== 5 || !int(f.start, 1e12, 4e12) ||
      !int(f.duration, 1, 7200000) || typeof f.patch !== 'string' || (f.patch && !/^\d+\.\d+\.\d+(\.\d+)?$/.test(f.patch)) ||
      !Array.isArray(f.tanks) || !f.tanks.length || f.tanks.length > 20 || !Array.isArray(f.events) || f.events.length > 20000)
      throw Error('需要史诗乌拉特克的战斗号、开始时间、时长和坦克事件。');
    if (f.phases && (!Array.isArray(f.phases) || f.phases.length>100 || f.phases.some((p,i)=>!Array.isArray(p) ||
      !int(p[0],0,f.duration) || !int(p[1],1,999) || (i && p[0]<f.phases[i-1][0])))) throw Error('阶段转场时间或编号无效。');
    const actors = new Set(), keys = new Set();
    for (const t of f.tanks) {
      if (!t || !int(t.actor, 1, 1e7) || actors.has(t.actor) || typeof t.key !== 'string' ||
        !/^[a-zA-Z0-9:_-]{1,100}$/.test(t.key) || keys.has(t.key) || !specs.includes(t.spec) ||
        typeof t.name !== 'string' || !t.name.trim() || t.name.length > 60)
        throw Error('坦克身份或专精有缺失、重复。');
      actors.add(t.actor); keys.add(t.key);
    }
    let last = -1;
    for (const e of f.events) {
      if (!Array.isArray(e) || !int(e[0], 0, f.duration) || e[0] < last || !int(e[3], 1, 1e7) || !actors.has(e[4]))
        throw Error('事件时间或目标无效。请按开战后的毫秒顺序保留事件。');
      const [, type, id] = e;
      const valid = type === 'cast' ? id === 1298367 && e.length === 5
        : type === 'hit' ? id === 1298369 && e.length === 7 && int(e[5], 0, 1e12) && int(e[6], 0, 1e12)
        : type === 'heal' ? id === 22842 && e.length === 6 && int(e[5], 0, 1e12)
        : (type === 'on' || type === 'off') && abilities.has(id) && e.length === 5;
      if (!valid) throw Error('发现无法归属的法术或伤害字段，未导入。');
      last = e[0];
    }
    if (!f.events.some((e) => e[1] === 'cast')) throw Error('这场记录中缺少蛇母之怒施放事件。');
    return f;
  }
  function readBundle(raw) {
    if (raw?.format !== schema || !Array.isArray(raw.fights) || !raw.fights.length || raw.fights.length > 100)
      throw Error('请选择带来源的坦克事件 JSON。可下载当前战斗查看文件格式。');
    return raw.fights.map(validate);
  }
  const analyzed = new WeakMap();
  function rounds(f) {
    if (analyzed.has(f)) return analyzed.get(f);
    const result = [], byTarget = new Map(), active = new Map();
    for (const e of f.events) {
      const [at, type, id, source, target] = e;
      const pair = source + '/' + target;
      const auraKey = id + '/' + pair;
      if (type === 'on') active.set(auraKey, { at, id, source, target });
      else if (type === 'off') active.delete(auraKey);
      else if (type === 'cast') {
        // Repeated copies of an identical cast must not create a second window.
        if (byTarget.get(pair)?.at === at) continue;
        const phase = f.phases?.filter((p)=>p[0]<=at).at(-1)?.[1] ?? null;
        const row = { f, ordinal: result.length, phase, seq:result.filter(r=>r.phase===phase).length, at, source, target: f.tanks.find((t) => t.actor === target), hits: [], seen: new Set() };
        byTarget.set(pair, row);
        result.push(row);
      } else if (type === 'hit') {
        const row = byTarget.get(pair);
        if (!row || at < row.at || at - row.at > 4000) continue;
        const signature = e.join('/');
        if (row.seen.has(signature)) continue;
        row.seen.add(signature);
        const buffs = [...active.values()].filter((v) => v.target === target);
        row.hits.push({ at, amount: e[5], absorbed: e[6], buffs });
      }
    }
    analyzed.set(f, result);
    return result;
  }
  function peers(all, ref, spec) {
    if (!ref?.phase || !spec || ref.target.spec!==spec) return [];
    const selected = [], seen = new Map();
    for (const f of all) {
      if (fightKey(f) === fightKey(ref.f)) continue;
      const compatible = f.report === ref.f.report ? (!f.patch || !ref.f.patch || f.patch === ref.f.patch)
        : !!f.patch && f.patch === ref.f.patch;
      if (!compatible) continue;
      const row = rounds(f).find((r)=>r.phase===ref.phase && r.seq===ref.seq);
      if (!row || row.target.spec !== spec || !row.hits.length) continue;
      // Uploads of the same character and pull at near-identical wall time are one observation.
      const starts = seen.get(row.target.key) || [];
      if (row.target.key === ref.target.key && Math.abs(f.start - ref.f.start) < 3000) continue;
      if (starts.some((t) => Math.abs(t - f.start) < 3000)) continue;
      starts.push(f.start); seen.set(row.target.key, starts); selected.push(row);
    }
    return selected;
  }
  function median(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  const sum = (rows, field) => rows.reduce((n, v) => n + v[field], 0);
  const covered = (hit) => hit.buffs.some((b) => protection.has(b.id));
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function select(label, entries, value, change) {
    const wrap = el('label', label), field = el('select');
    for (const [key, name] of entries) field.add(new Option(name, key));
    field.value = value;
    field.onchange = () => change(field.value);
    wrap.append(field);
    return wrap;
  }
  function link(f) {
    const a = el('a', '查看 WCL 第 ' + f.fight + ' 把 ↗');
    a.href = url(f); a.target = '_blank'; a.rel = 'noopener';
    return a;
  }
  function evidenceTable(row) {
    const detail = el('details'), table = el('table');
    detail.append(el('summary', '展开 ' + row.hits.length + ' 次咬击与技能开关'));
    const header = el('tr');
    for (const title of ['时间', '实伤', '吸收', '本次记录的光环']) header.append(el('th', title));
    table.append(header);
    for (const h of row.hits) {
      const tr = el('tr');
      const buffs = h.buffs.map((b) => spellName(b.id) + (b.id === 22842 ? '（回血）' : ''));
      for (const value of [exact(h.at), num(h.amount), num(h.absorbed), buffs.join('、') || '无所跟踪光环记录']) tr.append(el('td', value));
      table.append(tr);
    }
    detail.append(table);
    const events = row.f.events.filter((e) => e[4] === row.target.actor && ['on','off','heal'].includes(e[1]) &&
      e[0] >= row.at - 5000 && e[0] <= row.at + 6000);
    if (events.length) {
      const list = el('ul');
      for (const e of events) list.append(el('li', exact(e[0]) + '　' + spellName(e[2]) + ' · ' +
        (e[1] === 'heal' ? '治疗 ' + num(e[5]) : e[1] === 'off' ? '光环结束' : '光环生效或刷新')));
      detail.append(list);
    }
    return detail;
  }
  function evidence(all, row, tank) {
    const box = el('section', undefined, 'tank-source');
    box.append(el('h4', '实战依据'));
    if (!row) {
      box.append(el('p', '当前时间来自团长演练。选一场参考日志，可对照同一轮实际咬击。'));
      return box;
    }
    box.append(el('p', '第 ' + row.f.fight + ' 把 · '+(row.phase?'P'+row.phase+' 第'+(row.seq+1)+'次 · ':'阶段未记录 · ')+exact(row.at) + ' 施放完成 · 承伤 ' + row.target.name + '（' + row.target.spec + '）'));
    if (row.hits.length) {
      box.append(el('p', row.hits.length + ' 击，实伤 ' + num(sum(row.hits,'amount')) + '，吸收 ' + num(sum(row.hits,'absorbed')) +
        '。其中 ' + row.hits.filter(covered).length + ' 击有已追踪的防护光环。'));
      box.append(evidenceTable(row));
    } else box.append(el('p', '未匹配到这一目标的逐击伤害，无法判定当轮覆盖。'));
    box.append(link(row.f));
    const comparable = peers(all, row, tank?.spec);
    box.append(el('h4', '同专精对照'));
    if (comparable.length < 2) {
      box.append(el('p', '其他符合条件的战斗 ' + comparable.length + ' 把，样本不足，暂不计算覆盖率。'));
      return box;
    }
    const hits = comparable.flatMap((s) => s.hits);
    const withBuff = hits.filter(covered).length;
    box.append(el('p', comparable.length + ' 把，' + new Set(comparable.map(r=>r.f.report)).size + ' 份报告，' +
      new Set(comparable.map(r=>r.target.key)).size + ' 名坦克 · ' + tank.spec + ' · P'+row.phase+' 第'+(row.seq+1)+'次。' + withBuff + ' / ' + hits.length +
      ' 击观察到防护光环（' + Math.round(100 * withBuff / hits.length) + '%），每轮总实伤中位数 ' +
      num(median(comparable.map((r) => sum(r.hits, 'amount')))) + '。'));
    const details = el('details');
    details.append(el('summary', '查看样本与统计口径'));
    details.append(el('p', '口径限定史诗乌拉特克、同次蛇母之怒和同承伤专精。补丁未记载时只比较同一报告。排除当前把，同一目标在三秒内开始的重复战斗只取一次。分子按命中时至少一个已记录防护光环计算，同击多个光环只计一次。回血不计减伤。'));
    details.append(el('p', '数值受装备、其他光环和吸收影响，无法据此判断单个技能的减伤收益。'));
    for (const c of comparable) {
      const line=el('p'), layers=c.hits.filter(h=>new Set(h.buffs.filter(b=>protection.has(b.id)).map(b=>b.id)).size>=2).length;
      line.append(link(c.f),document.createTextNode(' · P'+c.phase+' 第'+(c.seq+1)+'次 · '+exact(c.at)+' · 多层保护 '+layers+'/'+c.hits.length+' 击，实伤 '+num(sum(c.hits,'amount'))+'，吸收 '+num(sum(c.hits,'absorbed'))));
      details.append(line);
    }
    box.append(details);
    return box;
  }
  const checkedState = new WeakMap();
  function stateFor(draft) {
    if (checkedState.get(draft) === draft.tankEvidence && draft.tankEvidence) return draft.tankEvidence;
    const v = draft.tankEvidence || {}, imports = [];
    const ids = new Set(builtins.map(fightKey));
    for (const f of (Array.isArray(v.imports) ? v.imports.slice(0,100) : [])) {
      try { validate(f); if (!ids.has(fightKey(f))) { ids.add(fightKey(f)); imports.push(f); } } catch { /* discard unreadable cached sample */ }
    }
    const choices = {};
    for (const [k, o] of Object.entries(v.choices && typeof v.choices === 'object' ? v.choices : {})) {
      if (!/^\d{1,3}$/.test(k) || !o || typeof o !== 'object') continue;
      choices[k] = { mode: ['auto','self','external'].includes(o.mode) ? o.mode : o.reserve===true?'external':'auto', high: o.high===true, sac: o.sac===true };
      if (typeof o.name === 'string' && o.name.length <= 60 && specs.includes(o.spec)) Object.assign(choices[k], { name:o.name, spec:o.spec });
    }
    draft.tankEvidence = { imports, choices, reference: typeof v.reference === 'string' ? v.reference : null };
    checkedState.set(draft, draft.tankEvidence);
    return draft.tankEvidence;
  }
  function possible(p, groups, at, past) {
    return (p?.load || []).flatMap((l) => {
      const s = byId(l.id);
      if (!s?.specs.includes(p.spec) || !groups.includes(s.group)) return [];
      const c = { ...l, name:p.name, key:JSON.stringify([p.name,l.id]), spell:s };
      c.wait = TacticsAssignment.remaining(c, past, at);
      return [c];
    });
  }
  function assessment(all, record, tank, includeTarget) {
    const samples=peers(all,record,tank?.spec), hits=samples.flatMap(r=>r.hits);
    const layered=hits.filter(h=>new Set(h.buffs.filter(b=>protection.has(b.id)).map(b=>b.id)).size>=2).length;
    const selfLayered=hits.filter(h=>new Set(h.buffs.filter(b=>protection.has(b.id) && b.source===b.target).map(b=>b.id)).size>=2).length;
    const damages=samples.map(r=>sum(r.hits,'amount')).sort((a,b)=>a-b);
    const absorb=samples.length?median(samples.map(r=>sum(r.hits,'absorbed'))):null;
    const current=includeTarget && record?.hits.length && tank?.spec===record.target.spec;
    const currentDamage=current?sum(record.hits,'amount'):null, currentAbsorb=current?sum(record.hits,'absorbed'):null;
    const upper=samples.length>=4?damages[Math.ceil(samples.length*.75)-1]:null;
    return {
      samples:samples.length, reportCount:new Set(samples.map(r=>r.f.report)).size, actorCount:new Set(samples.map(r=>r.target.key)).size,
      hits:hits.length, layered, selfLayered, protected:hits.filter(covered).length,
      damage:samples.length?median(damages):null, absorb, upper, currentDamage, currentAbsorb,
      elevatedLoss:upper!=null && currentDamage>upper && currentAbsorb<absorb,
      oftenLayered:samples.length>=2 && layered*2>=hits.length,
      oftenOwnPair:samples.length>=2 && selfLayered*2>=hits.length,
    };
  }
  function preservesFutureLocks(c, past, sequence, locks, i, time) {
    if (locks[i]===c.key) return true;
    const uses=[...past,{key:c.key,time}];
    for (let j=i+1;j<sequence.length;j++) {
      if (locks[j]!==c.key) continue;
      const at=Math.max(0,sequence[j].time-500);
      if (TacticsAssignment.remaining(c,uses,at)) return false;
      uses.push({key:c.key,time:at});
    }
    return true;
  }
  function plan(ctx, state, f, tanks, all) {
    const here=builtins.find((s)=>s.report===report && ctx.presetId==='pull'+s.fight);
    const sequence=ctx.times.map((time,i)=>{
      const event=here && rounds(here)[i];
      const phase=event?.phase ?? (['team','practice'].includes(ctx.presetId)?1:null), seq=event?.seq ?? i;
      const record=f && (phase ? rounds(f).find(r=>r.phase===phase && r.seq===seq) :
        here && fightKey(here)===fightKey(f) ? rounds(f)[i] : null);
      const choice = state.choices[i] || {};
      const original = event?.target;
      const recorded = !ctx.draft.rosterSource && original &&
        tanks.find((p) => p.name === original.name && p.spec === original.spec);
      const tank = choice.name ? tanks.find((p) => p.name === choice.name && p.spec === choice.spec)
        : recorded || (ctx.presetId === 'team' ? tanks[i % tanks.length] : ctx.presetId === 'practice' && !ctx.draft.rosterSource ? tanks.find((p) => p.spec === (i % 2 ? '死亡骑士·鲜血' : '德鲁伊·守护')) : null);
      const compatible=!here || !f || here.report===f.report || (here.patch && here.patch===f.patch);
      // A selected comparison must never become this player's past damage. Keep the preset's actual actor and fight.
      const basis=f ? (here?event:record) : null;
      const sameTarget=!!(recorded && tank===recorded);
      return {time,tank,choice,record,basis,compatible,phase,seq,sameTarget,
        stats:assessment(all,basis,tank,sameTarget)};
    });
    const past = [], rows = [];
    for (const [i,base] of sequence.entries()) {
      const {time,tank,choice,stats}=base, before=Math.max(0,time-500), mode=choice.mode||'auto';
      const self = possible(tank, ['个人减伤'], before, past).filter((c) => protection.has(c.id) && c.spell.duration * 1000 > time + 3000 - before)
        .sort((a,b) => a.cd - b.cd);
      const heal = possible(tank, [byId(22842)?.group], time + 3000, past).find((c) => c.id === 22842);
      const ext = ctx.draft.people.flatMap((p) => p.name === tank?.name ? [] : possible(p, ['外部减伤'],before,past))
        .filter((c) => c.spell.duration * 1000 > time + 3000 - before && preservesFutureLocks(c,past,sequence,ctx.draft.locks,i,before));
      const assigned = ctx.draft.locks[i] || ctx.draft.plan[i];
      const preferredSac = choice.sac && ext.find(c=>c.id===6940 && !c.wait);
      const external = (!ctx.draft.locks[i] && preferredSac) || ext.find((c) => !c.wait && c.key === assigned) || (!ctx.draft.locks[i] && ext.find((c) => !c.wait));
      const personal = self.find((c) => !c.wait);
      const strong = self.find(c=>c.id===61336 && !c.wait);
      const nextTank=sequence.slice(i+1).find(v=>tank && v.tank?.name===tank.name && v.tank.spec===tank.spec);
      const keep=strong && nextTank && (nextTank.choice.high || nextTank.stats.oftenLayered || nextTank.stats.elevatedLoss) &&
        TacticsAssignment.remaining(strong,[...past,{key:strong.key,time:before}],Math.max(0,nextTank.time-500))>0;
      const heavy=choice.high || stats.oftenLayered || stats.elevatedLoss;
      let chosen, supplement;
      if (tank) {
        if (ctx.draft.locks[i] || mode==='external' || (mode==='auto' && keep)) chosen=external || personal;
        else if (mode==='auto' && heavy) chosen=strong || personal || external;
        else chosen=personal || external;
        if (heavy && mode==='auto' && chosen) {
          const otherSelf=self.find(c=>!c.wait && c.key!==chosen.key && (!keep || c.id!==strong.id));
          supplement=chosen.name===tank.name ? (stats.oftenOwnPair?otherSelf || external:external || otherSelf) :
            self.find(c=>!c.wait && (!keep || c.id!==strong.id));
        }
      }
      rows.push({...base,before,self,heal,chosen,personal,external,supplement,strong,keep,nextTank,mode,heavy,locked:ctx.draft.locks[i],
        uncertain:!chosen || stats.samples<2 || stats.actorCount<2 || (heavy && !supplement)});
      for (const c of [chosen,supplement]) if(c) past.push({key:c.key,time:before});
      // Reactionary healing is conditional. Do not reserve a later charge until the healer's action is confirmed.
    }
    return rows;
  }
  function recommendation(row, next) {
    const box = el('section', undefined, 'tank-callout');
    box.append(el('h4', '当轮操作建议'));
    if (!row.tank) {
      box.append(el('p','先选择这一轮实际承伤的坦克。换人后重新核对角色，历史承伤记录仍保留在下方。'));
      return box;
    }
    if (row.basis && row.basis.target.spec===row.tank.spec) {
      const b=row.basis;
      box.append(el('p','建议依据 · 第 '+b.f.fight+' 把 · P'+b.phase+' 第'+(b.seq+1)+'次 · '+b.target.spec+
        (row.sameTarget?'（本场承伤者已匹配）。':'（按专精比较，当前角色实伤待核）。'),'tank-note'));
    }
    const c = row.chosen;
    if (c) {
      const self = c.name === row.tank.name;
      const line = el('p', undefined, 'tank-primary');
      line.append(document.createTextNode(exact(row.before) + '　' + (self ? row.tank.name + ' 开 ' : '请 ' + c.name + ' 给 ' + row.tank.name + ' ')));
      const spell = el('strong', c.spell.name);
      spell.style.color = IconMap.classColor(c.spell.specs[0].split('·')[0]); line.append(spell);
      if (row.supplement) line.append(document.createTextNode(row.supplement.name===c.name?'，同时开 '+row.supplement.spell.name:'，并由 '+row.supplement.name+' 开 '+row.supplement.spell.name));
      box.append(line);
      box.append(el('p','按已确认配置，冷却 ' + c.cd + ' 秒、' + c.charges + ' 层。本轮预计从 ' + exact(row.before) + ' 至 ' +
        exact(row.before + c.spell.duration * 1000) + ' 生效。此处只核对持续时间，团长仍需确认当轮承伤量。'));
      if (row.supplement) box.append(el('p',row.supplement.spell.name+'同轮叠加，持续 '+row.supplement.spell.duration+' 秒、冷却 '+row.supplement.cd+' 秒。'));
      if ([c,row.supplement].some(s=>s?.id===6940)) box.append(el('p','牺牲祝福转移伤害给圣骑士，请确认施法者血量、距离和接伤条件；低血量可能提前结束。'));
      if (row.mode==='auto') {
        const s=row.stats;
        if(s.samples>=2) box.append(el('p','同专精同阶段的其他 '+s.samples+' 把共 '+s.hits+' 击，'+s.protected+' 击观察到防护，其中 '+s.layered+' 击有两层及以上。每轮实伤／吸收中位数 '+num(s.damage)+'／'+num(s.absorb)+'。'+
          (s.oftenOwnPair?'其中 '+s.selfLayered+' 击同时有两项自保，本轮优先核对坦克自己的第二项减伤。':s.oftenLayered ? '至少半数命中时有多项保护，建议核对可用的第二层。':'样本未达到半数命中叠加防护的条件。')));
        else box.append(el('p','同阶段、同专精的其他实录不足两把，本轮仅按已确认的技能配置拟案，保护强度待团长核实。'));
        if(s.elevatedLoss) box.append(el('p','本场实伤 '+num(s.currentDamage)+'，高于同组上四分位 '+num(s.upper)+'；吸收 '+num(s.currentAbsorb)+'，低于同组中位数 '+num(s.absorb)+'。本轮提高保护优先级，请核对装备、血量及额外吸收。'));
        if(row.choice.high) box.append(el('p','团长已标记本轮高压，优先安排强自保并核对可用的第二项保护。'));
        if(row.keep) box.append(el('p','下一次同坦高压在 '+stamp(row.nextTank.time)+'。若本轮交生存本能，按当前配置将无法在那时转好。'+
          (c.id===61336?'当前配置无法同时保留该技能，请重新安排下一轮。':(self?'本轮先用'+c.spell.name:'本轮先借'+c.spell.name)+'，把生存本能留给 '+stamp(row.nextTank.time)+'。')));
        if(row.heavy && !row.supplement) box.append(el('p','当前仅找到一层保护。现有证据无法确认单技能足以承受本轮，请团长补上另一层或核实血量。'));
      }
      if (row.locked) box.append(el('p', c.key === row.locked ? '本轮优先沿用团长已锁定的外援。' : '已锁定的外援此时不可用，建议先用自身减伤；原锁定仍需团长处理。'));
      else if (row.mode==='external') box.append(el('p', self ? '没有已确认且可用的外援，本轮先用自身技能。' : '外援接本轮，自身减伤留给后续承伤。'));
      else if (row.mode==='self' && self) box.append(el('p','按团长偏好先排自身技能，外援可在需要时追加。'));
      else if (!self && !row.keep && !row.supplement) box.append(el('p','自身可用的保护暂缺，先向已确认技能的队友请求外援。'));
      if (next) {
        const same = next.tank?.name === row.tank.name;
        box.append(el('p','下一轮 ' + stamp(next.time) + ' · ' + (next.tank?.name || '承伤待定') + '。' +
          (same && self && c.charges === 1 && row.before + c.cd * 1000 > next.before
            ? '本次使用后该技能仍在冷却；下一轮需另一项保护。'
            : !same && self && next.tank ? '下一轮换坦，此次自保不会消耗另一位坦克的技能。' :
              '下轮按已采用的安排、冷却和层数重新核对。')));
      }
    } else {
      box.append(el('p',stamp(row.time) + '　保护人选待补。','tank-primary'));
      if(row.basis && row.basis.target.spec===row.tank.spec) {
        const names=[...new Set(row.basis.hits.flatMap(h=>h.buffs.filter(b=>protection.has(b.id)).map(b=>spellName(b.id))))];
        if(names.length) box.append(el('p','参考战斗实际观察到'+names.join('、')+'。请核对本次名单是否携带这些技能。'));
        if(row.stats.samples>=2) box.append(el('p','同组 '+row.stats.samples+' 把中 '+row.stats.layered+'/'+row.stats.hits+' 击观察到多层保护。每轮实伤／吸收中位数 '+num(row.stats.damage)+'／'+num(row.stats.absorb)+'。'));
      }
      box.append(el('p','请在出战名单确认实际天赋、技能冷却和施放者，或调整先前轮次。'));
    }
    const states = row.self.map((v) => v.spell.name + (v.wait ? '还差 ' + v.wait + ' 秒' : '可用'));
    box.append(el('p','自身减伤　' + (states.join('、') || '未确认可覆盖本轮的技能')));
    box.append(el('p','单体外援　' + (row.external ? row.external.name + ' · ' + row.external.spell.name + '可用' : '暂无已确认且可用的人选')));
    if (row.heal) box.append(el('p','受击后回血　' + stamp(row.time + 3000) + ' 核对失血量。' + (row.heal.wait ? '狂暴回复尚在冷却。' :
      '若为熊形态且怒气足够，可用狂暴回复回补。该技能不计入受击减伤。')));
    return box;
  }
  function render(root, ctx) {
    const { draft:d, round, presetId } = ctx;
    if (!root || !int(round,0,ctx.times.length-1)) return;
    const wasOpen = root.querySelector('.tank-source details')?.open;
    const opened = new Set([...root.querySelectorAll('details[data-tank-fold][open]')].map(node=>node.dataset.tankFold));
    function fold(key, label, children) {
      const group=el('details',undefined,'tank-fold');
      group.dataset.tankFold=key;
      group.open=opened.has(key);
      group.append(el('summary',label),...children);
      return group;
    }
    const state = stateFor(d);
    const all = [...builtins,...state.imports];
    const defaultRef = presetId === 'pull4' ? report + '/4' : presetId === 'pull5' ? report + '/5' : '';
    const selectedKey = state.reference ?? defaultRef;
    const ref = all.find((f) => fightKey(f) === selectedKey);
    const tanks = d.people.filter((p) => specs.includes(p.spec));
    const rows = plan(ctx,state,ref,tanks,all), row = rows[round];
    const status = el('p','', 'tank-file-status'); status.setAttribute('role','status');
    function save(focus) {
      ctx.onChange?.();
      render(root,ctx);
      if (focus) root.querySelector('[data-tank="' + focus + '"] select')?.focus();
    }
    const form = el('div',undefined,'tank-controls');
    const choose = select('承伤坦克', [['','选择承伤角色'],...tanks.map((p)=>[p.name,p.name+' · '+p.spec])],row.tank?.name || '', (name)=>{
      const p=tanks.find((t)=>t.name===name);
      const choice=state.choices[round] ||= {};
      if (!p) { delete choice.name; delete choice.spec; } else Object.assign(choice,{name:p.name,spec:p.spec});
      save('target');
    });
    choose.dataset.tank='target'; form.append(choose);
    const tactic = select('减伤取舍',[['auto','依据日志推荐'],['self','自身减伤优先'],['external','优先外援，保留自保']],row.mode,(v)=>{
      (state.choices[round] ||= {}).mode=v; save('strategy');
    });
    tactic.dataset.tank='strategy'; form.append(tactic);
    const filters = select('参考战斗',[['','只看预案'],...all.map((f)=>[fightKey(f), f.report.slice(0,6) + '… · 第 ' + f.fight + ' 把'])],ref ? fightKey(ref):'', (v)=>{state.reference=v;save('reference')});
    filters.dataset.tank='reference';
    const high=el('label'),flag=el('input');flag.type='checkbox';flag.checked=!!row.choice.high;
    high.className='tank-pressure';high.append(flag,document.createTextNode('团长标记本轮高压'));
    flag.onchange=()=>{(state.choices[round] ||= {}).high=flag.checked;save();root.querySelector('.tank-pressure input')?.focus();};form.append(high);
    if (presetId==='practice' && ctx.times[round+1] && row.tank?.spec==='德鲁伊·守护') {
      const demo=el('button','试排：本轮借牺牲，下轮留生存本能');demo.type='button';
      demo.onclick=()=>{
        Object.assign(state.choices[round] ||= {},{mode:'auto',sac:true});
        Object.assign(state.choices[round+1] ||= {},{mode:'auto',high:true,name:row.tank.name,spec:row.tank.spec});
        save();
      };form.append(demo);
    }
    const ev=evidence(all,row.record,row.tank);
    if (ref && !row.record) {
      ev.replaceChildren(el('h4','实战依据'),el('p','参考战斗无法匹配本轮的阶段与施放次序。'),link(ref));
      const independent=el('details');independent.append(el('summary','单独查看参考战斗的施放记录'));
      for(const event of rounds(ref)) independent.append(el('p',exact(event.at)+' · '+event.target.name+' · '+event.target.spec),evidenceTable(event));
      ev.append(independent);
    }
    if(row.basis && ref && fightKey(row.basis.f)!==fightKey(ref)) ev.prepend(el('p','此处查看参考第 '+ref.fight+' 把，当前方案的实伤判断仍取自第 '+row.basis.f.fight+' 把原承伤者。','tank-note'));
    if(!row.compatible) ev.prepend(el('p','两份报告的补丁版本无法匹配，以下参考战斗未计入当前方案的同版本样本。','tank-note'));
    if (row.record && row.tank && row.tank.spec!==row.record.target.spec) ev.prepend(el('p','参考战斗的承伤专精与本轮所选不同，逐击数据仅供核对。','tank-note'));
    if (wasOpen && ev.querySelector('details')) ev.querySelector('details').open=true;
    const importButton=el('button','导入事件文件'),download=el('button','下载参考事件');
    importButton.type=download.type='button';
    const input=el('input');input.type='file';input.multiple=true;input.accept='.json,application/json';input.hidden=true;
    importButton.onclick=()=>input.click();
    let latest=0;
    const current=(version)=>version===latest && root.contains(input) && root.isConnected && !root.closest('[hidden]');
    function add(imported) {
      const unique=new Set(all.map(fightKey));
      const fresh=imported.filter((f)=>{const k=fightKey(f);if(unique.has(k))return false;unique.add(k);return true;});
      if (!fresh.length) {status.textContent='这些战斗已经存在，样本没有重复计入。';return;}
      if (state.imports.length+fresh.length>100) throw Error('最多保留 100 场导入战斗，请减少文件数量。');
      state.imports.push(...fresh); state.reference=fightKey(fresh[0]);save();
      root.querySelector('.tank-file-status').textContent='已导入 '+ fresh.length +' 场，跳过重复 '+(imported.length-fresh.length)+' 场。';
    }
    input.onchange=async()=>{
      const files=Array.from(input.files); if (!files.length) return;
      const version=++latest;
      try {
        if (files.length>16 || files.reduce((n,f)=>n+f.size,0)>2097152) throw Error('单次最多 16 份文件、合计 2 MB。');
        const imported=[];
        for (const file of files) imported.push(...readBundle(JSON.parse(await file.text())));
        if(current(version))add(imported);
      } catch (err) {if(current(version)) status.textContent=err instanceof SyntaxError?'文件不是有效 JSON。':err.message;}
      finally {input.value='';}
    };
    download.onclick=()=>{
      const f=ref || builtins.find((x)=>x.fight===5);
      const a=el('a');const addr=URL.createObjectURL(new Blob([JSON.stringify({format:schema,fights:[f]}, null, 2)],{type:'application/json'}));
      a.href=addr;a.download='乌拉特克-'+f.report+'-'+f.fight+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(addr),10000);
    };
    const tools=el('div',undefined,'tank-files');tools.append(importButton,download,input);
    const online=el('div',undefined,'tank-online');
    if (['http:','https:'].includes(location.protocol)) {
      const review = ['localhost','127.0.0.1'].includes(location.hostname) && location.pathname.startsWith('/design-plans/req219-tactics/');
      const field=el('input'), submit=el('button','读取公开 WCL'), label=el('label','公开 WCL 报告');
      field.type='text';field.placeholder='粘贴报告链接或 16 位代码';label.append(field);submit.type='button';online.append(label,submit);
      if (!review) online.append(el('small','整份报告读取最近 12 场史诗乌拉特克。指定某一场可粘贴该场链接。访客可查看示例或导入事件文件。'));
      submit.onclick=async()=>{
        const value=field.value.trim(), version=++latest;
        if (!value) {status.textContent='请先粘贴公开报告链接或代码。';field.focus();return;}
        submit.disabled=true;status.textContent='正在从公开报告读取战斗与逐击事件…';
        try {
          let res;
          if (review) {
            res=await fetch('/api/review/tank-evidence',{method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({report:value})});
          } else {
            const cloud=window.CloudSync;
            if (!cloud || !await cloud.init()) throw Error('暂时无法连接登录服务，可先导入事件文件。');
            const user=await cloud.getCurrentUser();
            if (!user) throw Error('请先到魔兽管家首页登录并选择公会，也可以直接导入事件文件。');
            const guildId=cloud.getLastGuildId(), token=await cloud.getAccessToken();
            if (!guildId || !token) throw Error('请先到魔兽管家首页登录并选择公会，再回来读取日志。');
            if (!current(version)) return;
            const params=new URLSearchParams({guildId,code:value});
            res=await fetch('/api/wcl/tank-evidence?'+params,{headers:{Authorization:'Bearer '+token}});
          }
          if (!current(version)) return;
          const payload=await res.json();
          if (!current(version)) return;
          if (!res.ok) throw Error(payload.message || payload.error || '公开报告暂时无法读取，请稍后重试。');
          add(readBundle(payload));
        } catch(err){if(current(version))status.textContent=err instanceof SyntaxError?'当前服务暂时无法读取公开报告，可先导入事件文件。':err.message;}
        finally {submit.disabled=false;}
      };
      field.onkeydown=(e)=>{if(e.key==='Enter'){e.preventDefault();submit.click();}};
    }
    root.classList.add('tank-evidence');
    const filtersRow=el('div',undefined,'tank-controls');filtersRow.append(filters);
    root.replaceChildren(
      fold('edit','调整第 '+(round+1)+' 轮承伤与减伤',[form,recommendation(row,rows[round+1])]),
      fold('logs','查看日志与逐击依据',[filtersRow,ev,online,tools,status]),
    );
  }
  function summary(ctx) {
    const state=stateFor(ctx.draft), all=[...builtins,...state.imports];
    const key=state.reference ?? (['pull4','pull5'].includes(ctx.presetId)?report+'/'+ctx.presetId.slice(4):'');
    const f=all.find(v=>fightKey(v)===key), tanks=ctx.draft.people.filter(p=>specs.includes(p.spec));
    return plan(ctx,state,f,tanks,all).map(row=>({
      tankName:row.tank?.name || '', protectionKey:row.chosen?.key || null,
      mode:row.chosen ? row.chosen.name===row.tank?.name?'self':'external' : 'missing', uncertain:row.uncertain,
      supplementalKey:row.supplement?.key || null, time:row.time, at:row.before,
      additionalNeeded:!!(row.heavy && !row.supplement), stats:{...row.stats},
      source:row.basis && row.tank?.spec===row.basis.target.spec ? {report:row.basis.f.report,fight:row.basis.f.fight,phase:row.phase,phaseCast:row.seq+1} : null,
    }));
  }
  function assignment(ctx) {
    const rows=summary(ctx).map((r,i)=>{
      const actions=[r.protectionKey,r.supplementalKey].filter(Boolean).map(key=>{
        const [name,spellId]=JSON.parse(key);
        return {name,spellId,spell:spellName(spellId),target:r.tankName,self:name===r.tankName};
      });
      const locked=ctx.draft.locks[i];
      const missingLock=!!locked && ![r.protectionKey,r.supplementalKey].includes(locked);
      const gaps=[];
      if(!r.tankName) gaps.push('承伤坦克待定');
      if(!actions.length) gaps.push('保护待补位');
      if(missingLock) {
        const [owner,id]=JSON.parse(locked);
        gaps.push('已锁定的'+owner+'·'+spellName(id)+'暂不可用');
      }
      if(actions.length && r.additionalNeeded) gaps.push('第二层保护待核实');
      const gap=gaps.join('，');
      const status=gap ? '待处理' : locked ? '外援已锁定' : '预案';
      const commands=actions.map(a=>a.self?a.name+' 开 '+a.spell:a.name+' 给 '+a.target+' '+a.spell);
      const atText=calloutTime(r.at);
      const instruction=commands.length?atText+' '+commands.join('；'):'';
      const line='第'+(i+1)+'轮 '+stamp(r.time)+' 蛇母之怒 · '+(r.tankName?r.tankName+'承伤':'承伤坦克待定')+
        (instruction?'｜'+instruction:'')+(gap?'｜待处理：'+gap:locked?'｜已锁定':'');
      return {time:r.time,at:r.at,timeText:stamp(r.time),atText,tankName:r.tankName,actions,gap,status,line};
    });
    const assigned=rows.filter(r=>r.tankName && r.actions.length && !r.gap).length;
    const title='乌拉特克 · 坦克保护轮次 · '+(TacticsData.presets[ctx.presetId]?.name || '当前方案');
    return {title,rows,assigned,missing:rows.length-assigned,text:[title,...rows.map(r=>r.line)].join('\n')};
  }
  window.TacticsTank = {render, summary, assignment};
})();
