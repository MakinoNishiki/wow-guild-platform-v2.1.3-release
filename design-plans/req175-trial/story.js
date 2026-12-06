'use strict';

const JOURNEY = [
  {
    act: 1,
    title: "起雾前的装车", art: "scene-yard-flask.webp",
    place: "药房后院",
    caption: "前车装满了草药，后车的篷布还敞着。",
    alt: "老药师把水壶递给米拉，旁边的药瓶还等着装车。",
    intro: "药房后院，前一辆马车已经装满了草药。学徒米拉递给你一瓶退烧药，把你的拇指按在瓶底：“摸，三道刻痕。礼拜堂的伤员等着它呢。”你把瓶子放回后车的木箱。老药师递给米拉一个磕了个凹印的水壶。赶车人霍恩把备用的车轴绑在车底。前车的伙计提起了灯，后车还有几个箱子没装。",
    options: [
      {text: "我上车接最沉的箱子。底下的人递过来就能松手。", effect: "你接住沉箱，米拉腾出双手，把瓶子之间的空隙塞满干草。霍恩赶车出了门。下第一个坡时，你坐着的那头车板突然一沉。", memory: "最沉的那只箱，是你在车上接住的", delta: [3,2,0,0,-1]},
      {text: "我照着单子再查一遍，把那瓶退烧药放在米拉一伸手就能拿到的地方。", effect: "你把那瓶退烧药放在木箱靠车帘的一边。米拉试着伸手一摸，正好碰到瓶底的刻痕。出了门，车刚下第一个坡就往右一歪，整个木箱都往车边滑去。", memory: "照单装车时，是你把退烧药放在了米拉一伸手就能拿到的地方", delta: [-2,1,-1,3,0]},
      {text: "捆绳给我。再挤出一掌宽，那只没人肯收的小箱也能捎上。", effect: "你收紧绳圈，把小箱也捆上了车。霍恩赶着马下坡，右后轮忽然一沉。绳圈兜住了小箱，旁边那只盛药瓶的箱子却歪了。", memory: "别人要合车帘，你又替小箱挤出了一掌地方", delta: [1,-2,1,-2,0]},
      {text: "我跟最后一辆走。一路上哪副扣子松了，我就在哪儿停一下。", effect: "你跟着后车出了门。下坡时一枚松扣落在脚边，你刚捡起它，就看见右后轮正往路边的水沟里偏。你喊霍恩勒马。", memory: "第一枚松扣落地时，你还跟在后车旁", delta: [-2,1,-2,-1,-1]}
    ]
  },
  {
    act: 2, id: 'wet-medicine',
    title: "翻车与湿掉的药箱",
    place: "下坡的水沟",
    caption: "纸签在水里散开了，前车的灯还等在坡上。",
    alt: "一口药箱浸在路沟，学徒手里的药瓶还封着蜡，湿纸签从瓶身脱落。",
    intro: "霍恩勒住马，右后轮已经陷进水沟。装药瓶的木箱翻进水里，箱盖被水冲进芦苇丛。米拉跪到沟边捞起一瓶，封蜡还好，纸签上的墨却在她手心里化开了。前车已经上了对面的坡，提灯的人回头喊：“要我等吗？”",
    options: [
      {text: "请学徒认瓶底的刻痕。我捧着瓶子，一只认准了再递下一只。", effect: "你请坡上的人举高灯，自己托住湿瓶，让米拉腾出手摸瓶底。“三道，是退烧药。”她把那瓶单独包好，你把余下的瓶子递回车上。", memory: "你等那孩子自己认出了退烧药", delta: [-1,3,-2,2,-1]},
      {text: "让前车把草药送走。我留下核对湿瓶，迟交的那份单子由我签。", effect: "你朝坡上挥手，前车先送草药去了。你和米拉按瓶底刻痕逐一核对，在湿单上签了名字。霍恩摘下帽子，把单子折好收进帽里。", memory: "湿单上签的是你的名字", delta: [-1,0,-2,1,3]},
      {text: "我下沟托着箱底。上面慢慢掏，别叫碎玻璃扎了手。", effect: "你下沟托住箱底，米拉把药瓶一只只递给赶下来帮忙的人。等空箱也抬回车上，你才攀着车辕爬出来，两只靴子都在滴水。", memory: "箱底一直由你托着，直到旁人收回了手", delta: [3,2,-2,-1,-1]},
      {text: "把我的毯子铺开。我从散开的瓶堆里先拣出封蜡完好的。", effect: "你把封蜡完好的瓶子兜进毯子，米拉把盛退烧药的那瓶护在怀里。“找到了，走吧！”她喊。坡上的人应了一声，提着灯上了前车。", memory: "一条毯子到了你手里就成了提篮", delta: [-1,-1,1,-2,-1]}
    ]
  },
  {
    act: 3, combat: true,
    title: "谁在雾里吹哨", art: "scene-fork-watch.webp",
    place: "雾里的岔路",
    caption: "桥在左边。第二遍哨声，从右边的矮墙后传来。",
    alt: "矮墙后露出灰斗篷和铜哨，米拉指向另一边跟车的高个子。",
    intro: "两短，一长。车旁的伙计立刻收住脚：“哨子在贼手里。”守桥人就坐在他眼前，脖子上还挂着断绳。右边墙头露出半截灰斗篷。米拉指向另一边：刚才掀车帘的高个子正跟着左后轮走。霍恩没松缰绳。离木桥还有一个弯，你守哪儿？",
    options: [
      {text:"我下车迎上高个子。他想碰药箱，先得过我这儿。", effect:"你刚站到车旁，高个子就一头撞过来。你踉跄两步，仍把他隔在车轮外头。米拉趁这一下把散在脚边的瓶子收进箱里。", memory:"高个子撞上来时，车轮旁站着的是你", delta:[3,2,1,0,-1]},
      {text:"我留在车尾看住两个人。谁先靠近箱子，我就叫出他的位置。", effect:"你在车尾把两人都看得清楚。灰斗篷一伸手，你就喊了一声。伙计转身挡住他，没叫他从另一边钻进车篷。", memory:"前后两处有人来抢，你一直把两人都看在眼里", delta:[-2,1,-1,3,0]},
      {text:"我和米拉换个位置，让她把老人和药瓶都接到车里。", effect:"你接过米拉手里的车帘，替她挨了迎面的一推。她扶老人坐稳，把装着退烧药的小囊贴着腰收好，又腾出一只手替你撑住帘口。", memory:"挤在车帘边时，你先替学徒腾出了照顾老人的手", delta:[1,3,-2,-1,-2]},
      {text:"我从车辕跳到岔路口，赶在灰斗篷前面给这车药让出一条路。", effect:"你抢在灰斗篷之前踏上左路。他来拽你的衣襟，你和他滚进路边的湿草。霍恩赶着车从你身边过去，伙计伸手把你拉上车沿。", memory:"左路快被堵上时，是你先跳下了车辕", delta:[2,-2,3,-2,1]}
    ]
  },
  {
    act: 3, combat: true,
    title: "滑出车篷的药箱", art: "scene-chest-struggle.webp",
    place: "后车的踏板", caption: "一头是滑动的大药箱，一头是米拉腰间的小药囊。",
    alt: "高个子和伙计在车尾争一口木箱，披灰斗篷的贼伸手去抓米拉的药囊。",
    intro: "车速慢，两个贼又追上来了。高个子攀上踏板，抱住大药箱就往外拖。伙计跟他扭在一处，谁也松不了手。另一头，灰斗篷伸手抓住米拉腰间的小药囊。车板已经空出半截，箱子眼看就要落地。",
    options: [
      {text:"我跟着高个子一步也不松。他退一步，我就把箱子往回推一点。", effect:"你同他顶住箱子，在踏板上来回挪了三步。他的靴子掉了一只，终于松手。你和伙计一道坐倒在车上，木箱夹在你们中间。", memory:"对方每退一步，你就把木箱推回来一点", delta:[3,-1,-2,-2,0]},
      {text:"我守住车沿，等箱子翘起来，把全身力气留给这一回。", effect:"箱角一翘，你猛地把它推回车篷。高个子抱了个空，一屁股坐进路边的泥里。伙计还攥着你的袖子，一时竟忘了撒手。", memory:"箱角翘起的那一瞬，你才把攒住的力气使出来", delta:[2,-2,3,1,1]},
      {text:"我在篷里接人。伙计只管松手，我保证他和箱子都不会摔下去。", effect:"伙计听见你的话，放心松了手。你接住他的后背，两个人一起把药箱压回车里。高个子被带得跌下踏板，你脚下的瓶子一个也没滚出去。", memory:"伙计敢松手，是因为你已经在身后接他", delta:[-1,3,-1,2,-2]},
      {text:"我顾两边。把米拉往我身后一带，再腾出腿把滑来的箱子挡住。", effect:"你把米拉拉回车里，横过来的箱子撞得你膝盖发麻。伙计趁机合上篷板，高个子只得撒手跳车。米拉平安落座，手里还死死攥着那根腰带。", memory:"两头都缺人的时候，你一边接人一边顶住了箱子", delta:[1,2,2,-2,0]}
    ]
  },
  {
    act: 3,
    title: "断在米拉手里的带子", art: "scene-snapped-strap.webp",
    place: "通往木桥的河岸", caption: "米拉攥着断带蹲下来，带走药囊的人还在往桥头跑。",
    alt: "米拉留在受伤的伙计身旁，沿河逃走的灰斗篷手里带着药囊。",
    intro: "大箱保住了，小药囊的皮带却断在米拉手里。“退烧药！”灰斗篷拎着药囊沿河岸往桥跑，高个子也跟了去。霍恩指给你看：前车刚上桥，两个人要过河，得从它旁边挤过去。你们还能赶上。伙计刚才摔伤了手，米拉蹲在他身边。",
    options: [
      {text:"我留在伙计身边。先让他坐稳，手能松开了我再走。", effect:"你陪伙计坐稳，用布托住他的手。车追到桥边时，他已经能自己站住，还能替你照看守桥人。", memory:"追药的当口，你把时间留给了疼得说不出话的伙计", delta:[0,3,-2,1,-2]},
      {text:"我在车上来回照看。谁还腾得出手，就帮身旁那人一把。", effect:"你让米拉把布递给伙计，又把老人的灯交给没受伤的人。到桥边时，车里的人已经能互相照应，你也腾出了双手。", memory:"车上几个人各缺一只手，你让他们接应上了彼此", delta:[-2,3,-2,-1,-1]},
      {text:"我先赶到桥边拖住拿药的人。伙计交给米拉。", effect:"你沿着车辙追上木桥。灰斗篷刚要从前车旁边挤过去，你抢先一步挡在他面前：“把药还给米拉！”他攥紧药囊，往后退了两步。身后传来米拉的喊声：“我来了！”霍恩的车已经到了桥头。", memory:"为了追回那瓶药，你独自跑完了到桥头的那段路", delta:[3,-2,2,-1,1]},
      {text:"我举灯叫前车停一停，请他们在对岸看住药囊的去向。", effect:"你站上车座摇灯。前车的人认出了你，把车停在远端的桥口，回灯应你。你们赶到时，灰斗篷离对岸的车还差几步。", memory:"桥那头肯停下来，是你先让他们看见了这头的灯", delta:[-2,1,-1,3,0]}
    ]
  },
  {
    act: 4, combat: true,
    title: "桥上夺药", art: "scene-bridge-pouch.webp",
    place: "礼拜堂外的木桥",
    caption: "前车堵在对岸，湿桥只容一辆车通过。",
    alt: "木桥出口被车堵住，灰斗篷攥着药囊回身，米拉认出了囊口的红线。",
    intro: "前车横在出口，灰斗篷只好回身。他攥着药囊往回挤，正撞上追来的高个子。霍恩才把后车赶上桥，挽马就被这两人惊得朝栏杆一偏。米拉看见囊口露出那截红线：“就是那一瓶！”你离他们只隔半辆车。",
    options: [
      {text:"我上去跟拿药的人争。药囊一脱手，米拉来接。", effect:"你和灰斗篷各扯住药囊一头，肩膀咚地撞上桥栏。米拉在车沿接住滑出来的瓶子，你这才放开空囊。", memory:"你跟灰斗篷争的那几步，给米拉留出了接药的位置", delta:[3,1,1,0,-1]},
      {text:"我守在米拉身前。她只管拿药，撞过来的人我来挡。", effect:"高个子想从米拉身旁挤过去，你挡住了他，两个人一道跌在桥板上。她趁机从灰斗篷敞开的囊口抽出退烧药，揣进怀里。", memory:"米拉伸手拿药时，你替她接住了撞过来的人", delta:[2,3,-1,1,-2]},
      {text:"我留在车上盯紧囊口。那瓶药一露出来，我就接它。", effect:"灰斗篷被前车的人拦了一下，半个药瓶滑出囊口。你等到这时才探身，把它稳稳接回车里。米拉摸到瓶底那三道刻痕，冲你点了头。", memory:"混乱里你只盯着那只药瓶，直到它落进你手里", delta:[-2,-1,3,3,0]},
      {text:"我拿自己的盘缠换那瓶药。让米拉腾出手来接。", effect:"你把行囊扔在他脚边：“干粮和钱换药。”灰斗篷松开药囊去捡你的包。你先把退烧药交给米拉，回头时他已揣走了你的钱袋。", memory:"桥上能拿自己的盘缠换回药时，你真把包递了出去", delta:[-1,1,2,-2,3]}
    ]
  },
  {
    act: 4, combat: true, id: 'pursuit',
    title: "药回来了，人呢", art: "scene-bridge-recovered.webp",
    place: "木桥上的车旁", caption: "退烧药回到了米拉怀里，受惊的马还在后退。",
    alt: "米拉将药瓶收进怀里，伙计拦在灰斗篷前面，身后的车尾正往桥边滑。",
    intro: "米拉把退烧药塞进怀里，喊你一声：“拿到了！”前车的伙计从对岸赶来，拦住了灰斗篷。高个子还在跟车旁的人扭打。马又退了一步，守桥人够不着滑向桥边的车尾。你听得见车轮在湿木板上打滑。",
    options: [
      {text:"我留下看住灰斗篷，把他交给前车的人，再回来推车。", effect:"你和伙计合力把灰斗篷按坐在桥板上。他终于摊开手，铜哨落了下来。高个子见同伴被拿住，翻过低栏逃上河滩。伙计留下看人，你带着哨子赶回车尾。", memory:"药已经到手，你仍留下把抢哨的人交给了伙计", delta:[3,-1,1,3,1]},
      {text:"我先接替挨打的伙计，让他退回车边。两个贼跑了也罢。", effect:"你挡在伙计面前，高个子又推了你一把，拉起灰斗篷就跑。伙计靠在车板上喘匀了气。你俩赶回车尾时，米拉还紧紧护着那瓶药。", memory:"你明知道贼会跑，还是先接回了挨打的伙计", delta:[2,3,-1,-1,-2]},
      {text:"我退回车旁叫大家收手。把人放过去，先让整车药上岸。", effect:"听见你喊，前车的人让开一条路。两个贼一前一后逃下河滩。原本要追过去的伙计折回桥上，到你身边搭住摇晃的车尾。", memory:"众人还想追，你先把他们叫回了快滑下桥的车旁", delta:[-2,2,-1,2,-1]},
      {text:"我追几步，把高个子赶离车轮。赶开就回，药车还在桥上。", effect:"你赶上去和高个子撞了个满怀。他站起来便往河滩跑，灰斗篷也挣开伙计跟了上去。你听见车轮又响了一声，收住脚，折回车尾。", memory:"你把最后一个贼赶离车轮，也记得在哪一步回头", delta:[3,-2,3,-1,0]}
    ]
  },
  {
    act: 4,
    title: "桥沿剩下半只轮", art: "scene-4.webp",
    alt: "护车人拉住牵绳，几双手抵住车身，湿滑的桥板外就是河水。",
    caption: "药瓶回到了米拉手里，车轮还悬在湿滑的桥沿。",
    intro: "你赶到车尾时，右后轮已经悬出去半截。挽马被方才的争斗惊得直往后退。前面的人只看得见马，还在拉缰绳，车后的人却使不上劲。守桥人把桥桩上的牵绳递给你。对岸那段上坡已看得清清楚楚，就差这半个车身了。",
    options: [
      {text: "我接过他的绳头站到最前面。等我脚跟站稳，再喊大家推。", effect: "你拉住车头，脚跟抵紧桥桩才喊：“往我这儿推！”车后几双肩膀一起使劲，右后轮转回桥板正中。你握着绳，一直走到对岸的灯底下。", memory: "你先在摇晃的桥板上站定，才请身后的人动手", delta: [3,1,0,2,-1]},
      {text: "我陪扶车的人走。谁腾不开手，我就替他接一段。", effect: "你用肩顶住车尾，旁边的伙计终于能抽出手，把套绳从右轮旁拨开。霍恩缓缓牵马，你跟伙计轮流扶着车过了桥。到了平地，你们才腾出手扶老人上车。", memory: "车尾有人换肩，伙计才腾得出手去护右轮", delta: [0,3,-2,-2,-2]},
      {text: "让他们先松绳。我走到一旁看清哪股绳吃紧，只解那一股。", effect: "你叫大家先松手。垂下来的绳子里，只有压在右轮底下的那股还绷着。你把它抽出来，霍恩重新牵马，车尾也跟着转正。到对岸，你把绳子盘回老人手里。", memory: "桥头那么多绳，你只动了卡死的那一股", delta: [-2,-2,2,2,0]},
      {text: "把我的斗篷撕成两幅，给两边的人搭把手。过桥后漏风我自己受着。", effect: "你拆开斗篷中间的旧缝，把两幅布各穿过一只铁环。两边的人有了抓手，合力把车尾抬回桥心。到了岸上，米拉捡起那两幅湿布替你收好。", memory: "桥头用来抬车的那两幅布，是你的斗篷", delta: [1,1,-1,-1,2]}
    ]
  },
  {
    act: 5,
    title: "钟声前的最后一道关",
    place: "礼拜堂后门",
    caption: "药师的手伸得出来，药箱却过不了门槛。",
    alt: "石砌后院的厚木门仅开一条缝，门里伸出一只手，门外的整口药箱比缝宽。",
    recall: {from:'pursuit',beforeIntro:true,lines:["到了对岸，你把铜哨还给老人。前车留了一个人看守灰斗篷，等礼拜堂来人接手。","到了对岸，那位挨了打的伙计自己走上坡，还替你提了一路灯。","两个贼已经跑远。你叫回来的伙计一个也没少，帮着把药车一直推上坡顶。","你在上坡时回头看了一眼。河滩上已没了高个子的身影，车上的药仍在。"]},
    intro: "守桥人随你们去礼拜堂换伤布。你们赶到后门时，送草药的人正从门缝往里塞最后一包：“门闩卡住了。软药包能塞，木箱进不去。”隔着矮窗，你看见伤员裹紧被子还在发抖。米拉从怀里取出桥上夺回的退烧药，门里的药师伸出一只手。",
    options: [
      {text: "把瓶子从缝里递进去。我守着交接，一只报完名字才递下一只。", effect: "你接过米拉手里的瓶子，把它送进门缝：“三道刻痕，退烧药。”药师应了一声，先把这瓶送去床边。门房留下跟你一瓶瓶对数。", memory: "隔着一扇门，你也让每一瓶药都有人接应", delta: [-1,2,-2,3,-1]},
      {text: "先请里头的人退开。我和霍恩用备用的车轴顶门；木闩坏了，我赔。", effect: "里面应了声“让开了”。你和霍恩解下备用的车轴，一下顶断木闩。米拉抢先进门把退烧药交给药师。你俩把断木搬到墙边，好让整车药进院。", memory: "你等到门里的人退开，才押上车轴去顶门", delta: [3,-2,3,0,2]},
      {text: "借我车座下的工具匣。我看看卡住的门闩能不能拨回来。", effect: "你从工具匣里取出薄铁片，托住下坠的木闩。门房趁势一抽，门开了。你把铁片放回匣子时，米拉已经把退烧药放进了药师手里。", memory: "门闩卡住时，你先想到车座底下还有一匣工具", delta: [-2,-2,1,1,2]},
      {text: "我去窗下接人，把里面会用药的人先接到车边来。", effect: "你在低窗下扶了药师一把。他蹲在车边，就着米拉手里的退烧药量好一杯，从窗台递给照看伤员的人。门房还在拔闩，药已经到了床边。", memory: "门打不开，你就把会用药的人接到了车边", delta: [2,2,1,-2,-1]}
    ]
  },
  {
    act: 6,
    title: "礼拜堂门外的余火", art: "scene-dawn-flask.webp",
    place: "礼拜堂门外",
    caption: "车上的活做完了，炭盆边还留着一个空位。",
    alt: "破晓的礼拜堂外，守桥人坐在炭盆旁喝水，米拉在他身边，门房给他盛汤。",
    intro: "病房里传来勺子轻轻碰着杯沿的声音。米拉踮起脚，从矮窗望进去，看见伤员喝下了第一口退烧药。她这才肯回车上收拾空箱。换班的钟响了。门房端了炭盆和一锅汤出来，守桥人坐在火边换绷带。米拉拧开老药师给她的水壶，递到老人没受伤的那只手里。老人喝了几口水，把壶还给她。门房也给他盛了一碗热汤。",
    recall: {from:'wet-medicine',lines:["米拉从兜里掏出一张小纸。她把瓶底的三道刻痕描在上头，旁边歪歪扭扭地写着药名。","赶车人从帽子里掏出那张湿单。药师在你的签名边上添了四个小字：“余药已收”。","学徒把你的靴子摆到火盆边，一只倒出半杯水。你俩这才笑出了声。","毯子还挂在门口晾着。药师认出上头一圈圈的蜡印，叫人给你找了条干的。"]},
    question: "坡下又亮起一盏车灯。“是送伤员的车，”门房说，“等它到门口，我就摇铃，得有人进屋报一声。”你打算怎样过这最后一会儿？",
    options: [
      {text: "我替守桥人到院门外迎车。让他坐稳，把这碗汤喝完。", effect: "你提灯走到院门口。赶车的人看见灯，放慢了马，稳稳停在你身边。回头看，守桥人还坐在炭盆边，用没受伤的手端着汤碗，肩膀终于松了下来。", memory: "最后提灯去接车，让老人喝完热汤的还是你", delta: [2,3,-2,0,-2]},
      {text: "借块炭，把路上最耽误事的两处画下来，给下一辆车看。", effect: "下一位赶车人认出了你画的桥，在旁边添了一条小径。那张纸第二天还贴在门上。", memory: "你把自己走过的路画给了下一辆车", delta: [-2,1,-1,3,-1]},
      {text: "我趁天亮独自走回去，沿着车辙慢慢找。落下的东西能捡一样是一样。", effect: "米拉分你半块面包。天亮后你沿着车辙走回水沟，在芦苇丛里摸到了药箱的木盖。回到院里，你把盖子往空箱上一合，正好。米拉把另半块面包递给你。", memory: "炭火还暖，你已经回头去捡路上落下的东西", delta: [1,-2,-2,-1,2]},
      {text: "等下一声铃响，我替门房跑一趟报信。现在先坐这儿，听他们把话说完。", effect: "铃响时你一口气跑过长廊。病房里的人提前腾出了床位；你回来，杯里还留着半口热的。", memory: "该跑的那一趟，你把力气留到了铃响才用", delta: [-1,0,3,-1,-2]}
    ]
  }
];

