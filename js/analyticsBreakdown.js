// 全站访问统计与本地交互稿共用的只读排行和来源明细。
const ANX_EVENT_LABEL = {
  decor_profession_filter:'筛选家具制造专业', decor_recipe_view:'查看家具配方',
  decor_recipe_expand:'展开家具基础原料', decor_recipe_failed:'家具配方加载失败',
  decor_recent_view:'家具收录提示曝光',
  decor_recent_open:'打开新收录家具',
  decor_recent_item:'从新收录查看家具',
  decor_recent_back:'退出家具收录批次',
  collection_recent_view:'幻化收录提示曝光',
  collection_recent_open:'打开新收录幻化',
  collection_recent_item:'从新收录查看幻化',
  collection_recent_back:'退出幻化收录批次',
  home_keystone_view:'首页目标分数规划器卡曝光',
  home_keystone_click:'点击首页目标分数规划器卡', home_tools_keystone_click:'从全部工具进入目标分数规划器',
  keystone_tab:'点击排行榜内的目标分数规划器页签',
  keystone_submit:'发起角色查询',keystone_request_error:'角色请求读取失败',
  keystone_one:'采用前 1% 分数线',keystone_tenth:'采用前 0.1% 分数线',
  keystone_recent:'从最近查询重查角色',keystone_forget:'删除一条最近查询',keystone_forget_all:'清空最近查询',
  keystone_search:'跨服搜索完成（含无匹配）',keystone_search_empty:'跨服搜索无匹配',keystone_search_error:'跨服搜索请求失败',
  keystone_search_filter:'按职业筛选跨服候选',keystone_search_page:'跨服角色候选翻页',keystone_search_source:'点击跨服角色数据来源',
  keystone_pick:'选中跨服候选角色',keystone_armory_search:'点击国服英雄榜查同名',
  keystone_season:'切换规划赛季', keystone_armory:'打开国服英雄榜',
  keystone_by_name:'切换服务器和角色名', keystone_by_url:'切换英雄榜链接',
  keystone_realms_error:'国服服务器列表读取失败',keystone_realms_retry:'重试服务器列表',keystone_name_success:'选服查名成功',
  keystone_realm_open:'打开服务器选择器',keystone_realm_letter:'切换服务器首字母',keystone_realm_pick:'选中服务器',
  keystone_open:'进入目标分数规划器',
  keystone_cutoffs:'载入各区预估线',
  keystone_target:'采用地区预估线',
  keystone_profile:'角色成绩载入成功',
  keystone_error:'角色查询报错（含输入错误）',
  keystone_manual:'手填成绩生成方案',
  keystone_steady:'生成稳妥冲分方案',
  keystone_fast:'生成效率冲分方案',
  keystone_met:'目标已达到',
  keystone_limit:'所选层数上限不足',
  keystone_unavailable:'赛季数据读取失败',

  update_home_b:'普通更新标新',
  update_home_a:'单次重点提醒展示',
  update_home_a_persist:'持续重点提醒展示',
  update_home_fold:'收起首页提醒',
  update_home_unfold:'恢复首页提醒',
  update_home_all:'展开全部首页提醒',
  update_home_s:'单次紧急提醒展示',
  update_home_persist:'持续紧急提醒展示',
  update_home_open:'从首页提醒进入',
  update_home_close:'关闭本次提醒',
  update_highlights:'打开本期亮点',
  update_logs:'打开完整日志',
  update_read:'首次查看本期公告',
  update_related:'展开关联日志',
  update_cta:'打开本期跳转页面',
  update_past:'打开往期跳转页面',
  update_version:'按版本筛选日志',
  update_filter:'按类型筛选日志',
  update_detail:'切换日志详情',
  update_retry:'重新读取公告',
  update_admin_save:'保存草稿',
  update_admin_publish:'立即发布',
  update_admin_withdraw:'撤回公告',
  update_admin_schedule:'预约发布',
  update_admin_cancel:'取消预约',
  update_admin_delete:'删除草稿或已撤公告',
  update_admin_preview:'查看发布预览',
  update_admin_try:'试跳目标页面',
  update_admin_error:'公告操作失败',
  update_admin_copy:'复制为草稿',
  update_admin_search:'查询跳转目标',
  update_admin_select:'选择跳转目标',
  update_admin_open:'切换公告',
  update_admin_new:'新建公告',
  update_admin_art:'更换背景插画',
  update_admin_persist:'切换紧急公告持续展示',
  update_admin_pin:'切换重点公告持续展示',
  update_admin_window:'保存带时间范围的公告',
  article_share_open:'打开文章分享面板', article_share_link:'成功复制文章链接',
  article_share_copy:'成功复制文章标题和链接', article_share_poster:'预览文章海报',
  article_share_download:'发起文章海报下载', article_share_fallback:'显示文章手动复制框',
  article_share_error:'文章分享操作失败', article_share_receive:'通过分享链接打开正文',
  guide_job:'攻略选择职业', guide_spec:'攻略进入专精',
  guide_filter:'攻略筛选', guide_search:'攻略搜索', guide_empty:'攻略搜索无结果',
  guide_suggest:'攻略选择联想', guide_read:'攻略有效阅读', guide_video:'攻略视频加载请求',
  guide_like:'攻略点赞', guide_unlike:'攻略取消点赞', guide_save:'攻略收藏或移动',
  guide_remove:'攻略移出收藏', guide_folder:'攻略删除收藏夹', guide_comment:'攻略发表评论',
  guide_uncomment:'攻略删除评论', guide_history:'攻略删除历史', guide_format:'攻略排版',
  guide_frame:'攻略调整取景', guide_card:'攻略插入卡片', guide_outlink:'攻略打开链接',
  guide_parse:'攻略读取摘要', guide_parse_fail:'攻略摘要读取失败', guide_declare:'攻略内容声明',
  guide_invalid:'攻略声明不全', guide_create:'攻略创建草稿', guide_draft:'攻略手动保存',
  guide_auto:'攻略自动同步', guide_restore:'攻略恢复草稿', guide_image:'攻略插入图片',
  guide_cover:'攻略更换封面', guide_insert:'攻略插入内容', guide_preview:'攻略切换发布位',
  guide_submit:'攻略提交审核', guide_discard:'攻略删除云端草稿', guide_discard_local:'攻略删除本机备份', guide_approve:'攻略审核通过',
  guide_reject:'攻略退回补充', guide_publish:'攻略发布', guide_revise:'攻略修订',
  guide_withdraw:'攻略撤回', guide_reference:'攻略选择引用', guide_conflict:'攻略草稿冲突',
  guide_failure:'攻略写入失败', guide_composer:'攻略打开编辑器', guide_reading:'攻略打开我的阅读',
  guide_drafts:'攻略查看草稿箱', guide_review:'攻略查看审阅池', guide_post:'攻略打开正文',
  home_guides_entry:'首页打开全部攻略', home_guides_post:'首页打开攻略正文', home_guides_write:'首页写攻略',
  terms_guide:'从词条查看关联攻略',
  news_home_product:'首页蓝帖切换服别', news_home_ptr:'首页蓝帖切换 PTR',
  news_home_days:'首页蓝帖切换时间', news_home_reset:'首页蓝帖清除筛选',
  news_home_all:'首页打开全部蓝帖', news_home_matches:'首页查看匹配蓝帖',
  news_home_article:'首页打开蓝帖正文', news_home_empty:'首页蓝帖筛选无结果',
  news_home_error:'首页蓝帖筛选失败', news_home_retry:'首页蓝帖重新读取',
  news_archive_product:'蓝帖列表切换服别', news_archive_source:'蓝帖列表切换来源',
  news_archive_stage:'蓝帖列表切换内容类型', news_archive_days:'蓝帖列表切换时间',
  news_archive_reset:'蓝帖列表清除筛选', news_archive_page:'蓝帖列表翻页',
  news_archive_empty:'蓝帖列表无结果',
  home_tools_open:'打开全部工具', home_tools_click:'从全部工具进入', home_tools_edit:'调整首页工具',
  home_tools_save:'保存首页工具', home_tools_reset:'恢复默认工具',
  home_tools_new_view:'新工具提示曝光', home_tools_new_add:'保存新增工具',
  home_tools_default_preview:'查看默认首页', home_tools_personal_restore:'切回个人首页',
  home_news_expand:'展开首页蓝帖', home_news_collapse:'收起首页蓝帖',
  terms_search:'检索词条', terms_resolve:'解析词条', terms_card:'打开词条卡片', terms_detail:'查看词条详情',
  terms_change:'查看词条变更', terms_source:'查看词条来源', terms_error:'词条读取失败',
  terms_class:'按职业筛选词条', terms_spec:'按专精筛选词条', terms_kind:'按来源或施放方式筛选词条',
  terms_hero:'按英雄天赋筛选词条', terms_page:'词条翻页',
  decor_fx_ready:'家具特效就绪', decor_fx_play:'播放家具特效', decor_fx_pause:'暂停家具特效',
  decor_fx_trigger:'触发家具演示', decor_fx_failed:'家具特效加载失败',
  terms_spell_peek:'展示关联技能悬浮卡', terms_spell_link:'点击正文关联技能', terms_talent_link:'点击关联天赋',
  lootdrop_search:'掉落搜索有结果', lootdrop_empty:'掉落搜索无结果',
  lootdrop_season:'切换掉落赛季', lootdrop_source:'切换掉落来源',
  lootdrop_instance:'选择掉落副本', lootdrop_filter:'筛选掉落装备',
  lootdrop_sets:'查看套装一览', lootdrop_detail:'查看掉落装备详情',
  lootdrop_copy:'复制掉落物品编号', lootdrop_difficulty:'切换团本难度',
  lootdrop_level:'切换地下城难度或钥石层数', lootdrop_reward:'切换团本或地下城奖励档位',
  lootdrop_appearance:'点击掉落详情中的查看外观',
  lootdrop_upgrade_open:'展开装备升级明细', lootdrop_upgrade_rank:'调整升级测算的当前等级',
  lootdrop_upgrade_target:'调整升级测算的目标等级',
  lootdrop_df:'巨龙时代', lootdrop_tww:'地心之战', lootdrop_mid:'至暗之夜',
  lootdrop_track:'切换升级轨道', lootdrop_stage:'切换赛季阶段', lootdrop_stat_level:'切换属性装等',
  lootdrop_history_level:'历史钥石层数', lootdrop_history_reward:'历史奖励来源', lootdrop_history_difficulty:'历史团本难度',
  lootdrop_set_class:'切换套装职业', lootdrop_set_spec:'切换套装专精', lootdrop_set_piece:'展开套装部件',
  lootdrop_set_origin:'查看兑换物来源', lootdrop_set_return:'返回对应套装', lootdrop_stat_retry:'重试属性读取',
  lootdrop_model:'掉落详情加载 3D 外观', lootdrop_model_color:'切换掉落外观配色',
  lootdrop_try_on:'掉落试衣间试穿', lootdrop_body:'掉落试衣间切换种族或体型',
  lootdrop_look_save:'掉落试衣间保存搭配', lootdrop_look_share:'掉落试衣间复制搭配链接或代码',
  lootdrop_look_receive:'掉落试衣间应用分享', lootdrop_look_import:'掉落试衣间手动导入',
  lootdrop_slot_search:'掉落试衣间按部位搜索', lootdrop_slot_empty:'掉落试衣间搜索无结果',
  lootdrop_slot_pick:'掉落试衣间更换装备', lootdrop_model_fail:'掉落详情模型加载失败',
  lootdrop_try_fail:'掉落试衣间试穿失败',
  library_collection:'从资料库前往幻化图鉴', library_terms:'从资料库前往职业与技能',
  library_entry:'从顶栏打开资料库', library_drops:'从资料库前往副本掉落',
  library_sets:'从资料库前往套装一览', library_shop:'从资料库前往历期商栈',
  home_drops_click:'点击首页副本掉落卡', home_rankings_click:'点击首页排行榜卡',
  collection_entry:'点击首页幻化图鉴入口', collection_scope:'切换幻化图鉴栏目',
  collection_page_size:'调整图鉴每页数量', collection_home:'从幻化图鉴返回首页',
  collection_season:'切换外观赛季', collection_instance:'按副本筛选外观', collection_page:'图鉴装备翻页',
  collection_filter:'筛选幻化部位', collection_search:'图鉴搜索有结果',
  collection_empty:'图鉴搜索无结果', collection_item:'选择幻化装备',
  collection_dye:'切换幻化难度', collection_model:'装备模型加载成功',
  collection_source:'查看外观来源', collection_light:'切换装备光效',
  collection_illusion:'查看幻象来源', collection_illusion_ready:'幻象实装载入成功',
  collection_illusion_switch:'切换武器幻象', collection_illusion_compare:'对照武器原貌',
  collection_illusion_pause:'切换幻象播放', collection_illusion_page:'幻象翻页',
  collection_illusion_filter:'筛选幻象来源', collection_slot_search:'试衣间按部位搜索',
  collection_slot_empty:'部位搜索无结果', collection_slot_pick:'选装试穿成功',
  collection_try:'图鉴试衣间试穿成功', collection_body:'图鉴试穿切换种族或体型',
  collection_save:'图鉴保存搭配', collection_share:'图鉴复制分享',
  collection_import:'图鉴导入搭配', collection_receive:'图鉴从分享应用搭配',
  collection_outfit:'查看搭配来源', collection_retry:'图鉴重试成功',
  collection_error:'图鉴预览失败',
  shop_admin_open:'查看商栈监测', shop_admin_refresh:'刷新商栈监测', shop_admin_alert:'看到商栈异常提醒', shop_admin_error:'商栈监测读取失败',
  shop_preview:'查看奖励预告', shop_provisional:'查看初录月单', shop_official:'查看公告核对月单', shop_previous:'从商栈直达上期',
  shop_visible:'首页商栈曝光', shop_entry:'点击首页商栈入口',
  calendar_open:'打开活动日历', calendar_month:'切换日历月份', shop_body:'切换试穿种族或体型',
  calendar_season_banner:'从横幅查看赛季与版本', calendar_season_panel:'从日历查看赛季与版本',
  calendar_season_source:'点击赛季与版本公告', calendar_season_back:'从赛季与版本返回日历',
  calendar_season_plan:'从赛季与版本点击冲分规划',
  wow_token_open:'展开时光徽章行情', wow_token_market:'切换时光徽章服务器', wow_token_period:'切换时光徽章时段',
  wow_token_card_market:'首页切换时光徽章服别', wow_token_source:'点击时光徽章报价来源',
  shop_month:'查看商栈月单', shop_detail:'查看商栈商品或奖励详情', shop_model:'查看商栈 3D 外观', shop_demo:'播放商栈商品展示视频',
  shop_try:'进入商栈试衣间并试穿', shop_save:'保存商栈搭配', shop_share:'复制商栈分享链接或代码',
  shop_receive:'从分享链接应用搭配', shop_import:'手动导入搭配',
  raid_review_entry:'点击首页团本复盘', raid_review_loaded:'成功读取团本复盘',
  raid_review_fight:'查看单把复盘', raid_review_copy:'复制团本复盘链接',
  visit_foreground:'前台出现有效内容', visit_read:'前台停留满十秒', visit_action:'首次主动操作',
  page_view: '浏览页面', tab_click: '点击导航页签', user_register: '注册账号',
  guild_create: '创建公会', guild_join: '加入公会', attendance_save: '保存考勤',
  loot_assign: '保存装备分配', wishlist_add: '添加心愿装备', smart_import: '完成智能导入',
  decor_plan_add: '将家具加入方案单', decor_plan_save: '保存方案单',
  decor_plan_create: '创建方案单', decor_plan_switch: '切换方案单',
  decor_plan_export_text: '复制方案单文本', decor_plan_export_image: '导出方案单图片',
  font_apply_success: '应用字体并回读成功', raid_roster_apply: '应用出战名单并重算',
  home_banner_visible: '看见首页活动', home_banner_click: '打开首页活动', blue_news_interaction: '官方蓝帖阅读与互动'
};
// 仅用于回看旧日期的事件榜，已下线动作不再纳入采集或专项面板。
const ANX_RETIRED_EVENT_LABEL = {
  home_guides_tab:'首页切换至职业攻略（历史）', home_terms_tab:'首页切换至技能与套装（历史）',
  home_terms_entry:'从首页进入词条（历史）',
  guide_recommend:'攻略查看推荐（历史）', guide_open_rec:'攻略打开推荐（历史）',
  guide_interest:'攻略保存兴趣（历史）'
};
function anxEsc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const ANX_TAB_LABEL = {
  guides:'职业攻略',
  'trading-post':'商栈',
  collection:'幻化图鉴', terms:'技能与套装词条',
  'raid-review':'团本复盘',
  team:'公会大厅', house:'家宅房屋', assets:'我的资产', privacy:'展示与隐私', claims:'公会与认领',
  personal:'个人生涯', characters:'我的角色', guild:'公会战报', 'guild-settings':'公会资料', 'guild-permissions':'成员权限', 'blue-news':'官方蓝帖',
  dashboard: '仪表盘', members: '成员管理', attendance: '考勤记录', loot: '装备分配',
  wishlist: '心愿单', reports: '统计报表', data: '数据管理', changelog: '管家更新', 'update-admin':'公告管理',
  lootdrop: '副本掉落', decor: '家宅图鉴', datacenter: '数据中心', login: '登录墙',
  // 任务书 #60 WP1：新 IA 页签四键（旧键原样保留，历史数据兼容展示）
  home: '首页', 'team-guide': '团队引导', 'decor-plan': '方案单', community: '家宅分享', rankings: '排行榜', 'font-manager': '字体管理器', 'raid-planner': '战术规划器', trial: '职业与专精测试'
};