const whistleInterlude = {
  after: 2,
  title: '被扯断的哨绳',
  place: '坡顶的矮墙', art: 'scene-stolen-whistle.webp',
  alt: '矮墙边，披灰斗篷的人攥着铜哨退开，倒地的守桥人身旁还有人争夺车尾的药箱。',
  caption: '铜哨离了老人的手，另一个贼已经摸到了车边。',
  paragraphs: [
    '霍恩把木板塞到右后轮底下。你们推着马车脱了困。坡顶起雾时，米拉摸到瓶底的三道刻痕，把这瓶退烧药单独装进系着红线的小药囊，扣在腰间。几个伙计走回车旁，一起望见墙边那盏灯。',
    '守桥的老人吹了两短一长。哨音刚落，一个披灰斗篷的人扯断哨绳，把老人推倒在石头上。另一个高个子揭开车帘来抢药箱。你跟他各抱住箱子一头，磕得车帮直响。伙计赶来帮你，高个子松手退回雾里。灰斗篷也跑了，手里攥着老人的铜哨。',
    '米拉把老人的伤臂吊起来。霍恩当着车前车后的伙计说：“哨子叫那两个人拿走了。再听见，谁也别跟着走。”老人用好手给他指路：“贴着左边这条车辙，就是木桥。”'
  ]
};

const paper = document.querySelector('#paper');
const prologue = document.querySelector('#prologue');
const reviewMode = location.pathname.startsWith('/design-plans/req175-trial/');
document.querySelector('#begin-story').onclick = () => go('act');
if (!reviewMode) {
  const tracking = document.createElement('script');
  tracking.src = '/js/track.js';
  tracking.onload = () => window.WBTrack?.pageView('index:trial');
  document.head.append(tracking);
}
const scene = document.querySelector('#scene');
const plate = scene.querySelector('.plate');
const basePlate = plate.innerHTML;
const identity = document.querySelector('#identity');
const music = document.querySelector('#music');
const soundtrack = document.querySelector('#soundtrack');
soundtrack.volume = 0.45;
music.onclick = async () => {
  if (soundtrack.paused) {
    try { await soundtrack.play(); }
    catch { status('配乐未能播放，请再点一次音乐开关。'); }
  } else soundtrack.pause();
};
function musicState() {
  music.setAttribute('aria-pressed', String(!soundtrack.paused));
  music.textContent = soundtrack.paused ? '♫ 音乐关' : '♫ 音乐开';
}
soundtrack.addEventListener('play', musicState);
soundtrack.addEventListener('pause', musicState);

let screen = 'prologue', pick, runnerUp, shared, saved;
// The answered prefix is the only source of progress and scores. Its length identifies the next act.
const answers = [];
let nickname = '', logged = false, profilePublic = false, displayResult = false;
let previewUrl = '';
identity.onchange = () => {
  logged = identity.value === 'member';
  if (['archive','visitor','login'].includes(screen)) go('result');
};
function el(type, text = '', cls = '') {
  const element = document.createElement(type);
  if (cls) element.className = cls;
  if (text) element.textContent = text;
  return element;
}
function btn(label, click, cls = '') {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = click;
  return b;
}
function zone(cls = 'row') {
  const node = el('div', '', cls);
  paper.append(node);
  return node;
}
function note(text, style = 'record') { paper.append(el('p', text, style)); }
function status(text) {
  let field = paper.querySelector('[role=status]');
  if (!field) {
    field = el('p', '', 'status');
    field.setAttribute('role', 'status');
    paper.append(field);
  }
  field.textContent = text;
}
function heading(chapter, title, intro) {
  paper.append(el('div', chapter, 'chapter'), el('h2', title), el('p', intro));
}
function showPlate(ending) {
  scene.className = 'motif-' + ending.motif;
  scene.style.setProperty('--accent', IconMap.classColor(ending.job));
  const img = el('img');
  img.alt = ending.spec + '专精徽记';
  img.src = iconUrl(ending);
  const seal = el('div', '', 'seal');
  seal.append(img);
  plate.replaceChildren(seal, el('div', '冒险手记　／　' + ending.title, 'region'), el('h1', ending.job + ' · ' + ending.spec));
}
function illustration(view) {
  if (view === 'interlude') return {act: JOURNEY[whistleInterlude.after].act, src: whistleInterlude.art, order: whistleInterlude.after + 0.5};
  if (view === 'act') {
    const step = JOURNEY[answers.length];
    return {act: step.act, src: step.art || 'scene-' + step.act + '.webp', order: answers.length + 1};
  }
  return {act: 0, src: 'road.png', order: 0};
}
function go(next) {
  const oldArt = Number(scene.dataset.spread);
  const newArt = illustration(next).order;
  const turning = oldArt && newArt && oldArt !== newArt;
  const turn = turning ? chapterTurn.capture(scene, sceneCamera, newArt < oldArt) : null;
  if (!turning) chapterTurn.cancel();
  screen = next;
  render();
  turn?.();
  paper.tabIndex = -1;
  paper.focus({preventScroll:true});
  if (next !== 'prologue' && matchMedia('(max-width:760px), (pointer:coarse) and (max-height:540px)').matches) {
    (newArt || next === 'result' ? scene : paper).scrollIntoView({block:'start'});
  }
}
function start() {
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  answers.length = 0;
  pick = runnerUp = shared = null;
  nickname = '';
  go('prologue');
}
const actNumbers = ['一','二','三','四','五','六'];