function anxPageLabel(p) {
  if (p === 'decor') return '家宅公示页';
  if (p === 'data') return '掉落公示页';
  if (p.startsWith('index:')) return '主站·' + (ANX_TAB_LABEL[p.slice(6)] || p.slice(6));
  return p;
}

function anxNavigationLabel(row) {
  if (row.level !== 1 && row.level !== 2) return '目标不明';
  const key = row.page.slice(6);
  const name = row.level === 2 && key === 'personal' ? '档案总览' : ANX_TAB_LABEL[key];
  return name ? (row.level === 1 ? '一级·' : '二级·') + name : '目标不明';
}

// REQ-216. The trial classifies browser identifiers, never account identities.
function anxVisitQualityHtml(trial) {
  if (!trial) return '';
  const time=ms=>new Date(new Date(ms).getTime()+8*3600000).toISOString().slice(0,16).replace('T',' ');
  const stats=trial.stats;
  const state={active:'进行中',ended:'已结束',pending:'尚未开始'}[trial.status];
  const dates=time(trial.start)+' 至 '+time(trial.end);
  const panel=(content)=>'<section class="card anx-quality" aria-label="七天访问观察">'+
    '<h3 class="anx-panel-title">七天访问观察 · '+state+'</h3>'+
    '<p class="anx-count-note">北京时间 '+dates+'。'+(stats?'本次统计 '+time(stats.from)+' 至 '+time(stats.until)+'。':'')+'</p>'+
    content+'</section>';
  if (!stats) return panel('<p class="anx-count-note">'+(trial.unavailable?
    '观察数据暂时无法读取，原访问统计仍可查看。':'所选范围暂无已开始的观察时段。')+'</p>');
  const row=(label,r)=>'<tr><th scope="row">'+anxEsc(label)+'</th>'+
    [r.visitors,r.acted,r.lingered,r.opened,r.home_only].map(count=>'<td>'+(Number.isSafeInteger(count)?count:'—')+'</td>').join('')+'</tr>';
  return panel('<div class="anx-quality-scroll"><table class="anx-table"><thead><tr>'+
    '<th scope="col">日期</th><th scope="col">前台访客</th><th scope="col">有操作</th><th scope="col">仅停留 ≥10 秒</th>'+
    '<th scope="col">仅打开</th><th scope="col">其中只看首页</th></tr></thead><tbody>'+
    row('区间去重',stats.total)+stats.days.slice().reverse().map(d=>row(d.day,d)).join('')+'</tbody></table></div>'+
    '<p class="anx-count-note">前台访客按浏览器标识去重。每个标识按最强证据归入一组，操作优先，静读其次。静读只表示页面在前台停留，不能确认真人身份。</p>'+
    '<p class="anx-count-note">只看首页包含三组中仅在首页出现的访客，单独列示，不重复相加。区间与每天各自去重，首尾可能为部分时段。</p>');
}