function previousAct() {
  pick = runnerUp = shared = null;
  if (screen === 'act' && answers.length === whistleInterlude.after) { go('interlude'); return; }
  if (!answers.length) { go('prologue'); return; }
  answers.pop();
  go('act');
}

function showInterlude() {
  const {after, title, place, caption, paragraphs} = whistleInterlude;
  paper.append(el('div','幕间　／　东瘟疫之地','chapter'), el('h2',title));
  note(answers[after - 1].effect,'arrival');
  for (const paragraph of paragraphs) paper.append(el('p',paragraph));
  plate.replaceChildren(el('div','东瘟疫之地　／　幕间','region'),el('h1',place),el('p',caption));
  scene.setAttribute('aria-label',whistleInterlude.alt);
  zone().append(btn('跟着守桥人去岔路',() => go('act'),'gold'),btn('返回第二幕',previousAct,'link'));
}

function showAct() {
  const index = answers.length;
  const act = JOURNEY[index];
  const setting = JOURNEY.find(step => step.act === act.act);
  const chapterName = '第' + actNumbers[act.act - 1] + '幕';
  const chapter = chapterName + '　／　抉择 ' + (index + 1) + ' / ' + JOURNEY.length;
  paper.append(el('div',chapter,'chapter'),el('h2',act.title));
  if (index && index !== whistleInterlude.after) paper.append(el('p',answers[index - 1].effect,'arrival'));
  const paragraphs = [act.intro];
  if (act.recall) {
    const origin = JOURNEY.findIndex(step => step.id === act.recall.from);
    const memory = act.recall.lines[JOURNEY[origin].options.indexOf(answers[origin])];
    if (act.recall.beforeIntro) paragraphs.unshift(memory);
    else paragraphs.push(memory);
  }
  if (act.question) paragraphs.push(act.question);
  for (const paragraph of paragraphs) paper.append(el('p',paragraph));
  plate.replaceChildren(el('div','东瘟疫之地　／　' + chapterName,'region'),el('h1',act.place || setting.place),el('p',act.caption || setting.caption));
  scene.setAttribute('aria-label',act.alt || setting.alt);
  const buttons = zone('answers');
  for (const option of act.options) {
    buttons.append(btn(option.text, () => {
      answers.push(option);
      if (answers.length === whistleInterlude.after) { go('interlude'); return; }
      if (answers.length < JOURNEY.length) { go('act'); return; }
      const [first, second] = rankJourney(answers);
      pick = endings.get(first.id);
      runnerUp = endings.get(second.id);
      go('result');
    }, 'choice'));
  }
  const backLabel = index === whistleInterlude.after ? '返回幕间' : index ? '返回上一步' : '回到序幕';
  zone().append(btn(backLabel, previousAct, 'link'));
}

function render() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = '';
  paper.replaceChildren();
  plate.innerHTML = basePlate;
  scene.className = '';
  const {act:actNumber, src, order} = illustration(screen);
  scene.dataset.spread = String(order);
  scene.parentElement.classList.toggle('reading-act',Boolean(actNumber));
  paper.scrollTop = 0;
  scene.dataset.act = String(actNumber);
  scene.setAttribute('aria-label','东瘟疫之地行旅插画');
  sceneCamera.setSource(src);
  identity.closest('label').hidden = !reviewMode || !['result','archive','visitor','login'].includes(screen);
  paper.classList.toggle('cover-page',screen === 'prologue');
  switch (screen) {
    case 'prologue':
      paper.append(prologue);
      break;
    case 'act': showAct(); break;
    case 'interlude': showInterlude(); break;
    case 'invite':
      heading('冒险手记　／　群友来信',shared ? '一页从东瘟疫之地寄来的手记' : '你的车队也要出发了','天亮前，这车药得送进圣光之愿礼拜堂。赶车人给你也留了一个位置。');
      if (shared) paper.append(cardPanel(shared.ending, shared.nickname));
      zone().append(btn('开始我的故事', start, 'gold'));
      if (shared) {
        paper.append(specializationGuide(shared.ending));
        linkControls(shareLink(shared.ending, shared.nickname));
      }
      if (pick) zone().append(btn('返回本次结果', () => go('result'), 'link'));
      break;
    case 'login':
      heading('保存到个人档案','把这次手记带在身上','登录后可以私下保存，也可以选择把它展示给来访者。此处使用模拟账号。');
      zone().append(btn('模拟登录后继续', () => { logged = true; identity.value = 'member'; go('archive'); },'gold'), btn('暂时跳过', () => go('result')));
      break;
    case 'archive': archiveView(); break;
    case 'visitor':
      heading('访客视角　／　档案预览','冒险者档案',profilePublic ? '这位冒险者公开展示的手记' : '这份档案仅本人可见。');
      if (publicCard()) paper.append(cardPanel(saved.ending, saved.nickname));
      else if (profilePublic) note('尚未展示职业手记。','muted');
      zone().append(btn('返回我的设置', () => go('archive')));
      break;
    case 'result': resultView(); break;
  }
}
function publicCard() { return Boolean(saved && profilePublic && displayResult); }
function toggle(label, on, change) {
  const wrapper = el('label', '', 'switch');
  const check = el('input');
  check.type = 'checkbox';
  check.checked = on;
  check.onchange = () => change(check.checked);
  wrapper.append(check, label);
  return wrapper;
}
function archiveView() {
  heading('本人视角　／　档案设置','把这次旅程留下来','本机模拟档案');
  const changed = !saved || saved.ending !== pick || saved.nickname !== nickname;
  paper.append(el('h3',changed ? '待保存的手记' : '已经存入的手记'),cardPanel(pick, nickname));
  if (changed) zone().append(btn(saved ? '用本次结果更新存档' : '确认保存本次结果', () => {
    saved = {ending:pick, nickname};
    displayResult = false;
    go('archive');
    status('已私存本次手记。');
  },'gold'));
  if (saved) {
    const preview = el('div','','visitor-preview');
    const refresh = () => {
      paper.querySelector('[role=status]')?.remove();
      preview.replaceChildren(el('h3','别人打开你的档案会看到'));
      if (publicCard()) preview.append(cardPanel(saved.ending, saved.nickname));
      else preview.append(el('p',profilePublic ? '档案已公开，职业手记尚未展示。' : '档案仅本人可见。','muted'));
    };
    paper.append(toggle('公开我的模拟档案',profilePublic,v => { profilePublic=v; refresh(); }),
      toggle('在档案展示这张试炼卡',displayResult,v => { displayResult=v; refresh(); }), preview);
    refresh();
  }
  zone().append(btn('以访客身份查看', () => go('visitor')), btn('返回本次结果', () => go('result'),'link'));
}
function linkControls(url, parent = paper) {
  if (!url) { note('此预览仅在本机开放，暂无跨设备链接。','muted'); return; }
  const row = el('div', '', 'link-controls');
  parent.append(row);
  const field = el('input');
  field.readOnly = true;
  field.value = url;
  field.setAttribute('aria-label','这张手记的分享链接');
  row.append(field, btn('复制链接', async () => {
    const ok = await copyLink(url, field);
    status(ok ? '链接已复制，可以发到手机或电脑。' : '已选中链接，请使用系统复制。');
  }));
}
const guideAxes = ['爆发','持续','单体','范围','耐久','机动','控制','回复'];
const roleReadings = {
  输出:['在短时间内集中打出伤害。','长时间交锋中保持进攻压力。','把伤害集中在一个重要目标上。','同时对付多个敌人的能力。'],
  治疗:['在短时间内接住骤然增加的治疗压力。','让队伍在连续承伤时保持稳定。','集中照料一个危急的队友。','一次覆盖或持续照料多名队友。'],
  坦克:['在伤害尖峰到来时迅速建立防护。','面对接连不断的攻击仍能维持防线。','稳住一个主要敌人并承受其攻击。','接住多个敌人，维持整群的仇恨。']
};
const otherReadings = ['靠减伤、护盾或规避承受压力。','接近目标、撤离或换位时继续履行职责。','打断、限制、聚拢敌人或改变其位置。','恢复已经损失的生命，兼顾专精自身可用的自疗和对友治疗。'];
const levels = ['','较少用到','偶尔用到','常用手段','鲜明优势','核心特色'];
function portraitRole(id) {
  if (tankPages.has(id)) return '坦克';
  if (healerPages.has(id)) return '治疗';
  return '输出';
}
function sourceLink(label, url) {
  const link = el('a',label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}
function abilityChart(ending, ratings) {
  const section = el('section','', 'ability-chart');
  const role = portraitRole(ending.id);
  section.append(el('h4','八维能力'),el('p',role + '视角 · 1 至 5 档，越靠外越鲜明。','chart-caption'));
  const layout = el('div','','chart-layout');
  const plot = el('div','','radar-plot');
  plot.setAttribute('role','group');
  plot.setAttribute('aria-label','八维评分，可选择各项查看含义');
  function svgNode(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [name,val] of Object.entries(attrs)) node.setAttribute(name,String(val));
    return node;
  }
  const svg = svgNode('svg',{viewBox:'0 0 320 250','aria-hidden':'true'});
  const axes = guideAxes.map((name,i) => {
    const angle = i * Math.PI / 4 - Math.PI / 2;
    return {name, dx:Math.cos(angle), dy:Math.sin(angle)};
  });
  const point = (axis,radius) => [160 + axis.dx * radius,125 + axis.dy * radius];
  for (let ring=1; ring<=5; ring++) {
    svg.append(svgNode('polygon',{points:axes.map(axis => point(axis,ring*15).join(',')).join(' '),class:'radar-ring'}));
  }
  for (const axis of axes) {
    const [x,y] = point(axis,75);
    svg.append(svgNode('line',{x1:160,y1:125,x2:x,y2:y,class:'radar-spoke'}));
  }
  const points = axes.map((axis,i) => point(axis,ratings[i]*15));
  svg.append(svgNode('polygon',{points:points.map(p => p.join(',')).join(' '),class:'radar-area'}));
  for (const [cx,cy] of points) svg.append(svgNode('circle',{cx,cy,r:3,class:'radar-dot'}));
  plot.append(svg);
  const readout = el('div','','axis-reading');
  readout.setAttribute('aria-live','polite');
  const controls = [];
  const meanings = [...roleReadings[role],...otherReadings];
  if (role === '治疗') meanings[7] = '恢复已经损失的生命，尤其是为伤员回补血线。事先施加的护盾另算防护。';
  if (role === '坦克') meanings[7] = '恢复已经损失的生命，着重看坦克靠自身手段回稳的能力。';
  if (ending.id === 'deathknight_blood') meanings[7] = '恢复已经损失的生命。鲜血的 5 档主要体现在自疗，灵界打击让死亡骑士能在重击后亲自拉回血线。';
  if (ending.id === 'evoker_augmentation') {
    meanings[0] = '把增益交到同伴的爆发窗口，计入由此带来的团队伤害。';
    meanings[1] = '持续强化同伴，计入整段交锋中由此带来的团队伤害。';
  }
  function select(index) {
    controls.forEach((control,i) => control.setAttribute('aria-pressed',String(i === index)));
    const [cx,cy] = points[index];
    cursor.setAttribute('cx',cx);
    cursor.setAttribute('cy',cy);
    readout.replaceChildren(el('strong',guideAxes[index] + '　' + ratings[index] + ' / 5'),
      el('span',levels[ratings[index]]),el('p',meanings[index]));
  }
  const cursor = svgNode('circle',{r:6,class:'radar-cursor'});
  svg.append(cursor);
  for (const [i,axis] of axes.entries()) {
    const control = btn('',() => select(i),'radar-label');
    control.style.left = (50 + axis.dx*36) + '%';
    control.style.top = (50 + axis.dy*40) + '%';
    control.setAttribute('aria-label',axis.name + '，' + ratings[i] + ' 分，满分 5 分');
    control.append(el('span',axis.name),el('b',String(ratings[i])));
    controls.push(control);
    plot.append(control);
  }
  select(ratings.indexOf(Math.max(...ratings)));
  layout.append(plot,readout);
  section.append(layout,el('small','魔兽管家按常见玩法评定。前四项按本职衡量，天赋选择与战斗场景会改变实际表现。'));
  return section;
}
function specializationGuide(ending) {
  const profile = specializationPortraits[ending.id];
  const section = el('section','','spec-guide');
  section.dataset.spec = ending.id;
  section.style.setProperty('--guide-color', IconMap.classColor(ending.job));
  const classKey = ending.id.split('_')[0];
  const slug = {deathknight:'death-knight',demonhunter:'demon-hunter'}[classKey] || classKey;
  const head = el('div','','guide-heading');
  head.append(el('h3',ending.spec + ending.job + '手记'),sourceLink('国服职业资料 ↗','https://wow.blizzard.cn/zh-cn/game/classes/' + slug + '/'));
  const lore = el('div','','guide-lore');
  lore.append(el('h4','艾泽拉斯人物'),el('strong',profile.figure),el('small',profile.connection),
    el('p',profile.history));
  if (profile.source) {
    lore.append(sourceLink('查看人物出处 ↗',profile.source));
  } else {
    const record = el('details');
    const recordUrl = (table, key) => 'https://wago.tools/db2/' + table + '?filter%5BID%5D=' + key + '&locale=zhCN';
    record.append(el('summary','查看人物出处'));
    if (profile.champion) {
      const {id, classSpecId} = profile.champion;
      record.append(el('p','《军团再临》职业大厅名册 · ' + profile.figure + ' · ' + ending.spec + ending.job),
        sourceLink('勇士记录 #' + id,recordUrl('GarrFollower',id)),' · ',
        sourceLink('专精记录 #' + classSpecId,recordUrl('GarrClassSpec',classSpecId)));
    } else {
      const {id, title, objective} = profile.quest;
      record.append(el('p','游戏任务《' + title + '》 · ' + objective),sourceLink('任务记录 #' + id,recordUrl('QuestV2',id)));
    }
    lore.append(record);
  }
  section.append(head,el('p',profile.summary,'guide-summary'),abilityChart(ending,profile.ratings),lore);
  return section;
}
function resultView() {
  showPlate(pick);
  const byline = el('span','','plate-byline');
  plate.append(byline);
  heading('终幕　／　圣光之愿礼拜堂','天亮时的手记',answers.at(-1).effect);
  const primary = SPEC_VECTORS[pick.id], secondary = SPEC_VECTORS[runnerUp.id];
  const total = journeyVector(answers);
  // Removing an observation reveals how much it actually moved these two pages apart.
  const gap = vector => matchScore(vector, primary) - matchScore(vector, secondary);
  const margin = gap(total);
  const evidence = answers.map((answer,index) => {
    const without = gap(journeyVector(answers.filter((_,i) => i !== index)));
    return {index,answer,without,impact:margin - without};
  }).sort((a,b) => b.impact - a.impact || a.index - b.index);
  const clash = evidence.find(item => JOURNEY[item.index].combat);
  const other = evidence.find(item => item.index !== clash.index);
  const leanings = [
    ['站到事发的人和物跟前，亲自接下那一下','退开半步看清全局，从旁找准位置'],
    ['把同伴照应到还能继续走','先接下一个难题，自己打开缺口'],
    ['等一个要紧的当口，把力气一齐使出来','一点一点做下去，把急事消在前头'],
    ['把先后和分寸弄清，再领大家动手','看眼前有什么，就拿它变个办法'],
    ['肯担一笔损失，换一条本来没有的路','愿意把人和物都好好留给下一程']
  ];
  const direction = (axis, value) => leanings[axis][value >= 0 ? 0 : 1];
  const axes = total.map((value,i) => ({i, agreement:value * primary[i], contrast:Math.abs(primary[i] - secondary[i])}));
  const aligned = axes.reduce((best,axis) => axis.agreement > best.agreement ? axis : best);
  const contrast = axes.reduce((best,axis) => axis.contrast > best.contrast ? axis : best);
  const combatAxes = clash.answer.delta.map((value,axis) => {
    const neutral = answers.map((answer,index) => index !== clash.index ? answer : {
      delta: answer.delta.map((v,i) => i === axis ? 0 : v)
    });
    return {axis,value,gain:margin - gap(journeyVector(neutral))};
  });
  const telling = combatAxes.reduce((best,axis) => axis.gain > best.gain ? axis : best);
  const voice = el('div','','testimony');
  voice.append(el('h3','赶车人在手记里写道'),
    el('p','“' + clash.answer.memory + '。' + (telling.gain > 1e-9 && clash.impact > 0
      ? '那一刻，你愿意' + direction(telling.axis,telling.value) + '。' : '') + (clash.without < 0
      ? '单把这笔盖住，' + runnerUp.spec + runnerUp.job + '那页就会排在' + pick.spec + pick.job + '前头。'
      : clash.impact > 0 ? '这笔让' + pick.spec + pick.job + '那页比旁边那页更像你些。'
      : '光看交手这一笔，我还得把旁边那页也留着。') + '”'),
    el('p','“我还记得，' + other.answer.memory + '。”'),
    el('p',aligned.agreement > 0
      ? '“看你这一路，我想你愿意' + direction(aligned.i,total[aligned.i]) + '。我替你翻到这一页：' + pick.spec + pick.job + '。”'
      : '“你在不同地方用了不同的办法，我替你挑了两页。先翻开' + pick.spec + pick.job + '，再看看旁边那页。”'));
  paper.append(voice);
  const diary = el('ol','','diary');
  for (const answer of answers) {
    const item = el('li');
    item.append(el('strong',answer.text),el('br'),answer.effect);
    diary.append(item);
  }
  const journal = el('details');
  journal.append(el('summary','翻看沿路的 ' + answers.length + ' 笔记录'),diary);
  paper.append(journal,specializationGuide(pick));
  const companion = el('details','','alternate-guide');
  companion.append(el('summary','相近的一页 · ' + runnerUp.spec + runnerUp.job),
    el('p','把这两页摆在一起，' + pick.spec + pick.job + '那页更偏向' +
      direction(contrast.i,primary[contrast.i] - secondary[contrast.i]) + '；' + runnerUp.spec + runnerUp.job +
      '那页更偏向' + direction(contrast.i,secondary[contrast.i] - primary[contrast.i]) + '。'));
  for (const {index,answer} of evidence.filter(item => JOURNEY[item.index].combat)) {
    const alternative = JOURNEY[index].options.find(option => option !== answer &&
      rankJourney(answers.map((a,i) => i === index ? option : a))[0].id === runnerUp.id);
    if (alternative) {
      companion.append(el('p','你在《' + JOURNEY[index].title + '》中选了「' + answer.text +
        '」。如果当时选「' + alternative.text + '」，其余九步照旧，排在首位的就会是' +
        runnerUp.job + ' · ' + runnerUp.spec + '。','alternate-choice'));
      break;
    }
  }
  companion.append(specializationGuide(runnerUp));
  paper.append(companion);
  const label = el('label','昵称（选填）');
  label.htmlFor = 'trial-nickname';
  const field = el('input');
  field.id = label.htmlFor;
  field.autocomplete = 'off';
  field.placeholder = '给这页手记署个名';
  field.value = nickname;
  const help = el('small','最多 12 个字。填写后，分享图和分享链接都会带上署名。');
  help.id = 'signature-hint';
  field.setAttribute('aria-describedby',help.id);
  zone('signature').append(label, field, help);

  const shareBox = zone('share-panel');
  const preview = el('img','','png-preview');
  preview.alt = '可保存和复制的职业手记分享图';
  preview.hidden = true;
  let blob = null;
  let generation = 0;
  const copy = btn('复制图片', async () => {
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
      status('图片已复制，可直接粘贴到聊天窗口。');
    } catch {
      status('请右键上方卡图选择「复制图像」，手机可长按保存。');
    }
  });
  const download = btn('保存 PNG', () => {
    if (!blob) return;
    const a = el('a');
    a.href = preview.src;
    a.download = '职业手记-' + pick.job + pick.spec + '.png';
    a.click();
    status('已生成 PNG。');
  },'gold');
  const actions = el('div','','row');
  actions.append(download,copy,btn('预览收件人页面',() => {shared={ending:pick,nickname}; go('invite');}));
  const shareLabel = el('small');
  const links = zone('share-link');
  const frame = el('div', '', 'preview-frame');
  frame.append(preview);
  shareBox.append(frame,shareLabel,actions);
  const draw = async (editing = false) => {
    const current = ++generation;
    byline.hidden = !nickname;
    byline.textContent = nickname ? '署名　' + nickname : '';
    const url = shareLink(pick, nickname);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    preview.hidden = true;
    preview.removeAttribute('src');
    download.disabled = copy.disabled = true;
    blob = null;
    shareLabel.textContent = '正在绘制手记…';
    links.replaceChildren();
    if (url) linkControls(url, links);
    try {
      if (editing) {
        await new Promise(resolve => setTimeout(resolve, 140));
        if (!shareBox.isConnected || current !== generation) return;
      }
      const rendered = await cardImage(pick,nickname,url);
      if (!shareBox.isConnected || current !== generation) return;
      blob = rendered;
      previewUrl = URL.createObjectURL(blob);
      preview.src = previewUrl;
      preview.hidden = false;
      download.disabled = copy.disabled = false;
      shareLabel.textContent = url ? networkHint(url) + ' · 扫描卡图或复制链接' : '本机卡图 · 可保存或复制';
    } catch {
      if (shareBox.isConnected && current === generation) shareLabel.textContent = '手记图未生成，请刷新后重试。';
    }
  };
  function updateSignature() {
    const next = cleanNickname(field.value);
    if (nickname === next) return;
    nickname = next;
    draw(true);
  }
  field.oninput = event => { if (!event.isComposing) updateSignature(); };
  field.oncompositionend = updateSignature;
  field.onblur = () => { updateSignature(); field.value = nickname; };
  draw();
  const actionsRow = zone('row secondary');
  if (reviewMode) actionsRow.append(btn('存入我的档案',() => go(logged ? 'archive' : 'login')));
  actionsRow.append(btn('返回上一步',previousAct,'link'),btn('重走故事',start,'link'));
}
function openAddress() {
  const params = new URLSearchParams(location.hash.slice(1));
  const ending = endings.get(params.get('s'));
  if (ending || location.hash === '#invite') {
    shared = ending ? {ending, nickname:cleanNickname(params.get('n'))} : null;
    go('invite');
  } else start();
}
const sceneCamera = setupSceneCamera();
const chapterTurn = createChapterTurn();
window.addEventListener('hashchange', openAddress);
openAddress();
if (reviewMode) {
  chapterTurn.review({
    reset() {
      answers.splice(0, answers.length, JOURNEY[0].options[0]);
      pick = runnerUp = shared = null;
      nickname = '';
      screen = 'act';
      render();
    },
    choose() { paper.querySelectorAll('.answers button')[1].click(); }
  });
}