function anxOverviewCardsHtml(d, range) {
  return `<div class="card anx-card"><div class="anx-card-label">总 PV</div><div class="anx-card-num">${d.cards.pv}</div></div>
      <div class="card anx-card"><div class="anx-card-label">总 UV</div><div class="anx-card-num">${d.cards.uv}</div></div>
      <div class="card anx-card"><div class="anx-card-label">日均 DAU</div><div class="anx-card-num">${d.cards.dau_avg}</div></div>
      ${anxRegistrationCardsHtml(d.registrations, range)}`;
}

function anxRegistrationCardsHtml(registrations, range) {
  const period = {today:'今日', '3d':'近3天', '7d':'近7天', '30d':'近30天', '90d':'近90天', custom:'所选时段'}[range] || '所选时段';
  const accountCount = value => Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('zh-CN') : '暂不可用';
  return `<div class="card anx-card"><div class="anx-card-label">总注册用户</div><div class="anx-card-num">${accountCount(registrations?.total)}</div></div>
      <div class="card anx-card"><div class="anx-card-label">${period}新增注册</div><div class="anx-card-num">${accountCount(registrations?.new)}</div></div>`;
}

function anxBarsHtml(items, getLabel, getV1, getV2, v1Name, v2Name) {
  if (!items.length) return '<div class="anx-panel-empty">暂无数据</div>';
  const max = Math.max(1, ...items.map(getV1));
  return items.map(it => {
    const v1 = getV1(it), v2 = getV2(it);
    return `<div class="anx-bar-row">
      <span class="anx-bar-label" title="${anxEsc(getLabel(it))}">${anxEsc(getLabel(it))}</span>
      <span class="anx-bar-track"><span class="anx-bar-fill" style="width:${((v1 / max) * 100).toFixed(1)}%"></span></span>
      <span class="anx-bar-num">${v1} <em>${v1Name}</em> · ${v2} <em>${v2Name}</em></span>
    </div>`;
  }).join('');
}

function anxTableHtml(headers, rows) {
  if (!rows.length) return '<div class="anx-panel-empty">暂无数据</div>';
  return `<table class="anx-table"><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

const ANX_GRAIN_LABEL = { hour: '小时', day: '天', week: '周', month: '月' };
const ANX_HISTORY_PAGE_SIZE = 8;
const ANX_CHANNEL_LABEL = {
  tag_nga:'NGA 推广链接', tag_qq:'QQ 推广链接', tag_wechat:'微信推广链接', tag_bilibili:'哔哩哔哩推广链接',
  search:'搜索来源域', nga:'NGA 来源域', internal:'本站跳转', local:'本机来源',
  external:'其他外站', unknown:'直接打开或来源未知'
};
function anxRefLabel(ref) {
  return !ref || ref === '直接访问' ? ANX_CHANNEL_LABEL.unknown : ref;
}

function anxSourceHistoryHtml(refs, state) {
  if (!refs.length) return '';
  if (!refs.every(ref => Array.isArray(ref.periods))) {
    return '<p class="anx-count-note">来源分时明细暂未就绪。</p>';
  }
  const options = refs.map((ref, i) =>
    `<option value="${i}"${ref.ref_dom === state.sourceName ? ' selected' : ''}>${anxEsc(anxRefLabel(ref.ref_dom))}</option>`
  ).join('');
  return `<details class="anx-source-history" data-ref-history${state.sourceOpen ? ' open' : ''}>
    <summary>按时间查看</summary>
    <div class="anx-source-picker"><label for="anxSourceSelect">访问来源</label>
      <select class="form-select" id="anxSourceSelect">${options}</select></div>
    <p class="anx-count-note">按${ANX_GRAIN_LABEL[state.appliedGrain]}统计（北京时间），最新在前。每段访客单独去重。</p>
    <div class="anx-source-rows"></div>
    <div class="anx-source-pager" hidden>
      <button type="button" class="btn btn-secondary" data-step="-1">较新</button>
      <span aria-live="polite"></span>
      <button type="button" class="btn btn-secondary" data-step="1">较早</button>
    </div>
  </details>`;
}

function anxBindSourceHistory(data, state) {
  const details = document.querySelector('#anxBody [data-ref-history]');
  if (!details) return;
  const select = details.querySelector('select');
  const pager = details.querySelector('.anx-source-pager');
  const series = data.series || [];
  const pageCount = Math.max(1, Math.ceil(series.length / ANX_HISTORY_PAGE_SIZE));
  const grain = state.appliedGrain;
  let periods;
  function selectSource() {
    const source = data.refs[select.selectedIndex];
    state.sourceName = source.ref_dom;
    periods = new Map(source.periods.map(p => [p.bucket, p]));
  }
  function render() {
    if (!periods) selectSource();
    const page = Math.min(state.sourcePage, pageCount - 1);
    state.sourcePage = page;
    const end = series.length - page * ANX_HISTORY_PAGE_SIZE;
    const rows = series.slice(Math.max(0, end - ANX_HISTORY_PAGE_SIZE), end).reverse().map(({ bucket }) => {
      const time = grain === 'hour' ? bucket.slice(0, 16).replace('T', ' ') :
        grain === 'month' ? bucket.slice(0, 7) : bucket.slice(0, 10);
      const p = periods.get(bucket);
      return [anxEsc(time), p?.pv ?? 0, p?.uv ?? 0];
    });
    details.querySelector('.anx-source-rows').innerHTML = anxTableHtml(
      [grain === 'week' ? '周起始日' : '时间', '浏览量 PV', '访客数 UV'], rows);
    pager.hidden = pageCount <= 1;
    pager.querySelector('span').textContent = `${page + 1} / ${pageCount}`;
    pager.querySelector('[data-step="-1"]').disabled = page === 0;
    pager.querySelector('[data-step="1"]').disabled = page + 1 === pageCount;
  }
  details.addEventListener('toggle', () => {
    if (!details.isConnected) return;
    state.sourceOpen = details.open;
    if (details.open) render();
  });
  select.addEventListener('change', () => { selectSource(); state.sourcePage = 0; render(); });
  pager.addEventListener('click', event => {
    const button = event.target.closest('button[data-step]');
    if (!button || button.disabled) return;
    state.sourcePage += Number(button.dataset.step);
    render();
  });
  if (details.open) render();
}

function anxBreakdownPanelsHtml(d, state) {
  const refs = d.refs || [];
  const events = (d.events || []).map(({ event, cnt }) => {
    const code = anxEsc(event);
    const name = Object.hasOwn(ANX_EVENT_LABEL, event) ? ANX_EVENT_LABEL[event]
      : Object.hasOwn(ANX_RETIRED_EVENT_LABEL, event) ? ANX_RETIRED_EVENT_LABEL[event] : `其他事件（${code}）`;
    return [`<span title="${code}">${name}</span>`, cnt];
  });
  return `
      <div class="card anx-panel" role="region" aria-label="流量渠道" tabindex="0">
        <div class="anx-panel-title">流量渠道</div>
        ${d.trial_invites === null ? '' : d.trial_invites
          ? `<p class="anx-invite-line"><strong>职业手记邀请</strong> ${anxEsc(d.trial_invites.pv)} 次浏览 · ${anxEsc(d.trial_invites.uv)} 位访客</p>`
          : '<p class="anx-count-note">职业手记邀请流量暂不可用。</p>'}
        ${Array.isArray(d.channels) ? anxTableHtml(['渠道','浏览量 PV','访客数 UV'],
          d.channels.map(row => [anxEsc(ANX_CHANNEL_LABEL[row.channel] || row.channel),row.pv,row.uv])) :
          '<p class="anx-count-note">渠道汇总尚未就绪，可先查看来源域明细。</p>'}
        <p class="anx-count-note">每次浏览归入一个渠道，优先采用链接标记，其次采用来源域。各渠道访客分别去重。</p>
        <details class="anx-source-history"><summary>生成带渠道标记的链接</summary>
          <div class="anx-source-picker">
            <select class="form-select" aria-label="推广渠道" data-share-channel>
              <option value="qq">QQ</option><option value="nga">NGA</option><option value="wechat">微信</option><option value="bilibili">哔哩哔哩</option>
            </select>
            <select class="form-select" aria-label="推广页面" data-share-path>
              <option value="/">首页</option><option value="/raid-planner/">战术规划器</option><option value="/font-manager/">字体管理器</option>
              <option value="/housing-decor">家宅图鉴</option><option value="/rankings">排行榜</option>
              <option value="/library/collection/">幻化图鉴</option><option value="/guides/">职业攻略</option>
            </select></div>
          <input class="form-input" aria-label="推广链接" readonly data-share-url value="https://wow.ddctl.com/?utm_source=qq">
          <button type="button" class="btn btn-secondary" data-copy-share>复制链接</button>
          <span aria-live="polite" data-share-status></span>
        </details>
      </div>
      <div class="card anx-panel" role="region" aria-label="来源域 TOP10" tabindex="0">
        <div class="anx-panel-title">来源域 TOP10</div>
        ${anxBarsHtml(refs, it => anxRefLabel(it.ref_dom), it => it.pv || 0, it => it.uv || 0, 'PV', 'UV')}
        ${anxSourceHistoryHtml(refs, state)}
      </div>
      <div class="card anx-panel" role="region" aria-label="事件 TOP" tabindex="0">
        <div class="anx-panel-title">事件 TOP</div>
        ${anxTableHtml(['事件', '次数'], events)}
        <p class="anx-count-note">应用出战名单和应用字体的成功次数从本版上线后开始记录。</p>
      </div>${anxBannerPanelHtml(d.banners)}${anxShopPanelHtml(d, state.applied?.page)}${anxCollectionPanelHtml(d, state.applied?.page)}
      ${anxRecentAndPlanHtml(d, state.applied?.page)}${anxDecorEffectsHtml(d, state.applied?.page)}${anxLootdropPanelHtml(d, state.applied?.page)}${anxHomeAndTermsHtml(d, state.applied?.page)}
      ${anxArticleSharePanelHtml(d, state.applied?.page)}${anxGuidePanelHtml(d, state.applied?.page)}`;
}

function anxActivityPanelHtml(d, page, {key, title, summary, context, entry, actions, note}) {
  // 只展示已查询的页面范围。筛掉的另一端并不代表零次。
  const both = page === 'all' || page === 'index';
  const home = !!entry && (both || page === 'index:home');
  const inside = both || page === key;
  if (!home && !inside) return '';
  const counts = new Map((d.events || []).map(row => [row.event, row.cnt]));
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n.toLocaleString('zh-CN') : '暂不可用';
  const views = d.pages?.find(row => row.page === key);
  const visible = {...(home && entry), ...(inside && actions)};
  const traffic = !inside ? (Object.keys(entry).length>3?'仅显示首页蓝帖操作。':'仅显示'+Object.values(entry).join('和')+'。') : !Array.isArray(d.pages)
    ? title+'浏览量和访客数暂不可用。'
    : `${summary} <strong>${count(views ? views.pv : 0)} PV</strong> · <strong>${count(views ? views.uv : 0)} UV</strong>`;
  return `<section class="card anx-panel" aria-label="${title}统计" tabindex="0">
    <h3 class="anx-panel-title">${title}统计</h3>
    <p class="anx-invite-line">${context || traffic}</p>
    ${Array.isArray(d.events) ? '<dl class="anx-shop-counts' + (Object.keys(visible).length > 12 ? ' anx-loot-counts' : '') + '" aria-label="操作次数">'+Object.entries(visible).map(([event,label]) =>
      `<div><dt title="${ANX_EVENT_LABEL[event]}">${label}</dt><dd>${count(counts.has(event) ? counts.get(event) : 0)}</dd></div>`).join('')+'</dl>'
      : '<p class="anx-count-note">'+title+'操作次数暂不可用。</p>'}
    <p class="anx-count-note">${inside ? note(home) : '选择“全部”或“主站”可同时查看'+title+'内的访问和操作。'}</p>
  </section>`;
}

function anxTermActions(catalog=false) {
  const keys=['terms_search','terms_resolve','terms_card','terms_detail','terms_change','terms_source','terms_error'];
  const common=Object.fromEntries(keys.map(k=>[k,ANX_EVENT_LABEL[k]]));
  return catalog ? {...common,terms_class:'职业筛选',terms_spec:'专精筛选',terms_kind:'来源或施放方式筛选',
    terms_hero:'英雄天赋筛选',terms_page:'翻页',terms_spell_peek:'展示关联技能卡',
    terms_spell_link:'正文技能跳转',terms_talent_link:'关联天赋跳转'} : common;
}

function anxHomeAndTermsHtml(d, page) {
  const labels = prefix => Object.fromEntries(Object.entries(ANX_EVENT_LABEL).filter(([k]) => k.startsWith(prefix)));
  const terms = anxTermActions();
  const player = Object.fromEntries(Object.entries(labels('update_')).filter(([k])=>!/^update_(admin|home)_/.test(k)));
  return anxActivityPanelHtml(d, page, {
    key:'index:changelog', title:'管家更新', summary:'本期亮点和完整日志',
    actions:player, entry:labels('update_home_'),
    context:page==='index:home'?'展示按同一页面内的同一期提醒计一次。':'本期亮点和完整日志共用原更新日志的访问口径。首次查看按浏览器记录。',
    note:()=> '关闭只影响本浏览器。持续提醒在阅读后仍显示至截止时间。跳转只统计点击。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:shop-admin',title:'商栈监测',actions:labels('shop_admin_'),
    context:'仅统计管理页操作。排除超管访问后，这些操作也会被排除。',
    note:()=> '异常按每次进入监测页看到提醒计一次，连续刷新相同异常不会重复计数。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:update-admin',title:'公告管理',actions:labels('update_admin_'),
    context:'仅统计后台操作，不计入玩家浏览量。勾选排除超管访问时，相应操作也会被排除。',
    note:()=> '保存与发布在回读核对成功后计数。带时间范围的保存包含草稿、发布与预约，与这三项有重合。预约统计提交次数，不代表已到发布时间。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:home', title:'首页常用工具', summary:'首页',
    actions:{home_keystone_view:'规划器卡曝光',home_keystone_click:'规划器卡点击',...labels('home_tools_'),
      home_tools_keystone_click:'从全部工具进规划器',home_news_expand:'展开蓝帖',home_news_collapse:'收起蓝帖'},
    note:()=> '规划器卡在前台可见一半满 1 秒计曝光，新工具提示可见一半即计。保存新增工具也计入保存首页工具。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:home', title:'活动日历', actions:labels('calendar_'),
    context:'按操作次数统计。赛季与版本按打开入口分别计数。',
    note:()=> '返回日历也计入打开次数。公告和冲分规划只统计点击。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:blue-news', title:'官方蓝帖筛选', summary:'蓝帖列表和正文',
    entry:labels('news_home_'), actions:{...labels('news_archive_'),...(page==='index:blue-news'?terms:{})},
    note:()=> '手动筛选按操作次数统计，自动刷新不计。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:terms',title:'技能与套装词条',summary:'词条页',actions:anxTermActions(true),
    note:()=> page==='index:terms'?'只显示词条页内操作。':'筛选、翻页和技能关联只计词条页。通用引用含蓝帖和攻略。'
  });
}

function anxArticleSharePanelHtml(d, page) {
  const news = page === 'index:blue-news', guides = page === 'index:guides';
  const scope = news ? '官方蓝帖' : guides ? '职业攻略' : '官方蓝帖和职业攻略合计';
  return anxActivityPanelHtml(d, page, {
    key:guides ? 'index:guides' : 'index:blue-news', title:'文章分享',
    context:scope + '，按操作次数统计。',
    actions:{
      article_share_open:'打开分享面板', article_share_receive:'通过分享链接打开正文',
      article_share_link:'复制链接成功', article_share_copy:'复制标题和链接成功',
      article_share_poster:'预览海报', article_share_download:'发起海报下载',
      article_share_fallback:'显示手动复制框', article_share_error:'分享操作失败'
    },
    note:()=> '复制和下载无法确认是否已发送。手动复制只统计复制框的展示次数。'
  });
}

function anxGuidePanelHtml(d, page) {
  const key = 'index:guides';
  const entry = anxActivityPanelHtml(d, page, {
    key:'index:terms', title:'职业攻略入口',
    context:page==='index:home' ? '首页的攻略入口点击。'
      : page==='index:terms' ? '从词条查看关联攻略。' : '首页攻略入口及词条内的关联攻略点击。',
    entry:{home_guides_entry:'全部攻略',
      home_guides_post:'打开攻略正文',home_guides_write:'写攻略'},
    actions:{terms_guide:'查看关联攻略'},
    note:()=> '仅统计主动点击。打开攻略后的阅读情况见职业攻略统计。'
  });
  const section = (title, keys, context, note) => anxActivityPanelHtml(d, page, {
    key, title, summary:'攻略页', context, note:()=>note,
    actions:Object.fromEntries(keys.split(' ').map(k=>'guide_'+k).map(k=>[k,ANX_EVENT_LABEL[k].slice(2)]))
  });
  return entry + section('职业攻略',
    'job spec filter search empty suggest post read video outlink',
    null, '浏览量包括攻略列表、正文和工作区。视频仅计加载请求。')
    + section('攻略互动',
      'reading like unlike save remove folder comment uncomment history',
      '读者的阅读记录和文章互动。', '收藏和移入其他收藏夹合并计次，取消操作单独统计。')
    + section('攻略创作',
      'composer format frame card parse parse_fail declare invalid image cover insert preview reference',
      '从打开编辑器到准备投稿。', '只统计操作次数，不记录作者输入的内容、图片或链接。')
    + section('投稿与审核',
      'drafts create draft auto restore discard discard_local submit review approve reject publish revise withdraw conflict failure',
      '草稿保存、投稿和审核操作。', '自动同步与手动保存分别统计。')
    + (page===key ? anxActivityPanelHtml(d, page, {
      key, title:'攻略引用', context:'在职业攻略内查看技能与套装词条。', actions:anxTermActions(),
      note:()=> '只显示攻略页内的词条操作。'
    }) : '');
}

function anxRecentAndPlanHtml(d, page) {
  const recent = (key, title) => anxActivityPanelHtml(d,page,{
    key:'index:'+key,title:title+'新收录',context:'只统计新收录批次中的操作。',
    actions:{[key+'_recent_view']:'提示曝光',[key+'_recent_open']:'查看本批',
      [key+'_recent_item']:'进入详情',[key+'_recent_back']:'返回原列表'},
    note:()=> '按动作次数统计，同一次浏览的重复渲染不计曝光。'
  });
  return recent('decor','家宅图鉴') + recent('collection','幻化图鉴') + anxActivityPanelHtml(d, page, {
    key:'index:rankings',title:'大秘境目标分数规划器',
    context:'按次统计。分位点击已计入采用分数线。',
    entry:page==='all'||page==='index'?{home_keystone_view:'首页卡曝光',home_keystone_click:'首页卡点击',home_tools_keystone_click:'全部工具点击'}:null,
    actions:{keystone_tab:'排行榜页签点击',keystone_open:'进入规划器',
      keystone_cutoffs:'载入地区线',keystone_target:'采用分数线',keystone_one:'采用前 1%',keystone_tenth:'采用前 0.1%',
      keystone_season:'切换赛季',keystone_unavailable:'赛季读取失败',
      keystone_steady:'稳妥方案',keystone_fast:'效率方案',keystone_met:'已达目标',keystone_limit:'超过层数上限',
      keystone_manual:'手动试算'},
    note:home=>(home?'首页入口与常用工具同源。':'选“全部”可看首页入口。')+'首次自动展示不计试算。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:rankings',title:'规划器角色查询',
    context:'读取成功含选服查名。取消和过期不计失败。',
    actions:{
      keystone_submit:'发起查询',keystone_profile:'读取成功',keystone_name_success:'选服查名成功',
      keystone_request_error:'请求失败',keystone_error:'报错（含输入错误）',
      keystone_recent:'从历史重查',keystone_forget:'删除一条历史',keystone_forget_all:'清空历史',
      keystone_by_name:'切到查名',keystone_by_url:'切回链接',keystone_armory:'打开国服英雄榜',
      keystone_realm_open:'展开选服列表',keystone_realm_letter:'首字母定位',keystone_realm_pick:'选中服务器',
      keystone_realms_error:'区服读取失败',keystone_realms_retry:'重试区服'},
    note:()=> '统计不含角色、区服、首字母、链接或分数。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:rankings',title:'规划器跨服搜角色',
    context:'搜索完成含无匹配。筛选和翻页另计，三类请求的失败次数合并显示。',
    actions:{
      keystone_search:'搜索完成',keystone_search_empty:'其中无匹配',keystone_search_error:'请求失败',
      keystone_search_filter:'职业筛选',keystone_search_page:'候选翻页',
      keystone_pick:'选中候选角色',keystone_armory_search:'去英雄榜查同名',keystone_search_source:'查看榜单来源'},
    note:()=> '选中后读取失败也计一次选中。外链只统计点击。不记录搜索词、职业、角色、区服或页码。'
  });
}

function anxDecorEffectsHtml(d, page) {
  return anxActivityPanelHtml(d, page, {
    key:'index:decor', title:'家具制作材料', context:'查看配方按详情显示计，展开原料只计主动操作。',
    actions:{
      decor_profession_filter:'专业筛选', decor_recipe_view:'查看配方',
      decor_recipe_expand:'展开基础原料', decor_recipe_failed:'配方加载失败'
    },
    note:()=> '不记录家具、专业、用料或搜索内容。重复打开会增加次数。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:decor', title:'家宅图鉴特效', summary:'家宅图鉴',
    actions:{
      decor_fx_ready:'特效就绪', decor_fx_play:'主动播放', decor_fx_pause:'主动暂停',
      decor_fx_trigger:'触发演示', decor_fx_failed:'特效加载失败'
    },
    note:()=> '浏览量覆盖整个图鉴。特效仅统计支持动态预览的家具，自动播放和切换标签页不计入主动操作。'
  });
}

function anxLootdropPanelHtml(d, page) {
  return anxActivityPanelHtml(d, page, {
    key:'index:lootdrop', title:'副本掉落', summary:'打开副本掉落',
    actions:{
      lootdrop_search:'搜索有结果', lootdrop_empty:'搜索无结果',
      lootdrop_detail:'查看装备详情', lootdrop_copy:'复制物品编号',
      lootdrop_difficulty:'切换团本难度', lootdrop_level:'切换地下城档位',
      lootdrop_reward:'切换奖励档位', lootdrop_sets:'查看套装一览',
      lootdrop_season:'切换赛季', lootdrop_source:'切换来源',
      lootdrop_instance:'选择副本', lootdrop_filter:'筛选装备',
      lootdrop_appearance:'前往图鉴', lootdrop_upgrade_open:'展开升级明细',
      lootdrop_upgrade_rank:'调整当前等级', lootdrop_upgrade_target:'调整目标等级'
    },
    note:()=>'操作仅统计新版。「前往图鉴」按点击计，不增加本页浏览量。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:lootdrop', title:'赛季与套装', context:'统计赛季对照和套装查阅，跨页按实际访问统计。',
    actions:{
      lootdrop_df:'巨龙时代', lootdrop_tww:'地心之战', lootdrop_mid:'至暗之夜',
      lootdrop_track:'切换升级轨道', lootdrop_stage:'切换赛季阶段', lootdrop_stat_level:'切换属性装等',
      lootdrop_history_level:'历史钥石层数', lootdrop_history_reward:'历史奖励来源', lootdrop_history_difficulty:'历史团本难度',
      lootdrop_set_class:'切换套装职业', lootdrop_set_spec:'切换套装专精', lootdrop_set_piece:'展开套装部件',
      lootdrop_set_origin:'查看兑换物来源', lootdrop_set_return:'返回对应套装', lootdrop_stat_retry:'重试属性读取'
    },
    note:()=>'各资料片记录主动切换赛季的次数。重试仅记录点击。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:lootdrop', title:'掉落试穿', context:'仅统计副本掉落详情内的 3D 预览和试衣间操作。',
    actions:{
      lootdrop_model:'加载 3D', lootdrop_model_color:'切换配色',
      lootdrop_try_on:'角色试穿', lootdrop_body:'切换种族或体型',
      lootdrop_slot_search:'按部位搜索', lootdrop_slot_empty:'搜索无结果',
      lootdrop_slot_pick:'更换装备', lootdrop_look_save:'保存搭配',
      lootdrop_look_share:'复制分享', lootdrop_look_receive:'应用分享',
      lootdrop_look_import:'手动导入', lootdrop_model_fail:'模型加载失败',
      lootdrop_try_fail:'试穿失败'
    },
    note:()=>'操作按次，失败单列。复制成功不代表已发送。'
  });
}

function anxShopPanelHtml(d, page) {
  return anxActivityPanelHtml(d, page, {
    key:'index:trading-post', title:'商栈', summary:'月单和详情合计',
    entry:{shop_visible:'首页曝光',shop_entry:'入口点击'},
    actions:{shop_month:'查看月单',shop_preview:'奖励预告',shop_provisional:'商品初录',shop_official:'公告核对',shop_previous:'直达上期',shop_detail:'查看详情',shop_model:'查看 3D',shop_demo:'播放展示视频',shop_try:'试衣间试穿',
      shop_body:'切换种族或体型',shop_save:'保存搭配',shop_import:'手动导入',shop_share:'复制链接或代码',shop_receive:'从分享应用搭配'},
    note:home=>(home?'首页过半可见满 1 秒，每次进入计 1 次。':'不含首页曝光和点击。')+'操作按次，访客去重。复制仅计成功。'
  });
}

function anxCollectionPanelHtml(d, page) {
  return anxActivityPanelHtml(d, page, {
    key:'index:collection', title:'幻化图鉴', summary:'打开图鉴',
    entry:{collection_entry:'首页入口点击'},
    actions:{
      collection_scope:'切换栏目', collection_season:'切换赛季', collection_instance:'筛选副本',
      collection_filter:'筛选部位', collection_page:'装备翻页', collection_search:'搜索有结果',
      collection_empty:'搜索无结果', collection_item:'选择装备', collection_dye:'切换难度',
      collection_source:'查看来源', collection_model:'加载 3D', collection_light:'切换光效',
      collection_error:'预览失败', collection_retry:'重试成功',
      collection_page_size:'调整每页数量', collection_home:'返回首页'
    },
    note:home=>(home?'':'不含首页点击。')+'筛选与翻页不增加浏览量，预览失败单列。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:collection', title:'图鉴试穿与分享', context:'仅统计幻化图鉴内的试衣间操作。',
    actions:{
      collection_try:'试衣间试穿', collection_body:'切换种族或体型', collection_slot_search:'按部位搜索',
      collection_slot_empty:'搜索无结果', collection_slot_pick:'选装试穿', collection_outfit:'查看搭配来源',
      collection_save:'保存搭配', collection_share:'复制分享', collection_receive:'应用分享', collection_import:'手动导入'
    },
    note:()=>'保存、复制和应用仅计成功次数。复制成功不代表已发送。'
  }) + anxActivityPanelHtml(d, page, {
    key:'index:collection', title:'图鉴武器幻象', context:'幻象实装预览和图鉴浏览操作按次统计。',
    actions:{
      collection_illusion_ready:'实装幻象', collection_illusion_switch:'切换幻象',
      collection_illusion_compare:'对照原貌', collection_illusion_pause:'暂停或播放',
      collection_illusion:'查看幻象来源', collection_illusion_filter:'筛选来源', collection_illusion_page:'幻象翻页'
    },
    note:()=>'实装和切换只计成功操作。自动播放与拖动视角不计。'
  });
}

function anxBannerPanelHtml(banners) {
  if (banners === null) return ''; // 只在首页或包含首页的查询中展示。
  let body = '<p class="anx-count-note">统计服务暂未提供活动明细。</p>';
  if (Array.isArray(banners)) {
    body = banners.length ? anxTableHtml(['活动与版本','展示顺序','曝光','点击'], banners.map(row => [
      `<strong>${anxEsc(row.name)}</strong><small>第 ${anxEsc(row.revision)} 版 · ${row.destination === 'external' ? '站外' : '站内'}</small>`,
      row.position ? '第 ' + anxEsc(row.position) + ' 项' : '未记录',
      anxEsc(row.impressions), anxEsc(row.clicks)
    ])) : '<div class="anx-panel-empty">所选时段没有首页活动曝光或点击。</div>';
  }
  return `<section class="card anx-panel anx-banner-report"><h3 class="anx-panel-title">首页活动效果</h3>
    ${body}<p class="anx-count-note">同次打开，同版横幅连续可见一半满 1 秒计一次曝光。每次打开活动链接均计一次点击。</p></section>`;
}

function anxBindShareLinks(panel) {
  const channel = panel.querySelector('[data-share-channel]');
  if (!channel) return;
  const path = panel.querySelector('[data-share-path]');
  const output = panel.querySelector('[data-share-url]');
  const status = panel.querySelector('[data-share-status]');
  function update() {
    const url = new URL(path.value, 'https://wow.ddctl.com');
    url.searchParams.set('utm_source',channel.value);
    output.value = url.href;
    status.textContent = '';
  }
  channel.onchange = path.onchange = update;
  output.onclick = () => output.select();
  panel.querySelector('[data-copy-share]').onclick = async () => {
    try { await navigator.clipboard.writeText(output.value); status.textContent = '已复制'; }
    catch { output.focus(); output.select(); status.textContent = '已选中链接，可手动复制'; }
  };
}