function setupSceneCamera() {
  const scene = document.getElementById('scene');
  const frame = scene.querySelector('.scene-camera');
  const art = frame.querySelector('img');
  const motion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let width, height, artWidth, artHeight, reachX, reachY;
  let x = 0, y = 0, targetX = 0, targetY = 0, lastTime = 0, tick = 0;
  let canvas, drawDepth, triedDepth = false;

  function draw() {
    if (!artWidth || !motion.matches) return;
    const dx = x * reachX, dy = y * reachY;
    if (drawDepth) {
      drawDepth(width / artWidth, height / artHeight, dx / artWidth, dy / artHeight,
        x * Math.min(reachX * 0.22, 15) / artWidth, y * Math.min(reachY * 0.22, 7) / artHeight);
    } else {
      art.style.transform = 'translate(calc(-50% - ' + dx + 'px), calc(-50% - ' + dy + 'px))';
    }
  }

  function resize() {
    if (!art.complete || !art.naturalWidth || !motion.matches) {
      artWidth = 0;
      x = y = 0;
      holdView();
      art.removeAttribute('style');
      if (canvas) canvas.hidden = true;
      return;
    }
    width = frame.clientWidth;
    height = frame.clientHeight;
    if (!width || !height) return;
    // Leave some sky and road outside even when the frame fits one axis exactly.
    const coverScale = Math.max(width / art.naturalWidth, height / art.naturalHeight);
    const scale = Number(scene.dataset.act) > 0
      ? Math.min(1, 1.055 * coverScale)
      : 1.14 * coverScale;
    artWidth = art.naturalWidth * scale;
    artHeight = art.naturalHeight * scale;
    reachX = Math.max(0, Math.min((artWidth - width) / 2 - 1, width * 0.40));
    reachY = Math.max(0, Math.min((artHeight - height) / 2 - 1, height * 0.30));
    art.style.width = artWidth + 'px';
    art.style.height = artHeight + 'px';
    if (drawDepth) {
      const ratio = Math.min(devicePixelRatio || 1, 1.5);
      const pixelsWide = Math.round(width * ratio), pixelsHigh = Math.round(height * ratio);
      if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
      if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
      canvas.hidden = false;
    }
    draw();
  }

  function step(time) {
    const blend = 1 - Math.exp(-Math.min(time - lastTime, 80) / 85);
    lastTime = time;
    x += (targetX - x) * blend;
    y += (targetY - y) * blend;
    if (Math.max(Math.abs(targetX - x), Math.abs(targetY - y)) < 0.0008) {
      x = targetX;
      y = targetY;
      tick = 0;
    } else tick = requestAnimationFrame(step);
    draw();
  }

  function aim(nextX, nextY) {
    targetX = nextX;
    targetY = nextY;
    if (tick || (x === nextX && y === nextY)) return;
    lastTime = performance.now();
    tick = requestAnimationFrame(step);
  }

  function holdView() {
    cancelAnimationFrame(tick);
    tick = 0;
    targetX = x;
    targetY = y;
  }

  function point(event) {
    if (event.pointerType === 'touch' || !motion.matches || !artWidth) return;
    if (!triedDepth && art.complete && art.naturalWidth) {
      triedDepth = true;
      canvas = document.createElement('canvas');
      try { drawDepth = makeDepthPainter(canvas, art); }
      catch { drawDepth = null; } // A browser can restrict textures while still displaying the image.
      if (drawDepth) {
        frame.append(canvas);
        canvas.addEventListener('webglcontextlost', () => {
          drawDepth = null;
          canvas.hidden = true;
          draw();
        });
        resize();
      }
    }
    const box = frame.getBoundingClientRect();
    const axis = value => Math.max(-1, Math.min(1, value * 2 - 1));
    aim(axis((event.clientX - box.left) / box.width), axis((event.clientY - box.top) / box.height));
  }

  scene.addEventListener('pointerenter', point);
  scene.addEventListener('pointermove', point);
  scene.addEventListener('pointerleave', holdView);
  scene.addEventListener('pointercancel', holdView);
  window.addEventListener('blur', holdView);
  document.addEventListener('visibilitychange', () => { if (document.hidden) holdView(); });
  motion.addEventListener('change', resize);
  new ResizeObserver(resize).observe(frame);
  art.addEventListener('load', () => {
    if (drawDepth) drawDepth.upload(art);
    resize();
  });
  resize();
  return {
    snapshot() {
      const still = el('div','','turn-sheet');
      still.append(art.cloneNode(false));
      if (drawDepth && canvas && !canvas.hidden) {
        const image = canvas.cloneNode(false);
        const context = image.getContext('2d');
        if (context) {
          draw();
          context.drawImage(canvas, 0, 0);
          still.append(image);
        }
      }
      return still;
    },
    setSource(src) {
      if (art.getAttribute('src') === src) return;
      holdView();
      x = y = targetX = targetY = 0;
      artWidth = 0;
      if (canvas) canvas.hidden = true;
      art.removeAttribute('style');
      art.src = src;
    }
  };

  // Sample the original painting once per pixel. The depth field follows its
  // wagon, ridge and framing trees in original image coordinates.
  function makeDepthPainter(canvas, image) {
    const gl = canvas.getContext('webgl', {alpha:false, antialias:false, depth:false, stencil:false});
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `
        attribute vec2 corner;
        varying vec2 frameUV;
        void main() {
          frameUV = corner * vec2(0.5, -0.5) + 0.5;
          gl_Position = vec4(corner, 0.0, 1.0);
        }`],
      [gl.FRAGMENT_SHADER, `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif
        uniform sampler2D painting;
        uniform vec2 viewSize, pan, parallax;
        varying vec2 frameUV;
        void main() {
          vec2 uv = (frameUV - 0.5) * viewSize + 0.5 + pan;
          float ground = smoothstep(0.34, 0.76, uv.y);
          float wagon = smoothstep(0.40, 0.52, uv.x) * (1.0 - smoothstep(0.78, 0.86, uv.x))
                      * smoothstep(0.18, 0.34, uv.y);
          float branches = 1.0 - smoothstep(0.01, 0.13, min(uv.x, 1.0 - uv.x));
          float depth = max(ground, max(wagon, branches * 0.82));
          gl_FragColor = texture2D(painting, uv - (1.0 - depth) * parallax);
        }`]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    if (gl.getError() !== gl.NO_ERROR) return null;
    const view = gl.getUniformLocation(program, 'viewSize');
    const pan = gl.getUniformLocation(program, 'pan');
    const depth = gl.getUniformLocation(program, 'parallax');
    const paint = (w, h, dx, dy, nearX, nearY) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(view, w, h);
      gl.uniform2f(pan, dx, dy);
      gl.uniform2f(depth, nearX, nearY);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    paint.upload = img => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    };
    return paint;
  }
}
