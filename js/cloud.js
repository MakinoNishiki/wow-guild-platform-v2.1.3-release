// ==================== 云端数据层 ====================
// Supabase 集成 - 用户认证 + 云端数据同步
// 写入操作通过 server.js 代理（使用 service_role key 绕过 RLS INSERT 问题）
// 读取操作直接使用 Supabase REST API（RLS SELECT 正常）

(function () {
  'use strict';

  // ---- WoW 国服正式服服务器列表 ----
  const WOW_SERVERS = {
    '一区': ['万色星辰', '世界之树', '伊利丹', '伊瑟拉', '冬寒', '冬泉谷', '冰川之拳', '凯尔萨斯', '刀塔', '利刃之拳', '加里索斯', '卡扎克', '双子峰', '古尔丹', '图拉扬', '地狱之石', '埃苏雷格', '埃雷达尔', '基尔加丹', '塔伦米尔', '塞纳留斯', '奥拉基尔', '奥特兰克', '奥蕾莉亚', '奥达曼', '安东尼达斯', '寒冰皇冠', '尘风峡谷', '山丘之王', '巴尔古恩', '巴纳扎尔', '布莱恩', '库德兰', '影牙要塞', '恶魔之翼', '戈古纳斯', '托尔巴拉德', '拉文霍德', '拉格纳罗斯', '提瑞斯法', '摩摩尔', '斯坦索姆', '无底海渊', '时光之穴', '普罗德摩', '暗影裂口', '暗影议会', '暴风祭坛', '月光林地', '月神殿', '格鲁尔', '永恒之井', '泰拉尔', '洛萨', '海达希亚', '激流之傲', '火烟之谷', '火焰之树', '烈焰峰', '熵魔', '燃烧平原', '爱斯特纳', '玛多兰', '玛洛加尔', '玛诺洛斯', '玛里苟斯', '瓦拉斯塔兹', '瓦里玛萨斯', '甜水绿洲', '袒达克', '穆戈尔', '索瑞森', '红云台地', '红龙军团', '羽月', '耐奥祖', '耳语海岸', '自由之风', '艾森娜', '艾欧娜尔', '艾苏恩', '艾萨拉', '萨格拉斯', '藏宝海湾', '血顶', '试炼之环', '诺莫瑞根', '轻风之语', '辛达苟萨', '达纳斯', '达隆米尔', '迦玛兰', '通灵学院', '铜龙军团', '银月', '阿努巴拉克', '阿卡玛', '阿尔萨斯', '阿拉希', '阿拉索', '阿迦玛甘', '霜狼', '风行者', '麦迪文', '黑翼之巢', '龙骨平原', '冰风岗', '回音山', '国王之谷', '死亡之翼', '白银之手', '神圣之歌', '罗宁', '血色十字军', '遗忘海岸', '霜之哀伤'],
    '三区': ['丹莫德', '伊兰尼库斯', '伊莫塔尔', '克苏恩', '凯恩血蹄', '加兹鲁维', '加基森', '勇士岛', '卡德加', '卡德罗斯', '厄祖玛特', '古加尔', '古拉巴什', '哈兰', '哈卡', '圣火神殿', '埃克索图斯', '埃基尔松', '埃德萨拉', '塞拉赞恩', '塞泰克', '外域', '大地之怒', '太阳之井', '夺灵者', '奈萨里奥', '奎尔丹纳斯', '奎尔萨拉斯', '奥妮克希亚', '奥斯里安', '奥金顿', '安戈洛', '安纳塞隆', '屠魔山谷', '巨龙之吼', '布鲁塔卢斯', '希尔瓦娜斯', '德拉诺', '恐怖图腾', '恶魔之魂', '战歌', '拉文凯斯', '拉贾克斯', '日落沼泽', '暮色森林', '末日祷告祭坛', '杜隆坦', '格雷迈恩', '桑德兰', '梦境之树', '死亡熔炉', '泰兰德', '洛丹伦', '海加尔', '深渊之喉', '深渊之巢', '激流堡', '火喉', '火羽山', '燃烧军团', '狂风峭壁', '玛瑟里顿', '瑟菜德丝', '瓦丝琪', '石爪峰', '破碎岭', '祖尔金', '符文图腾', '索拉丁', '红龙女王', '纳克萨玛斯', '纳沙塔尔', '织亡者', '罗曼斯', '耐普图隆', '艾维娜', '艾莫莉丝', '艾露恩', '范克里夫', '荆棘谷', '菲拉斯', '萨尔', '蜘蛛王国', '血牙魔王', '血环', '诺兹多姆', '诺森德', '达文格尔', '迦罗娜', '迪瑟洛克', '阿克蒙德', '阿古斯', '阿扎达斯', '阿斯塔洛', '阿格拉玛', '雷克萨', '雷斧堡垒', '雷霆之王', '风暴之鳞', '鬼雾峰', '黑手军团', '黑暗之矛', '黑暗虚空', '黑暗魅影', '黑石尖塔', '黑铁', '凤凰之神', '埃霍恩', '托塞德林', '格瑞姆巴托', '熊猫酒仙', '燃烧之刃'],
    '五区': ['亚雷戈斯', '伊森德雷', '伊萨里奥斯', '克洛玛古斯', '卡拉赞', '卡珊德拉', '埃加洛尔', '基尔罗格', '塔纳利斯', '塞拉摩', '大漩涡', '天谴之门', '守护之剑', '安威玛尔', '密林游侠', '巫妖之王', '巴瑟拉斯', '布兰卡德', '布菜克摩', '希雷诺斯', '幽暗沼泽', '库尔提拉斯', '扎拉赞恩', '提尔之手', '斩魔者', '暗影之月', '暗影迷宫', '朵丹尼尔', '永夜港', '沃金', '灰谷', '烈焰荆棘', '狂热之刃', '瑞文戴尔', '祖阿曼', '翡翠梦境', '芬里斯', '苏塔恩', '萨洛拉丝', '萨菲隆', '蓝龙军团', '达斯雷玛', '迅捷微风', '迦顿', '金度', '金色平原', '银松森林', '雷霆之怒', '雷霆号角', '风暴之怒', '风暴之眼', '鲜血熔炉', '麦毋', '黄金之路', '伊森利恩', '无尽之海', '米奈希尔'],
    '十区': ['迦拉克隆', '元素之力', '兰娜瑟尔', '军团要塞', '冬拥湖', '冰霜之刃', '刺骨利刃', '加尔', '千针石林', '古达克', '嚎风峡湾', '地狱咆哮', '壁炉谷', '夏维安', '天空之墙', '奈法利安', '奥杜尔', '安其拉', '安加萨', '安格博达', '弗塞雷迦', '戈提克', '斯克提斯', '普瑞斯托', '梅尔加尼', '森金', '毁灭之锤', '沙怒', '法拉希姆', '洛肯', '海克泰尔', '熔火之心', '玛法里奥', '玛维·影歌', '瓦拉纳', '生态船', '白骨荒野', '盖斯', '石锤', '能源舰', '范达尔鹿盔', '莱索恩', '菲米丝', '血吼', '血羽', '踏梦者', '达克萨隆', '达基萨斯', '达尔坎', '远古海滩', '迪托马斯', '逐日者', '闪电之刃', '阿曼尼', '阿比迪斯', '阿纳克洛斯', '雏龙之翼', '凤暴峭壁', '鹰巢山', '黑暗之门', '黑锋哨站', '黑龙军团', '主宰之剑', '亡语者', '克尔苏加德', '奥尔加隆', '安苏', '影之哀伤', '末日行者', '贫瘠之地', '霍格'],
    '推荐服务器': ['丽丽', '晴日峰', '瓦里安', '苏拉玛']
  };

  // ---- 状态 ----
  let supabaseClient = null;
  let currentUser = null;       // Supabase auth user
  let currentGuild = null;      // 当前公会
  let currentMembership = null; // 当前用户在当前公会的成员信息 (role)
  let userGuilds = [];          // 用户所属的所有公会
  let isCloudMode = false;      // 是否启用云端模式
  let configLoaded = false;
  let authEmail = null;
  let authEmailEnabled = false;
  let authListenerReady = false;
  let signedInBusiness = null;
  let signedInBusinessUser = null;
  let authInitPromise = null;
  let authIntent = 0;
  let authTransition = Promise.resolve();
  let passwordLogin = null;
  let localSignOut = false;

  function transitionAuth(action) {
    const locked = () => window.navigator?.locks
      ? window.navigator.locks.request('wow-butler-auth-transition',action) : action();
    const next = authTransition.then(locked,locked);
    authTransition = next.catch(() => {});
    return next;
  }
  function cancelledAuth() { return Object.assign(new Error('cancelled'), { code:'cancelled' }); }
  async function signOutMain(options) {
    localSignOut = true;
    try { return await supabaseClient.auth.signOut(options); }
    finally { localSignOut = false; }
  }

  // ---- REQ-227：复用一个主客户端；临时客户端不写主存储、不消费 URL ----
  function initSupabase() {
    if (authInitPromise) return authInitPromise;
    if (supabaseClient) return Promise.resolve(supabaseClient);
    if (!authInitPromise) authInitPromise = initializeSupabase().finally(() => { authInitPromise = null; });
    return authInitPromise;
  }

  // ---- 初始化 Supabase 客户端 ----
  async function initializeSupabase() {
    if (supabaseClient) return supabaseClient;

    const t0 = performance.now(); // BUG-030（任务书 #12 补丁）：诊断埋点
    try {
      const resp = await (window.WBPublicConfig?.() || fetch('/api/supabase-config'));
      if (!resp.ok) throw new Error('无法获取 Supabase 配置');
      const config = await resp.json();

      if (!config.url || !config.anonKey) {
        console.warn('[diag] initSupabase FAIL: Supabase 未配置，云端不可用');
        return null;
      }

      if (typeof window.supabase === 'undefined') {
        console.warn('[diag] initSupabase FAIL: Supabase SDK 未加载，云端不可用');
        return null;
      }

      supabaseClient = window.supabase.createClient(config.url, config.anonKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          storage: localStorage,
          storageKey: 'wow_raid_supabase',
          detectSessionInUrl: false,
        },
      });

      try {
        const response = await fetch('/api/auth-email-config', { cache:'no-store' });
        const flags = response.ok ? await response.json() : {};
        authEmailEnabled = flags.enabled === true && !!window.AuthEmailService;
      } catch { authEmailEnabled = false; }
      if (authEmailEnabled) configureAuthEmail(config);

      configLoaded = true;
      console.debug(`[diag] initSupabase ok ${Math.round(performance.now() - t0)}ms`);
      return supabaseClient;
    } catch (e) {
      console.error('[diag] initSupabase FAIL:', e);
      return null;
    }
  }

  function configureAuthEmail(config) {
    let serial = 0;
    authEmail = window.AuthEmailService.createAuthEmail({
      main:supabaseClient, getUserId:() => currentUser?.id || null,
      canCoordinate:() => typeof window.navigator?.locks?.request === 'function',
      promote: (tokens, valid) => transitionAuth(async () => {
        if (!valid() || currentUser) throw cancelledAuth();
        const existing = await supabaseClient.auth.getSession();
        if (existing.error || existing.data?.session || !valid() || currentUser) throw cancelledAuth();
        const result = await supabaseClient.auth.setSession(tokens);
        if (!valid()) {
          await signOutMain({ scope:'local' });
          throw cancelledAuth();
        }
        return result;
      }),
      makeClient:() => window.supabase.createClient(config.url, config.anonKey, { auth:{
        persistSession:false, autoRefreshToken:false, detectSessionInUrl:false,
        storageKey:'wow_raid_auth_temporary_' + Date.now() + '_' + (++serial) + '_' + Math.random().toString(36).slice(2),
      } }),
      onGlobalSignOut:async id => {
        await clearAuthEmailUser(id);
        authChannel?.postMessage({ type:'password_changed', userId:id });
      },
    });
  }

  // 只广播账号标识；恢复 A 不清理主客户端中的 B，不广播任何凭据。
  const authChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('wow-butler-auth-events') : null;
  if (authChannel) authChannel.onmessage = event => {
    if (authEmailEnabled && event.data?.type === 'password_changed') {
      clearAuthEmailUser(event.data.userId).catch(() => {});
    }
  };
  function clearAuthEmailUser(userId) {
    return transitionAuth(async () => {
      const { data } = await supabaseClient.auth.getSession();
      if (data?.session?.user.id !== userId) return;
      const { error } = await signOutMain({ scope:'local' });
      if (error) throw Object.assign(new Error('local_cleanup_failed'), { code:'local_cleanup_failed' });
    });
  }

  // ---- 获取当前 access_token ----
  async function getAccessToken(expectedUserId) {
    if (!supabaseClient) return null;
    const { data } = await supabaseClient.auth.getSession();
    if (expectedUserId && data?.session?.user?.id !== expectedUserId) return null;
    return data?.session?.access_token || null;
  }

  // ---- 代理写入操作到 server.js ----
  // 通过 /api/db/rest/v1/{table} 代理，server.js 使用 service_role key 写入
  async function dbWrite(method, table, { query, body, joinProof } = {}) {
    const token = await getAccessToken();
    if (!token) throw new Error('未登录，请先登录');

    let url = `/api/db/rest/v1/${table}`;
    if (query) {
      const qs = Object.entries(query)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
      if (qs) url += `?${qs}`;
    }

    const headers = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation',
    };
    if (joinProof?.code) headers['X-Guild-Invite-Code'] = joinProof.code;
    if (joinProof?.invitationId) headers['X-Guild-Invitation-Id'] = joinProof.invitationId;

    const opts = { method, headers };
    if (body && (method === 'POST' || method === 'PATCH')) {
      opts.body = JSON.stringify(body);
    }

    const resp = await fetch(url, opts);
    const text = await resp.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }

    if (!resp.ok) {
      const errMsg = (data && data.message) || `数据库操作失败 (${resp.status})`;
      // BUG-037（任务书 #12 补丁4）：透传 PostgREST 错误码（如 23505 唯一约束冲突），
      // 供调用方分层提示，不再笼统报"云端同步出错"
      const err = new Error(errMsg);
      err.code = data && data.code;
      err.status = resp.status;
      throw err;
    }

    // POST/PATCH 返回数组或单个对象
    if (Array.isArray(data) && data.length === 1 && (method === 'POST' || method === 'PATCH')) {
      return data[0];
    }
    return data;
  }

  // ---- 代理查询操作到 server.js ----
  // 通过 /api/db/rest/v1/{table} 代理，server.js 使用 service_role key 查询
  // 用于需要绕过 RLS 的查询场景（如通过邀请码查找公会）
  async function dbQuery(table, filter, method = 'GET') {
    const token = await getAccessToken();
    if (!token) throw new Error('未登录，请先登录');

    let url = `/api/db/rest/v1/${table}`;
    if (filter) url += `?${filter}`;

    const headers = {
      'Authorization': `Bearer ${token}`,
    };

    const resp = await fetch(url, { method, headers });
    const text = await resp.text();
    let data = null;
    try { data = JSON.parse(text); } catch { data = text; }

    if (!resp.ok) {
      const errMsg = (data && data.message) || `查询失败 (${resp.status})`;
      throw new Error(errMsg);
    }

    return data;
  }

  // 便捷方法
  function dbInsert(table, row, joinProof) {
    return dbWrite('POST', table, { body: row, joinProof });
  }

  function dbUpdate(table, row, filters) {
    // filters: { id: 'eq.xxx', guild_id: 'eq.yyy' }
    const query = {};
    for (const [k, v] of Object.entries(filters)) {
      query[k] = `eq.${v}`;
    }
    return dbWrite('PATCH', table, { query, body: row });
  }

  function dbDelete(table, filters) {
    const query = {};
    for (const [k, v] of Object.entries(filters)) {
      query[k] = `eq.${v}`;
    }
    return dbWrite('DELETE', table, { query });
  }

  // ---- 认证监听 ----
  function setupAuthListener() {
    if (!supabaseClient || authListenerReady) return;
    authListenerReady = true;

    // BUG-029/030（任务书 #12 补丁）：onAuthStateChange 回调触发期间 supabase-js 持有
    // auth 锁，回调里直接 await 长链路（loadUserGuilds/selectGuild/loadCloudData）时，
    // 并发的 getSession()（dbWrite 取 token）会被锁阻塞甚至卡死，造成写链路假性挂起。
    // 官方建议：回调内不做 await，异步工作用 setTimeout 延后、先释放锁。
    supabaseClient.auth.onAuthStateChange((event, session) => {
      console.debug(`[diag] auth event: ${event}`);
      if (event === 'SIGNED_IN' && session) {
        if (passwordLogin && (passwordLogin.intent !== authIntent
          || passwordLogin.email !== session.user.email?.toLowerCase())) return;
        if (authEmailEnabled && !session.user.email_confirmed_at) return;
        if (currentUser?.id && currentUser.id !== session.user.id) {
          currentTagNum = null;
          currentGuild = currentMembership = null;
          userGuilds = [];
          window.Workspaces?.clearProfile();
          window.HousingBuilds?.reset();
          window.HousingCommunity?.reset();
          window.resetNotificationInbox?.();
        }
        currentUser = session.user;
        window.ResourceAdmin?.syncAccess();
        setTimeout(() => { onUserSignedIn().catch(() => {}); }, 0);
      } else if (event === 'SIGNED_OUT') {
        if (!localSignOut) authIntent++;
        currentUser = null;
        currentTagNum = null;
        window.ResourceAdmin?.syncAccess();
        currentGuild = null;
        currentMembership = null;
        userGuilds = [];
        signedInBusiness = signedInBusinessUser = null;
        onUserSignedOut();
      } else if (event === 'TOKEN_REFRESHED') {
        if (currentUser?.id !== session?.user?.id) window.resetNotificationInbox?.();
        currentUser = session ? session.user : null;
        window.ResourceAdmin?.syncAccess();
      }
    });
  }

  // ---- 登录 ----
  function cloudSignIn(email, password) {
    const intent = ++authIntent;
    return transitionAuth(() => signInOperation(email,password,intent));
  }
  async function signInOperation(email, password, intent) {
    if (intent !== authIntent) throw cancelledAuth();
    const client = await initSupabase();
    if (!client) throw new Error('云端服务不可可用');
    passwordLogin = { intent, email:email.toLowerCase() };
    let result;
    try { result = await client.auth.signInWithPassword({ email, password }); }
    finally { passwordLogin = null; }
    if (intent !== authIntent) {
      await signOutMain({ scope:'local' });
      throw cancelledAuth();
    }
    const { data, error } = result;
    if (error) throw error;

    if (authEmailEnabled && (!data.session || !data.user?.email_confirmed_at)) {
      await signOutMain({ scope:'local' });
      throw Object.assign(new Error('email_not_confirmed'), { code:'email_not_confirmed' });
    }

    currentUser = data.user;
    isCloudMode = true;
    await onUserSignedIn();
    return data;
  }

  // ---- 注册 ----
  async function cloudSignUp(email, password, displayName) {
    const client = await initSupabase();
    if (!client) throw new Error('云端服务不可可用');
    if (authEmailEnabled) return authEmail.register(email, password, displayName);

    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName || email.split('@')[0] },
      },
    });
    if (error) throw error;

    const user = data.session?.user;

    if (user) {
      currentUser = user;
      isCloudMode = true;
      await onUserSignedIn();
    }
    return data;
  }

  // ---- 登出 ----
  function cloudSignOut() {
    authIntent++;
    if (authEmail && !authEmail.state().passwordChanged) authEmail.cancel().catch(() => {});
    return transitionAuth(signOutOperation);
  }
  async function signOutOperation() {
    if (!supabaseClient) return;
    const { error } = await signOutMain({ scope:'global' });
    if (error) throw error;
    currentUser = null;
    currentGuild = null;
    currentMembership = null;
    userGuilds = [];
    currentTagNum = null; // REQ-094：玩家ID 数字段随会话清除
    signedInBusiness = signedInBusinessUser = null;
    isCloudMode = false;
    onUserSignedOut();
  }

  // ==================== REQ-094（任务书 #29 WP1）：修改密码 + 玩家ID ====================

  // 当前密码服务端校验：直连 gotrue token 端点，不触碰 supabaseClient 当前会话
  // （避免 signInWithPassword 换新 session 触发 onAuthStateChange 回调链，会话零抖动）
  async function verifyCurrentPassword(password) {
    const client = await initSupabase();
    if (!client || !currentUser || !currentUser.email) return false;
    try {
      const resp = await fetch(`${client.supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: client.supabaseKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: currentUser.email, password })
      });
      return resp.ok;
    } catch (e) {
      console.error('校验当前密码失败:', e);
      return false;
    }
  }

  // 修改密码：supabase-js updateUser 本身保持当前会话；
  // REQ-096（2026-08-11 口径变更，推翻任务书 #29 WP1「会话保持」）：改密后须强制重新登录——
  // 由调用方（app.js changePassword）在成功后走 handleSignOut 全站唯一 logout 路径，本层不登出
  async function updatePassword(newPassword) {
    const client = await initSupabase();
    if (!client) throw new Error('云端服务不可用');
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) throw error;
    return true;
  }

  // 玩家ID 数字段（tag_num，BattleTag 风格 {显示名}#{5位数字} 的数字部分）——
  // 注册/登录后确保分配，恒定不变；纯展示识别用途，不进入任何鉴权/查重逻辑。
  // 写路径与 user_characters 同先例：SDK 直连（user_profiles RLS 限本人），碰撞（23505）重试至多 5 次。
  let currentTagNum = null;
  function pickTagNum() { return 10000 + Math.floor(Math.random() * 90000); }
  async function ensureTagNum() {
    if (!isCloudMode || !currentUser || !supabaseClient) return null;
    const userId = currentUser.id;
    const stillCurrent = () => currentUser?.id === userId && isCloudMode;
    try {
      const { data: row } = await supabaseClient
        .from('user_profiles').select('tag_num').eq('user_id', userId).maybeSingle();
      if (!stillCurrent()) return null;
      if (row && row.tag_num) { currentTagNum = row.tag_num; return currentTagNum; }
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = pickTagNum();
        if (!row) {
          // 无资料行：插入建行（23505 = tag_num 撞车或并发建行）
          const { error } = await supabaseClient
            .from('user_profiles').insert({ user_id: userId, tag_num: candidate });
          if (!stillCurrent()) return null;
          if (!error) { currentTagNum = candidate; return currentTagNum; }
          if (error.code === '23505') {
            const { data: reread } = await supabaseClient
              .from('user_profiles').select('tag_num').eq('user_id', userId).maybeSingle();
            if (!stillCurrent()) return null;
            if (reread && reread.tag_num) { currentTagNum = reread.tag_num; return currentTagNum; }
            continue; // 撞号重试
          }
          console.warn('[tag_num] 分配失败:', error);
          return null;
        }
        // 有行缺号：仅当仍为空时写入（并发双标签页不互覆盖）
        const { data: upd, error } = await supabaseClient
          .from('user_profiles').update({ tag_num: candidate })
          .eq('user_id', userId).is('tag_num', null).select('tag_num');
        if (!stillCurrent()) return null;
        if (error) {
          if (error.code === '23505') continue; // 撞号重试
          console.warn('[tag_num] 分配失败:', error);
          return null;
        }
        if (upd && upd.length) { currentTagNum = upd[0].tag_num; return currentTagNum; }
        const { data: reread } = await supabaseClient
          .from('user_profiles').select('tag_num').eq('user_id', userId).maybeSingle();
        if (!stillCurrent()) return null;
        if (reread && reread.tag_num) { currentTagNum = reread.tag_num; return currentTagNum; }
      }
      console.warn('[tag_num] 5 次碰撞重试均未成功，登录后下次再试');
      return null;
    } catch (e) {
      console.warn('[tag_num] 确保分配失败:', e);
      return null;
    }
  }
  function getTagNum() { return currentTagNum; }
  // 完整玩家ID：名字部分实时跟随 user_metadata.display_name（唯一真源），数字段恒定
  function getPlayerId() {
    if (!currentUser) return '';
    const name = (currentUser.user_metadata && currentUser.user_metadata.display_name)
      || (currentUser.email ? currentUser.email.split('@')[0] : '用户');
    return currentTagNum ? `${name}#${currentTagNum}` : '';
  }

  // BUG-078（任务书 #44 WP1）：「上次公会」键加用户维度——旧全局键 wow_raid_last_guild 同浏览器
  // 跨账号共用，A 退出后 B 登录读到 A 的公会 id（前端换号残留之一）。旧全局键不迁移（跨账号
  // 迁移正是病灶），各读写点开键即删，自然废弃。
  function lastGuildStorageKey() {
    return `wow_raid_last_guild:${(currentUser && currentUser.id) || 'anonymous'}`;
  }
  function getLastGuildId() {
    return localStorage.getItem(lastGuildStorageKey());
  }

  // ---- 清除当前公会上下文（BUG-015：退出公会后调用，不登出） ----
  function clearCurrentGuild() {
    guildSelectionSequence++;
    currentGuild = null;
    currentMembership = null;
    window.Workspaces?.clearProfile();
    window.GuildBattleEditor?.syncContext();
    localStorage.removeItem(lastGuildStorageKey());
    localStorage.removeItem('wow_raid_last_guild'); // 旧全局键废弃清理（BUG-078）
  }

  // ---- 获取当前用户 ----
  async function getCurrentUser() {
    const client = await initSupabase();
    if (!client) return null;

    const { data: { user } } = await client.auth.getUser();
    if (authEmailEnabled && user && !user.email_confirmed_at) {
      await client.auth.signOut({ scope:'local' });
      return null;
    }
    currentUser = user;
    return user;
  }

  // ---- 用户登录后加载公会列表 ----
  function onUserSignedIn() {
    if (!currentUser) return Promise.resolve();
    if (signedInBusinessUser === currentUser.id && signedInBusiness) return signedInBusiness;
    signedInBusinessUser = currentUser.id;
    const pending = initializeSignedInBusiness().catch(error => {
      if (signedInBusiness === pending) signedInBusiness = signedInBusinessUser = null;
      throw error;
    });
    signedInBusiness = pending;
    return signedInBusiness;
  }
  async function initializeSignedInBusiness() {
    if (!currentUser) return;
    isCloudMode = true;
    const signInUserId = currentUser.id; // BUG-045：竞态守卫锚点

    try {
      await loadUserGuilds();
      if (currentUser?.id !== signInUserId) return;
      // REQ-094（任务书 #29 WP1）：登录/注册后确保玩家ID 数字段已分配——fire-and-forget 不阻塞进应用，
      // 分配完成后刷新右上角等展示（改名不受影响，数字段恒定）
      ensureTagNum().then((tn) => {
        if (tn && typeof updateCloudUI === 'function') updateCloudUI();
      }).catch(() => {});
      localStorage.removeItem('wow_raid_last_guild'); // 旧全局键不迁移，读前清除（BUG-078）
      const lastGuildId = getLastGuildId();
      const guild = userGuilds.find(g => g.id === lastGuildId) || userGuilds[0];
      if (guild) {
        await selectGuild(guild.id);
        // BUG-045（任务书 #13-补丁3）：登录链路异步期间用户可能已退出（如弹窗内退出登录），
        // 迟到的 showAppView 会把登录页盖回"已退出的公会页"（首次退出不跳转的根因）。
        // 落地前校验会话未被登出/换人。
        if (!currentUser || currentUser.id !== signInUserId) return;
        showAppView();
      }
    } catch (e) {
      console.warn('[auth] 业务初始化未完成，可重试');
      throw e;
    }
  }

  // ---- 用户登出后 ----
  function onUserSignedOut() {
    window.resetNotificationInbox?.();
    window.Workspaces?.clearProfile();
    window.HousingBuilds?.reset();
    window.HousingCommunity?.reset();
    isCloudMode = false;
    guildSelectionSequence++;
    clearPeopleContext();
    if (window.appData) { window.appData.decorPlans = []; window.appData.decorPlan = null; }
    // BUG-078（任务书 #44 WP1）：登出清偏好内存态与本地数据缓存——否则同浏览器换号后，
    // 新账号在自身偏好加载完成前沿用上一账号的 nav_order/calendar_density（导航串号病灶）。
    userPreferences = {};
    try { localStorage.removeItem('wow_raid_attendance_data'); } catch { /* 忽略 */ }
    // 侧栏导航回默认序（无偏好 → applyNavOrder 落 DOM 原序快照，见 app.js BUG-078 段）
    if (typeof window.applyNavOrder === 'function') window.applyNavOrder();
    // BUG-012：登出时清除 viewer 权限门状态
    if (typeof document !== 'undefined') document.body.dataset.guildGrants = '';
    window.GuildRoles?.scopeChanged();
    // 任务书 #59 WP1：登出落地汇聚 app.js iaOnSignedOut（游客壳 #/home，不盖登录遮罩）；
    // 钩子缺席时回退旧行为（盖登录遮罩）
    if (typeof window.iaOnSignedOut === 'function') {
      window.iaOnSignedOut();
    } else {
      showAuthView();
    }
  }

  // ---- 加载用户所属公会 (SELECT - 直接走 Supabase) ----
  async function loadUserGuilds() {
    if (!supabaseClient || !currentUser) return [];
    const userId = currentUser.id;

    const { data, error } = await supabaseClient
      .from('guild_members')
      .select('*, guilds(*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (currentUser?.id !== userId) return [];
    if (error) throw error;

    userGuilds = (data || []).map(m => ({
      ...m.guilds,
      my_role: m.role,
      membership_id: m.id,
    }));

    return userGuilds;
  }

  // ---- 选择公会 ----
  async function selectGuild(guildId) {
    if (!supabaseClient || !currentUser) return;
    const selectionUserId = currentUser.id;
    const selection = ++guildSelectionSequence;

    const { data: guildData, error: guildError } = await supabaseClient
      .from('guilds')
      .select('*')
      .eq('id', guildId)
      .maybeSingle();

    if (guildError) throw guildError;
    if (!guildData) throw new Error('公会不存在');
    if (currentUser?.id !== selectionUserId || selection !== guildSelectionSequence) return;

    const { data: memberData, error: memberError } = await supabaseClient
      .from('guild_members')
      .select('id, role, guild_id, user_id')
      .eq('guild_id', guildId)
      .eq('user_id', currentUser.id)
      .maybeSingle();

    if (memberError) throw memberError;
    if (currentUser?.id !== selectionUserId || selection !== guildSelectionSequence) return;
    if (!memberData) throw new Error('需要先加入这个公会');
    if (currentGuild?.id !== guildId || currentMembership?.role !== memberData.role) window.Workspaces?.clearProfile();
    clearPeopleContext();
    currentGuild = guildData;
    currentMembership = memberData;
    window.GuildBattleEditor?.syncContext();

    localStorage.setItem(lastGuildStorageKey(), guildId); // BUG-078：用户维度键，跨账号不串

    await loadCloudData();
    updateGuildUI();
  }

  async function refreshGuildProfile(isCurrent) {
    const guild = currentGuild;
    const fields = 'id,name,server_name,server_region,invite_code,description,loot_rule_type,loot_rule_text,show_claimer_label,claim_mode,wcl_guild_id,wcl_guild_name,wcl_server_name,wcl_bind_method,wcl_bound_at';
    const { data, error } = await supabaseClient.from('guilds').select(fields).eq('id', guild.id).single();
    if (error) throw error;
    if (guild === currentGuild && isCurrent()) Object.assign(guild, data);
  }

  // ---- REQ-025：更新公会资料（简介/分配制度/规则说明），服务端代理仅放行 owner ----
  async function updateGuildProfile(fields) {
    if (!currentGuild) throw new Error('未选择公会');
    const guildId = currentGuild.id;
    await dbUpdate('guilds', fields, { id: guildId });
    if (currentGuild?.id !== guildId) return;
    Object.assign(currentGuild, fields);
    updateGuildUI();
  }

  async function guildRecruitmentRequest(guildId, update) {
    const userId = currentUser?.id;
    const isCurrent = () => userId && currentUser?.id === userId && currentGuild?.id === guildId &&
      currentMembership?.guild_id === guildId && currentMembership.user_id === userId;
    if (!isCurrent()) throw new Error('请先加入并选择这个公会');
    const token = await getAccessToken();
    if (!token || !isCurrent()) throw new Error('登录或公会已切换，请重新打开档案');
    const headers = { Authorization: 'Bearer ' + token };
    const options = { headers, cache: 'no-store' };
    let url = '/api/guild-recruitment';
    if (update) {
      options.method = 'POST';
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify({guildId, expectedRevision:update.expectedRevision, card:update.card});
    } else {
      url += '?' + new URLSearchParams({guildId});
    }
    const response = await fetch(url, options);
    const result = await response.json();
    if (!isCurrent()) throw new Error('登录或公会已切换，请重新打开档案');
    if (!response.ok) {
      const error = new Error(result.message || '公会招募卡暂时无法读取');
      error.status = response.status;
      throw error;
    }
    if (!Number.isInteger(result.revision) || result.revision < 0 ||
        (result.revision === 0 ? result.card !== null : !result.card || typeof result.card !== 'object')) {
      throw new Error('未能确认招募卡数据，请重新读取');
    }
    return result;
  }

  // ---- 获取服务器列表 ----
  function getWowServers() {
    return WOW_SERVERS;
  }

  // 获取所有服务器（扁平列表，用于搜索）
  function getAllWowServers() {
    const all = [];
    Object.entries(WOW_SERVERS).forEach(([region, servers]) => {
      servers.forEach(server => {
        all.push({ region, server });
      });
    });
    return all;
  }

  // ---- 创建公会 (INSERT - 走代理) ----
  async function createGuild(name, serverName, serverRegion) {
    const client = await initSupabase();
    if (!client || !currentUser) throw new Error('请先登录');

    const inviteCode = generateInviteCode();

    // 创建公会
    const guild = await dbInsert('guilds', {
      name,
      owner_id: currentUser.id,
      invite_code: inviteCode,
      server_name: serverName || null,
      server_region: serverRegion || null,
    });

    if (!guild || !guild.id) throw new Error('创建公会失败');

    // 创建者自动成为 owner
    const displayName = currentUser.user_metadata?.display_name || currentUser.email.split('@')[0];
    await dbInsert('guild_members', {
      guild_id: guild.id,
      user_id: currentUser.id,
      role: 'owner',
      display_name: displayName,
    });

    await loadUserGuilds();
    await selectGuild(guild.id);
    return guild;
  }

  // ---- 通过邀请码加入公会 ----
  async function joinGuild(inviteCode) {
    const client = await initSupabase();
    if (!client || !currentUser) throw new Error('请先登录');

    // 查找公会 (通过代理查询，绕过 RLS 限制)
    const guild = await dbQuery('guilds', `invite_code=eq.${encodeURIComponent(inviteCode)}`, 'GET');
    if (!guild || guild.length === 0) throw new Error('邀请码无效');
    return joinVerifiedGuild(guild[0].id, {code:inviteCode});
  }

  // ---- 通过公会 ID 加入公会（用户中心接受邀请，BUG-010） ----
  async function joinGuildById(guildId, invitationId) {
    const client = await initSupabase();
    if (!client || !currentUser) throw new Error('请先登录');
    if (!guildId || !invitationId) throw new Error('公会不存在或邀请已失效');
    return joinVerifiedGuild(guildId, {invitationId});
  }

  async function joinVerifiedGuild(guildId, proof) {
    // 检查是否已是成员
    const { data: existing } = await supabaseClient
      .from('guild_members')
      .select('id')
      .eq('guild_id', guildId)
      .eq('user_id', currentUser.id)
      .maybeSingle();

    if (existing) throw new Error('你已经是该公会成员');

    // 加入公会 (INSERT - 走代理)
    const displayName = currentUser.user_metadata?.display_name || currentUser.email.split('@')[0];
    await dbInsert('guild_members', {
      guild_id: guildId,
      user_id: currentUser.id,
      role: 'viewer',
      display_name: displayName,
    }, proof);

    await createJoinNotification(guildId, currentUser.id, displayName);

    await loadUserGuilds();
    await selectGuild(guildId);
    return currentGuild;
  }

  // ---- 加载云端数据到 appData (SELECT - 直接走 Supabase) ----
  async function loadCloudData() {
    if (!supabaseClient || !currentGuild) return;

    const guildId = currentGuild.id;

    // BUG-030（任务书 #12 补丁）：旧实现是自写的一套映射（成员 status 恒为"正式"、
    // 活动缺 status/team_tag/boss/wcl_snapshot 列），与 reloadData 的各表加载函数口径
    // 不一致，每次登录/刷新后新列全部丢失。统一改走各表加载函数，单一映射口径。
    // 逐表 try/catch 隔离：单表失败不再中断后续表，失败模块给页面可见横幅（禁止静默空白）。
    const loaders = [
      ['members', reloadMembers],
      ['activities', reloadActivities],
      ['loots', reloadLootRecords],
      ['wishlists', reloadWishlists],
    ];
    const failed = [];
    for (const [name, fn] of loaders) {
      const t0 = performance.now();
      try {
        await fn(guildId);
        console.debug(`[diag] loadCloudData ${name} ok ${Math.round(performance.now() - t0)}ms`);
      } catch (e) {
        failed.push(name);
        console.error(`[diag] loadCloudData ${name} FAIL:`, e);
      }
    }
    saveLocalCache();
    if (failed.length && typeof window.showLoadFailureBanner === 'function') {
      window.showLoadFailureBanner(failed);
    }
  }

  // ---- 重新加载指定模块数据（写成功后回读数据库最新状态） ----
  async function reloadData(dataType, payload) {
    if (dataType === 'portalAdmin') return window.PortalAdmin.readBack(payload);
    if (dataType === 'resourceAdmin') return window.ResourceAdmin.readBack(payload);
    if (dataType === 'guildRoles') return window.GuildRoles.readBack(payload);
    if (dataType === 'guildRecruitment') {
      const row = await guildRecruitmentRequest(payload.guildId);
      if (!row.card || row.revision !== payload.savedRevision) {
        const error = new Error('招募卡已有新版本，请核对后再编辑');
        error.status = 409;
        throw error;
      }
      return row;
    }
    if (dataType === 'guildBattleReport') return window.GuildBattleEditor.readBack(payload);
    if (dataType === 'housingBuildSupply') {
      const row = await window.HousingBuildFurniture.request('read', payload);
      const same = row && Object.keys(row.available).length === Object.keys(payload.available).length && Object.entries(payload.available).every(([key,value])=>row.available[key]===value);
      if (!same || row.revision !== payload.savedRevision) throw new Error('可用量已更新，请重新打开核对；本次输入已保留');
      return row;
    }
    if (dataType === 'housingCommunity') return window.HousingCommunity.reload(payload);
    if (dataType === 'decorEngagement') return window.DecorEngagement.request('item', payload);
    if (dataType === 'housingBuild') {
      const result = await readHousingBuilds('mine', { id: payload.id });
      const row = result.rows[0];
      if (!row || row.revision !== payload.savedRevision) throw new Error('作品已更新，请重新打开核对');
      if (row.published !== payload.published) throw new Error('作品状态未同步，请重新打开核对');
      if (payload.furniture_items && (row.furniture_items?.length !== payload.furniture_items.length || payload.furniture_items.some(item=>!row.furniture_items.some(saved=>saved.record_id===item.record_id && saved.quantity===item.quantity)))) throw new Error('家具清单尚未完整保存，请保留表单后重试');
      if (payload.preset_tags && (JSON.stringify(payload.preset_tags) !== JSON.stringify(row.preset_tags) ||
          JSON.stringify(payload.custom_tags) !== JSON.stringify(row.custom_tags))) throw new Error('作品标签尚未保存，请保留表单后重试');
      return row;
    }
    // BUG-029（任务书 #12 补丁）：原来是静默 return——会话/公会上下文在写流程中途
    // 丢失（auth 事件竞态）时 reload 变 no-op，调用方照常 toast 成功但界面是旧数据
    // （假成功）。改为明确抛错，让调用方走失败提示（规范：禁止静默失败）。
    // REQ-187：个人方案只依赖账号，团队数据仍必须具备公会上下文。
    if (!supabaseClient || !currentUser || (dataType !== 'decorPlan' && !currentGuild)) {
      throw new Error('云端连接未就绪（会话或公会上下文丢失），请刷新页面重试');
    }
    const guildId = currentGuild?.id;
    const perfT0 = performance.now(); // 任务书 #10：分表计时

    try {
      switch (dataType) {
        case 'people':
        case 'personAttendance':
          await reloadMembers(guildId);
          await reloadActivities(guildId);
          break;
        case 'members':
          await reloadMembers(guildId);
          break;
        case 'loots':
          await reloadLootRecords(guildId);
          break;
        case 'wishlist':
        case 'wishlists':
          await reloadWishlists(guildId);
          break;
        case 'activities':
          await reloadActivities(guildId);
          break;
        case 'lootDrops':
          // 任务书 #75-Day2：拾取记录（loot_drops 公会私有流水）
          await reloadLootDrops(guildId);
          break;
        case 'decorPlan':
          // 任务书 #58-WP1：方案单（用户行级 RLS，无公会维度）
          await reloadDecorPlan();
          break;
        default:
          console.warn('未知 reload 数据类型:', dataType);
      }
      saveLocalCache();
      console.debug(`[perf] reloadData ${dataType} ${Math.round(performance.now() - perfT0)}ms`);
    } catch (e) {
      console.error('reloadData 失败:', dataType, e);
      throw e;
    }
  }

  let guildSelectionSequence=0,peopleContextEpoch=0;
  function clearPeopleContext(){
    peopleContextEpoch++;
    if(window.appData){window.appData.people=[];window.appData.peopleReady=false;window.appData.peopleError='';window.appData.members=[];window.appData.activities=[];}
  }
  async function reloadMembers(guildId) {
    const readUserId=currentUser?.id,readEpoch=peopleContextEpoch;
    const { data, error } = await supabaseClient
      .from('raid_members')
      .select('*')
      .eq('guild_id', guildId)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const members = (data || []).map(m => ({
      id: m.id,
      name: m.name,
      server: m.server || '', // REQ-095（任务书 #45）：服务器（可空，空=同服/未填）
      class: m.class,
      main_spec: m.spec || '',
      spec: m.spec || '',
      role: m.role ? (Array.isArray(m.role) ? m.role : [m.role]) : ['输出'],
      off_spec: m.off_spec || '',
      off_specs: m.off_specs || (m.off_spec ? [m.off_spec] : []),
      status: m.status || '正式',
      join_date: m.join_date || formatDate(new Date()),
      notes: m.notes || '',
      user_id: m.user_id || null, // 任务书 #18 WP2：认领人（多角色认领的读取入口）
      person_id: m.person_id || null,
      created_at: m.created_at,
      updated_at: m.updated_at
    }));

    if (typeof window.appData !== 'undefined') {
      const people = data?.[0] && !Object.prototype.hasOwnProperty.call(data[0],'person_id') ? {data:[],error:true} : await readPeopleRows('guild_people',guildId);
      if(currentGuild?.id!==guildId||currentUser?.id!==readUserId||readEpoch!==peopleContextEpoch)throw new Error('账号或公会已切换，请重新读取');
      window.appData.members = members;
      window.appData.people = people.data || [];
      window.appData.peopleReady = !people.error;
      window.appData.peopleError = people.error ? '团员考勤尚未配置或读取失败，请稍后重试' : '';
    }
  }

  async function reloadLootRecords(guildId) {
    const { data, error } = await supabaseClient
      .from('loot_records')
      .select('*')
      .eq('guild_id', guildId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // 任务书 #27 WP2：垃圾桶名单——装备/考勤灰色「已删除」判定的权威来源
    // （同名成员场景：名在垃圾桶 → 已删除；否则按成员 status 判已离队）。表不存在（未迁移）时容忍为空集
    let deletedNames = new Set();
    try {
      const { data: delRows } = await supabaseClient
        .from('deleted_raid_members')
        .select('name')
        .eq('guild_id', guildId);
      deletedNames = new Set((delRows || []).map(r => r.name));
    } catch (e) { /* 迁移前容错 */ }
    if (typeof window.appData !== 'undefined') {
      window.appData.deletedMemberNames = deletedNames;
    }

    const loots = (data || []).map(l => ({
      id: l.id,
      source_drop_id: l.source_drop_id || null,
      pickup_source: l.item_stats?.pickup_source || null,
      allocation_activity_id: l.item_stats?.activity_id || null,
      allocation_activity_name: l.item_stats?.activity_name || '',
      name: l.item_name,
      raid: l.raid_name || '',
      difficulty: l.difficulty || '',
      boss: l.boss_name || '',
      category: l.item_category || '',
      slot: l.item_slot || '',
      item_level: l.item_level || 0,
      primaryStat: l.item_stats ? l.item_stats.primaryStat : '',
      secondaryStats: l.item_stats ? l.item_stats.secondaryStats : [],
      specialEffect: l.item_stats ? l.item_stats.specialEffect : '',
      // REQ-054：主数据掉落新字段展示侧（有则显示，无则隐藏）
      effect: l.item_stats ? (l.item_stats.effect || '') : '',
      assignedTo: l.member_name || (l.item_stats ? l.item_stats.assignedTo : ''), // 任务书 #27 WP2：member_name 快照优先，assignedTo 回退
      status: l.item_stats ? l.item_stats.status : '待分配',
      priority: l.item_stats ? l.item_stats.priority : 'P2',
      date: l.obtained_date || '',
      season: l.season || '',
      distribution_method: l.distribution_method || 'custom',
      player_action: l.player_action || 'none',
      roll_value: l.roll_value || null,
      is_wishlist: l.is_wishlist || false,
      rule_note: l.rule_note || '',
      decision_note: l.decision_note || '',
      note: l.note || '',
      character_id: l.character_id || null,
      assigned_by: l.assigned_by || null,
      createdAt: l.created_at ? new Date(l.created_at).getTime() : Date.now(),
      updatedAt: l.updated_at ? new Date(l.updated_at).getTime() : Date.now()
    }));

    if (typeof window.appData !== 'undefined') {
      window.appData.loots = loots;
    }
  }

  async function reloadWishlists(guildId) {
    const { data, error } = await supabaseClient
      .from('wishlists')
      .select('*')
      .eq('guild_id', guildId);

    if (error) throw error;

    const wishlist = [];
    (data || []).forEach(w => {
      const memberItems = w.items || [];
      memberItems.forEach(item => {
        wishlist.push({
          ...item,
          memberId: item.memberId || w.member_id,
          id: item.id || (typeof genId === 'function' ? genId() : Date.now().toString(36) + Math.random().toString(36).substr(2, 9))
        });
      });
    });

    if (typeof window.appData !== 'undefined') {
      window.appData.wishlist = wishlist;
    }
  }

  async function reloadActivities(guildId) {
    const readUserId=currentUser?.id,readEpoch=peopleContextEpoch;
    const { data: activitiesData, error: activitiesError } = await supabaseClient
      .from('activities')
      .select('*')
      .eq('guild_id', guildId)
      .order('activity_date', { ascending: false });

    if (activitiesError) throw activitiesError;

    const { data: attendanceData, error: attendanceError } = await supabaseClient
      .from('activity_attendance')
      .select('*')
      .in('activity_id', (activitiesData || []).map(a => a.id));

    if (attendanceError) throw attendanceError;

    const personResult=(activitiesData||[]).some(a=>a.attendance_mode==='person')?await readPeopleRows('guild_person_attendance',guildId):{data:[],error:null};
    if(personResult.error&&(activitiesData||[]).some(a=>a.attendance_mode==='person'))throw new Error('团员考勤读取失败，请重试');

    const attendanceMap = {};
    (attendanceData || []).forEach(att => {
      if (!attendanceMap[att.activity_id]) attendanceMap[att.activity_id] = [];
      attendanceMap[att.activity_id].push({
        member_id: att.member_id,
        member_name: att.member_name || '', // 任务书 #27 WP2：成员名快照（彻底删除后 member_id 置空，展示用）
        status: mapStatusFromDb(att.status),
        notes: att.notes || ''
      });
    });

    const activities = (activitiesData || []).map(a => ({
      id: a.id,
      date: a.activity_date,
      raid_name: a.raid || '',
      boss: a.boss || '',
      notes: a.notes || '',
      start_time: a.start_time || '',
      end_time: a.end_time || '',
      wcl_url: a.wcl_url || '',
      wcl_report_code: a.wcl_report_code || '',
      // REQ-020（任务书 #12）：活动状态（normal/cancelled）
      status: a.status || 'normal',
      // REQ-062（任务书 #14-补丁3）：团号（可空，空串不显示徽章）。REQ-064：旧 team_tag 已并入本列，不再读取
      team_label: a.team_label || '',
      // REQ-037（任务书 #12）：WCL 同步快照（已导入提示条的数据来源，刷新后仍需可读）
      wcl_snapshot: a.wcl_snapshot || null,
      attendees: attendanceMap[a.id] || []
      ,attendance_mode:a.attendance_mode||'legacy'
      ,person_attendees:(personResult.data||[]).filter(p=>p.activity_id===a.id)
    }));

    if (typeof window.appData !== 'undefined') {
      if(currentGuild?.id!==guildId||currentUser?.id!==readUserId||readEpoch!==peopleContextEpoch)throw new Error('账号或公会已切换，请重新读取');
      window.appData.activities = activities;
    }
  }

  // ---- 保存数据到云端 ----
  async function housingRequest(action, query, item) {
    const owner = currentUser?.id;
    const headers = {};
    const ownerOnly = action !== 'gallery' && action !== 'copy-code' && (action !== 'discover' || query.mode === 'favorites');
    if (ownerOnly) {
      const token = await getAccessToken();
      if (!owner || !token || currentUser?.id !== owner) throw new Error('请登录后管理自己的作品');
      headers.Authorization = 'Bearer ' + token;
    }
    const options = { headers, cache: 'no-store' };
    if (item) {
      headers['Content-Type'] = 'application/json';
      options.method = 'POST';
      options.body = JSON.stringify(item);
    }
    const response = await fetch('/api/housing-builds/' + action + '?' + new URLSearchParams({ ...query, v: '2' }), options);
    const result = action === 'my-photo' && response.ok ? await response.blob() : await response.json();
    if (ownerOnly && currentUser?.id !== owner) throw new Error('登录账号已切换，请重新打开作品');
    if (!response.ok) throw new Error(result.message || '作品服务暂不可用');
    return result;
  }

  function readHousingBuilds(scope, query = {}) {
    return housingRequest(['mine','discover'].includes(scope) ? scope : 'gallery', query);
  }

  async function copyHousingCode(id) {
    const clipboard = navigator.clipboard;
    if (!clipboard?.write && !clipboard?.writeText) throw new Error('当前浏览器无法写入剪贴板。');
    const code = housingRequest('copy-code', {}, { id }).then(result => result.blueprint_code);
    // Initiate the clipboard write within the click gesture, even when fetching the code asynchronously.
    if (typeof ClipboardItem === 'function' && clipboard.write) {
      const content = code.then(value => new Blob([value], { type: 'text/plain' }));
      const written = clipboard.write([new ClipboardItem({ 'text/plain': content })]);
      await Promise.all([content, written]);
    } else {
      await clipboard.writeText(await code);
    }
  }

  async function saveCloudData(dataType, operation, item, extra) {
    if (dataType === 'portalAdmin') {
      item.operation = operation;
      item.receipt = await window.PortalAdmin.write(operation, item);
      return;
    }
    if (dataType === 'resourceAdmin') {
      item.operation = operation;
      item.receipt = await window.ResourceAdmin.request(operation, item);
      return;
    }
    if (dataType === 'guildRoles') {
      await window.GuildRoles.write(operation, item);
      return;
    }
    if (dataType === 'guildRecruitment') {
      if (operation !== 'save') throw new Error('不支持的招募卡操作');
      const result = await guildRecruitmentRequest(item.guildId,item);
      item.savedRevision = result.revision;
      return;
    }
    if (dataType === 'guildBattleReport') {
      item.receipt = await window.GuildBattleEditor.write(operation, item);
      return;
    }
    if (dataType === 'housingBuildSupply') {
      const result = await window.HousingBuildFurniture.request('save',item);
      item.savedRevision = result.revision;
      return;
    }
    if (dataType === 'housingCommunity') {
      if (!['react','comment','remove-comment','report','moderate','read'].includes(operation)) throw new Error('未知的社区操作');
      item.operation = operation;
      item.receipt = await window.HousingCommunity.request(operation, item);
      return;
    }
    if (dataType === 'decorEngagement') {
      if (!['like', 'view'].includes(operation)) throw new Error('未知的家具操作');
      await window.DecorEngagement.request(operation, item);
      return;
    }
    if (dataType === 'housingBuild') {
      const saved = await housingRequest('save-v2', {}, item);
      item.savedRevision = saved.revision;
      return;
    }
    // BUG-029（任务书 #12 补丁）：同 reloadData，静默 return 会造成假成功，改为明确抛错
    // REQ-187：个人方案沿用本人 RLS，不能被团队前置条件拦截。
    if (!supabaseClient || !currentUser || (dataType !== 'decorPlan' && !currentGuild)) {
      throw new Error('云端连接未就绪（会话或公会上下文丢失），请刷新页面重试');
    }

    const guildId = currentGuild?.id;

    try {
      switch (dataType) {
        case 'people':
        case 'personAttendance':
          await syncPeople(guildId,operation,item);
          break;
        case 'members':
          await syncMember(guildId, operation, item);
          break;
        case 'activities':
          await syncActivity(guildId, operation, item, extra);
          break;
        case 'loots':
          await syncLoot(guildId, operation, item);
          break;
        case 'wishlist':
        case 'wishlists':
          await syncWishlist(guildId, operation, item);
          break;
        case 'lootDrops':
          // 任务书 #75-Day2：拾取记录（loot_drops 公会私有流水）
          await syncLootDrop(guildId, operation, item);
          break;
        case 'decorPlan':
          // 任务书 #58-WP1：方案单（用户行级 RLS，无公会维度）
          await syncDecorPlan(operation, item);
          break;
        default:
          console.warn('未知数据类型:', dataType);
      }
    } catch (e) {
      console.error('云端同步失败:', dataType, operation, e);
      throw e;
    }
  }

  // ---- 拾取记录（任务书 #75-Day2 / REQ-163）：loot_drops 公会私有流水 ----
  // 读走 SDK 直连（RLS 公会成员可读），按500行分页；行保持 snake_case。
  // REQ-191 写走专用提交/核对事务，禁止通用代理直接增删改；cloudCrud统一回读。
  async function reloadLootDrops(guildId) {
    const rows = [];
    for (let offset=0;;offset+=500) {
      const {data,error}=await supabaseClient.from('loot_drops').select('*').eq('guild_id',guildId)
        .order('timestamp',{ascending:false}).order('id').range(offset,offset+499);
      if(error)throw error;
      rows.push(...(data||[]));
      if((data||[]).length<500)break;
    }
    if (currentGuild?.id !== guildId) throw new Error('公会已切换，请在当前公会重新查看');
    if (typeof window.appData !== 'undefined') {
      window.appData.lootDrops = rows;
    }
  }

  async function readPeopleRows(table,guildId){
    const rows=[];
    for(let offset=0;;offset+=500){
      let q=supabaseClient.from(table).select('*').eq('guild_id',guildId);
      q=table==='guild_people'?q.order('id'):q.order('activity_id').order('person_id');
      const {data,error}=await q.range(offset,offset+499);
      if(error)return {data:[],error};
      rows.push(...(data||[]));if((data||[]).length<500)return{data:rows,error:null};
    }
  }

  async function syncPeople(guildId,operation,item) {
    if(!['ensure','link','save'].includes(operation))throw new Error('团员操作无效');
    const token=await getAccessToken(),userId=currentUser?.id;
    if(!token)throw new Error('请先登录');
    const response=await fetch('/api/people/'+operation,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({...item,guildId})});
    const result=await response.json();
    if(!response.ok)throw new Error(result.message||'团员保存未确认，请重试');
    if(currentGuild?.id!==guildId||currentUser?.id!==userId)throw new Error('账号或公会已切换，请在原公会核对保存结果');
    item.result=result;
  }

  async function syncLootDrop(guildId, operation, item) {
    if (!['submit','review','batchReview'].includes(operation)) throw new Error('拾取记录请使用提交或核对入口');
    const token=await getAccessToken();
    if(!token)throw new Error('请先登录');
    const userId=currentUser.id;
    const body=operation==='batchReview'?{guildId,action:'review',items:item.items}:operation==='submit'?{guildId,activityId:item.activityId||null,rows:item.rows,...(item.evidence?{evidence:item.evidence}:{})}:{guildId,id:item.id,action:item.action,targetId:item.targetId||null};
    const response=await fetch('/api/loot-observations/'+(operation==='batchReview'?'batch':operation),{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();
    if(!response.ok)throw new Error(result.message||'提交未确认，请重试');
    if(currentGuild?.id!==guildId||currentUser?.id!==userId)throw new Error('账号或公会已切换，原公会提交可能已成功，请稍后核对');
    item.result=result; // RPC receipt checked after cloudCrud reload; never mutate appData before DB read.
  }

  // ---- 方案单（任务书 #58-WP1；#58-WP2-1 多方案口径改造）----  // 用户行级 RLS 制式（user_profiles 先例）：读写均 SDK 直连，RLS 为最后防线，不经 /api/db 代理
  // （代理是公会级鉴权，本表无 guild_id 不适用）。
  // WP2-1 口径 = 「当前选定方案」：选定 id 存 localStorage wb_decor_plan_current；无选定值或
  // 选定 id 已不存在 → 回退 updated_at 最新。appData.decorPlans = 全量方案（updated_at 倒序），
  // appData.decorPlan = 当前方案（WP1 单方案消费方零改动）。
  const decorPlanStorageKey = () => 'wb_decor_plan_current:' + (currentUser?.id || 'anonymous');
  function decorPlanResolveCurrentId(planIds) {
    let cid = null;
    try { cid = localStorage.getItem(decorPlanStorageKey()); } catch { cid = null; }
    if (cid && planIds.some(id => String(id) === cid)) return cid;
    return planIds.length ? String(planIds[0]) : null; // 调用方保证 updated_at 倒序
  }
  async function reloadDecorPlan() {
    const ownerId = currentUser?.id;
    if (!currentUser) {
      if (typeof window.appData !== 'undefined') { window.appData.decorPlans = []; window.appData.decorPlan = null; }
      return;
    }
    const { data, error } = await supabaseClient
      .from('decor_plans')
      .select('*, decor_plan_items(*)')
      .eq('user_id', ownerId)
      .order('updated_at', { ascending: false });
    if (ownerId !== currentUser?.id) return;
    if (error) throw error;
    const plans = (data || []).map(row => ({
      id: row.id,
      name: row.name,
      updated_at: row.updated_at,
      items: (row.decor_plan_items || []).map(it => ({ record_id: it.record_id, qty: it.qty })),
    }));
    if (typeof window.appData !== 'undefined') {
      window.appData.decorPlans = plans;
      const cid = decorPlanResolveCurrentId(plans.map(p => p.id));
      const cur = plans.find(p => String(p.id) === cid) || null;
      window.appData.decorPlan = cur ? { id: cur.id, name: cur.name, items: cur.items } : null;
    }
  }

  async function syncDecorPlan(operation, item) {
    if (!currentUser) throw new Error('未登录，无法保存方案单');

    if (operation === 'favorite') {
      const owner = currentUser.id;
      const result = await window.DecorEngagement.request('favorite', {owner, ...item});
      if (owner !== currentUser?.id) throw new Error('登录账号已切换');
      try { localStorage.setItem(decorPlanStorageKey(), result.planId); } catch {}
      item.savedPlanId = result.planId;
      return;
    }
    // switch：仅切 localStorage，不写库（reload 由 cloudCrud 统一触发）
    if (operation === 'switch') {
      try { localStorage.setItem(decorPlanStorageKey(), String(item && item.id)); } catch { /* localStorage 不可用静默 */ }
      return;
    }
    // create：INSERT 头 + 空明细，并设为当前选定
    if (operation === 'create') {
      const { data: ins, error: iErr } = await supabaseClient
        .from('decor_plans').insert({ user_id: currentUser.id, name: (item && item.name) || '我的方案单' }).select('id').single();
      if (iErr) throw iErr;
      try { localStorage.setItem(decorPlanStorageKey(), String(ins.id)); } catch { /* 静默 */ }
      return;
    }
    // rename：仅改头名（不 bump updated_at——当前选定由 id 锚定，排序语义不动）
    if (operation === 'rename') {
      if (!item || !item.id) throw new Error('rename 缺少方案 id');
      const { error: rErr } = await supabaseClient
        .from('decor_plans').update({ name: item.name || '我的方案单' }).eq('id', item.id);
      if (rErr) throw rErr;
      return;
    }
    // delete：仅剩一个方案禁止删除；删头明细级联；删的是当前选定则清除选定（回退最新）
    if (operation === 'delete') {
      if (!item || !item.id) throw new Error('delete 缺少方案 id');
      const { count, error: cErr } = await supabaseClient
        .from('decor_plans').select('id', { count: 'exact', head: true }).eq('user_id', currentUser.id);
      if (cErr) throw cErr;
      if ((count || 0) <= 1) throw new Error('仅剩一个方案，禁止删除');
      const { error: dErr } = await supabaseClient.from('decor_plans').delete().eq('id', item.id);
      if (dErr) throw dErr;
      try {
        if (localStorage.getItem(decorPlanStorageKey()) === String(item.id)) localStorage.removeItem(decorPlanStorageKey());
      } catch { /* 静默 */ }
      return;
    }
    if (operation !== 'save') throw new Error('decorPlan 支持 save/create/rename/delete/switch 操作');

    const items = (Array.isArray(item && item.items) ? item.items : [])
      .map(it => ({ record_id: it.record_id | 0, qty: Math.max(1, it.qty | 0) }))
      .filter(it => it.record_id > 0);
    const name = (item && item.name) || '我的方案单';

    // 当前方案 = 选定 id（回退 updated_at 最新）；无则 INSERT 头，有则 UPDATE 头（名/时间戳）
    const { data: plans, error: qErr } = await supabaseClient
      .from('decor_plans').select('id').eq('user_id', currentUser.id)
      .order('updated_at', { ascending: false });
    if (qErr) throw qErr;
    let planId = decorPlanResolveCurrentId((plans || []).map(p => p.id));
    if (!planId) {
      const { data: ins, error: iErr } = await supabaseClient
        .from('decor_plans').insert({ user_id: currentUser.id, name }).select('id').single();
      if (iErr) throw iErr;
      planId = ins.id;
    } else {
      const { error: uErr } = await supabaseClient
        .from('decor_plans').update({ name, updated_at: new Date().toISOString() }).eq('id', planId);
      if (uErr) throw uErr;
    }

    // 明细差集批量写（开发规范 1.2.3：禁逐行循环 reload；此处删除/ upsert 各一个批量请求）
    const { data: cur, error: cErr } = await supabaseClient
      .from('decor_plan_items').select('record_id').eq('plan_id', planId);
    if (cErr) throw cErr;
    const keep = new Set(items.map(it => it.record_id));
    const toDelete = (cur || []).filter(r => !keep.has(r.record_id)).map(r => r.record_id);
    if (toDelete.length) {
      const { error: dErr } = await supabaseClient
        .from('decor_plan_items').delete().eq('plan_id', planId).in('record_id', toDelete);
      if (dErr) throw dErr;
    }
    if (items.length) {
      const { error: u2Err } = await supabaseClient
        .from('decor_plan_items')
        .upsert(items.map(it => ({ plan_id: planId, record_id: it.record_id, qty: it.qty })),
          { onConflict: 'plan_id,record_id' });
      if (u2Err) throw u2Err;
    }
  }

  // ---- 同步成员 (写入走代理) ----
  // REQ-095（任务书 #45）：server 列由 sql/28 迁移提供。迁移执行前的部署窗口内，带 server
  // 键的写入会被 PostgREST 拒（PGRST204 列不在 schema cache）——登录后探测一次列可用性，
  // 不可用时写路径自动摘掉 server 键降级（成员 CRUD 不断），迁移执行后自然恢复全量写。
  let serverColumnReady = null;
  async function probeServerColumn() {
    if (serverColumnReady !== null) return serverColumnReady;
    try {
      const { error } = await supabaseClient.from('raid_members').select('server').limit(1);
      serverColumnReady = !error;
    } catch { serverColumnReady = false; }
    if (!serverColumnReady) console.warn('[diag] raid_members.server 列未就绪（sql/28 待执行），成员写入降级为不带服务器');
    return serverColumnReady;
  }
  async function syncMember(guildId, operation, item) {
    const withServer = await probeServerColumn(); // REQ-095：列未就绪则写路径降级摘除 server 键
    switch (operation) {
      case 'add': {
        const row = {
          guild_id: guildId,
          name: item.name,
          class: item.class,
          spec: item.main_spec || item.spec || '',
          role: mapRoleToDb(item.role),
          off_spec: item.off_spec || '',
          off_specs: item.off_specs || (item.off_spec ? [item.off_spec] : []),
          status: item.status || '正式',
          join_date: item.join_date || formatDate(new Date()),
          notes: item.notes || '',
        };
        if (withServer) row.server = item.server || ''; // REQ-095：服务器（可空，空存 ''，与唯一键 COALESCE 口径对齐）
        // 任务书 #18 WP2：认领人（user_id）仅在显式携带时写入，新增默认未认领。
        // 旧行为（无条件写当前用户 id）会把认领人覆盖成最后一次编辑者，已堵。
        if (item.user_id !== undefined) row.user_id = item.user_id;
        const data = await dbInsert('raid_members', row);
        if (data && data.id) item.id = data.id;
        break;
      }
      case 'update': {
        const row = {
          guild_id: guildId,
          name: item.name,
          class: item.class,
          spec: item.main_spec || item.spec || '',
          role: mapRoleToDb(item.role),
          off_spec: item.off_spec || '',
          off_specs: item.off_specs || (item.off_spec ? [item.off_spec] : []),
          status: item.status || '正式',
          join_date: item.join_date || formatDate(new Date()),
          notes: item.notes || '',
        };
        if (withServer) row.server = item.server || ''; // REQ-095：服务器（可空，空存 ''）
        // 任务书 #18 WP2：user_id 仅在显式携带时更新（认领/解除/指定认领人）；
        // 普通编辑、离队、恢复等调用方经 appData 成员对象扩散时自带原值，等同保留。
        if (item.user_id !== undefined) row.user_id = item.user_id;
        await dbUpdate('raid_members', row, { id: item.id });
        break;
      }
      case 'delete': {
        await dbDelete('raid_members', { id: item.id });
        break;
      }
    }
  }

  // ---- 同步活动 (写入走代理) ----
  async function syncActivity(guildId, operation, item, extra) {
    switch (operation) {
      case 'add':
      case 'update': {
        const row = {
          guild_id: guildId,
          name: item.raid_name ? `${item.raid_name} - ${item.date}` : item.date,
          activity_date: item.date,
          raid: item.raid_name || '',
          boss: item.boss || '',
          notes: item.notes || '',
          start_time: item.start_time || '',
          end_time: item.end_time || '',
          wcl_url: item.wcl_url || '',
          wcl_report_code: item.wcl_report_code || '',
          // REQ-033（任务书 #11）：WCL 同步考勤后写参战名单快照；未传时不触碰该列
          ...(item.wcl_snapshot !== undefined ? { wcl_snapshot: item.wcl_snapshot } : {}),
          // REQ-020（任务书 #12）：status 条件透传（同 wcl_snapshot 模式）；
          // 新增时默认 normal，编辑未传时不触碰该列
          ...(item.status !== undefined ? { status: item.status } : (operation === 'add' ? { status: 'normal' } : {})),
          // REQ-062（任务书 #14-补丁3）：团号条件透传（同 status 模式）。REQ-064：旧 team_tag 已并入本列，不再透传
          ...(item.team_label !== undefined ? { team_label: item.team_label || '' } : {}),
          created_by: currentUser ? currentUser.id : null,
        };

        if (operation === 'update' && item.id) {
          await dbUpdate('activities', row, { id: item.id });
        } else {
          // REQ-183: reuse this create attempt's UUID on retry; the existing PK
          // rejects a delayed duplicate POST before any attendance rewrite occurs.
          const data = await dbInsert('activities', item.id ? { ...row, id: item.id } : row);
          if (data && data.id) item.id = data.id;
        }

        // 同步出勤记录
        if (item.attendees && item.attendees.length > 0) {
          // 先删除旧的出勤记录
          if (item.id) {
            await dbDelete('activity_attendance', { activity_id: item.id });
          }
          // 批量插入
          // 任务书 #27 WP2：member_name 快照双写——优先行内携带值（含已删除成员保留行），
          // 否则按 member_id 从当前成员名单取现名
          const attRows = item.attendees.map(att => ({
            activity_id: item.id,
            member_id: att.member_id,
            member_name: att.member_name
              || (typeof window !== 'undefined' && window.appData && (window.appData.members.find(m => m.id === att.member_id) || {}).name)
              || '',
            status: mapStatusToDb(att.status),
          }));
          if (attRows.length > 0) {
            // 批量插入走 dbInsert 代理 wrapper（数组 body 由 dbWrite 原样透传）——
            // 门禁收口（修复清单终案 2026-08-13）：此处原为 REQ-033 时代直 fetch /api/db 的
            // 既存写点，不在 verify-task47 A7 计数面（A7 只 grep app.js），按清单纳入收口
            try {
              await dbInsert('activity_attendance', attRows);
            } catch (e) {
              throw new Error(`出勤记录同步失败: ${e.message}`);
            }
          }
        }
        break;
      }
      case 'delete': {
        // BUG-016：activity_attendance.activity_id 外键为 ON DELETE CASCADE（sql/01_tables.sql:78，
        // 真实库已用 scripts/verify-activity-cascade.js 实证），删活动即级联删考勤，
        // 不再单独发一次考勤删除代理请求（省掉一次完整的 JWT 验证 + 联查鉴权 + 转发链路）。
        await dbDelete('activities', { id: item.id });
        break;
      }
    }
  }

  // ---- 同步装备 (写入走代理) ----
  async function syncLoot(guildId, operation, item) {
    if(operation==='batchAllocate') {
      const token=await getAccessToken(),userId=currentUser?.id;
      if(!token)throw new Error('请先登录');
      const response=await fetch('/api/loot-observations/batch',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({guildId,action:'allocate',items:item.items})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.message||'批量分配未确认');
      if(currentGuild?.id!==guildId||currentUser?.id!==userId)throw new Error('账号或公会已切换，请在原公会核对');
      item.result=result;return;
    }

    if(operation==='allocate') {
      const userId=currentUser?.id,token=await getAccessToken();
      if(!token)throw new Error('请先登录');
      const response=await fetch('/api/loot-observations/allocate',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({guildId,sourceDropId:item.source_drop_id,id:item.id||null,characterId:item.character_id||null,
          activityId:item.allocation_activity_id||null,status:item.status,boss:item.boss,note:item.note,method:item.distribution_method,rollValue:item.roll_value})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.message||'分配未确认，请重试');
      if(currentGuild?.id!==guildId||currentUser?.id!==userId)throw new Error('账号或公会已切换，原公会分配可能已保存，请稍后核对');
      item.id=result.id;item.repeated=!!result.repeated;
      return;
    }
    const itemStats = {
      category: item.category,
      primaryStat: item.primaryStat,
      secondaryStats: item.secondaryStats,
      specialEffect: item.specialEffect,
      // REQ-054：特效字段透传（展示侧"有则显示"）
      ...(item.effect !== undefined ? { effect: item.effect } : {}),
      assignedTo: item.assignedTo,
      status: item.status,
      priority: item.priority,
    };

    const row = {
      guild_id: guildId,
      character_id: item.character_id || null,
      member_name: item.assignedTo || '', // 任务书 #27 WP2：成员名快照双写（删除后展示与统计用）
      assigned_by: currentUser ? currentUser.id : null,
      item_name: item.name,
      item_category: item.category || null,
      item_slot: item.slot || null,
      item_level: item.item_level || 0,
      raid_name: item.raid || null,
      season: item.season || null,
      difficulty: item.difficulty || null,
      boss_name: item.boss || null,
      obtained_date: item.date || null,
      distribution_method: item.distribution_method || 'custom',
      player_action: item.player_action || 'none',
      roll_value: item.roll_value || null,
      is_wishlist: item.is_wishlist || false,
      rule_note: item.rule_note || null,
      decision_note: item.decision_note || null,
      note: item.note || null,
      item_stats: itemStats,
    };

    switch (operation) {
      case 'add': {
        const data = await dbInsert('loot_records', row);
        if (data && data.id) item.id = data.id;
        break;
      }
      case 'update': {
        await dbUpdate('loot_records', row, { id: item.id });
        break;
      }
      case 'delete': {
        await dbDelete('loot_records', { id: item.id });
        break;
      }
    }
  }

  // ---- 同步心愿单 (写入走代理) ----
  // 前端 appData.wishlist 是平铺数组，每个元素是一个心愿单条目。
  // 数据库 wishlists 表按 member_id 分组，items 字段存储该成员的所有心愿单条目数组。
  async function syncWishlist(guildId, operation, item) {
    // 前端使用 memberId，数据库使用 member_id
    const memberId = item.memberId || item.member_id;
    if (!memberId && operation !== 'delete') {
      console.error('[syncWishlist] memberId missing', item);
      throw new Error('心愿单缺少成员 ID');
    }

    switch (operation) {
      case 'add': {
        // 查询该成员是否已有心愿单记录
        const { data: existingRows, error: queryError } = await supabaseClient
          .from('wishlists')
          .select('id, items')
          .eq('guild_id', guildId)
          .eq('member_id', memberId);

        if (queryError) {
          console.error('[syncWishlist] query error', queryError);
          throw queryError;
        }

        const existingRow = existingRows && existingRows[0];
        const items = (existingRow && existingRow.items) || [];
        items.push(item);

        if (existingRow) {
          await dbUpdate('wishlists', { items }, { id: existingRow.id });
        } else {
          const data = await dbInsert('wishlists', {
            guild_id: guildId,
            member_id: memberId,
            items: items,
          });
          if (data && data.id) {
            // 不修改前端 item.id，它由前端生成并用于列表展示
          }
        }
        break;
      }
      case 'update': {
        // 根据前端 item.id 找到对应的数据库记录并更新该条目
        const { data: rows, error: queryError } = await supabaseClient
          .from('wishlists')
          .select('id, items')
          .eq('guild_id', guildId);

        if (queryError) {
          console.error('[syncWishlist] query error', queryError);
          throw queryError;
        }

        let found = false;
        for (const row of (rows || [])) {
          const items = row.items || [];
          const idx = items.findIndex(i => i.id === item.id);
          if (idx >= 0) {
            items[idx] = { ...item };
            await dbUpdate('wishlists', { items }, { id: row.id });
            found = true;
            break;
          }
        }
        if (!found) {
          console.warn('[syncWishlist] update target not found, fallback to add', item);
          await syncWishlist(guildId, 'add', item);
        }
        break;
      }
      case 'delete': {
        // 根据前端 item.id 找到对应的数据库记录并从 items 数组中移除
        const { data: rows, error: queryError } = await supabaseClient
          .from('wishlists')
          .select('id, items')
          .eq('guild_id', guildId);

        if (queryError) {
          console.error('[syncWishlist] query error', queryError);
          throw queryError;
        }

        for (const row of (rows || [])) {
          const items = row.items || [];
          const idx = items.findIndex(i => i.id === item.id);
          if (idx >= 0) {
            items.splice(idx, 1);
            await dbUpdate('wishlists', { items }, { id: row.id });
            break;
          }
        }
        break;
      }
    }
  }

  // 任务书 #19 WP1：认领/解绑专用窄通道——PATCH 体只含 user_id 一个字段，
  // 与 server.js 鉴权窄例外配套（viewer 可自助认领/解绑；owner/editor 同路径可用）。
  async function setRaidMemberClaim(memberId, userId) {
    await dbUpdate('raid_members', { user_id: userId }, { id: memberId });
  }

  // 任务书 #18 WP2 R3：解除认领（清空 raid_members.user_id，跨公会可用，走代理鉴权）。
  // 任务书 #19 WP1 起 viewer 也可解自己的认领（server.js 窄例外放行）；解他人仍需 owner/editor。
  async function unclaimRaidMember(memberId) {
    await dbUpdate('raid_members', { user_id: null }, { id: memberId });
  }

  // ==================== 任务书 #21 WP2：认领治理（approval 模式申请 / 审批） ====================

  // viewer 提交认领申请（server.js 窄例外：单行、字段 ⊆ 三件套、本人、成员未认领、公会 approval 才放行）
  async function insertClaimRequest(guildId, memberId, userId) {
    await dbInsert('claim_requests', { guild_id: guildId, member_id: memberId, user_id: userId });
  }

  // 我在当前公会的 pending 申请（成员行「认领审核中」用；RLS：申请人读自己的）
  async function getMyPendingClaimRequests() {
    if (!supabaseClient || !currentGuild || !currentUser) return [];
    const { data, error } = await supabaseClient
      .from('claim_requests')
      .select('id, member_id')
      .eq('guild_id', currentGuild.id)
      .eq('user_id', currentUser.id)
      .eq('status', 'pending');
    if (error) throw error;
    return data || [];
  }

  // 本公会全部 pending 申请（owner/editor 审批区块用；RLS：owner/editor 读本公会）
  async function getGuildPendingClaimRequests() {
    if (!supabaseClient || !currentGuild) return [];
    const { data, error } = await supabaseClient
      .from('claim_requests')
      .select('id, member_id, user_id, created_at')
      .eq('guild_id', currentGuild.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  // 批准/拒绝申请（owner/editor，走代理通用业务分支）
  async function resolveClaimRequest(id, status) {
    await dbUpdate('claim_requests', {
      status: status,
      resolved_by: currentUser.id,
      resolved_at: new Date().toISOString(),
    }, { id });
  }

  // viewer 撤回自己 pending 的申请（server.js 窄例外：单行、本人、pending）
  async function deleteClaimRequest(id) {
    await dbDelete('claim_requests', { id });
  }

  // 批准前并发护栏：直读成员最新认领态（RLS 公会成员可读）
  async function getRaidMemberClaimState(memberId) {
    if (!supabaseClient) return null;
    const { data, error } = await supabaseClient
      .from('raid_members')
      .select('id, user_id')
      .eq('id', memberId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  // 审批结果通知申请人（复用 notifications 表 + 既有未读数 RPC）
  async function createClaimResultNotification(guildId, userId, memberName, approved) {
    try {
      await dbInsert('notifications', {
        user_id: userId,
        type: 'claim_result',
        title: approved ? '认领申请已通过' : '认领申请被拒绝',
        message: approved
          ? `你申请认领「${memberName}」已通过，角色已绑定到你的账号`
          : `你申请认领「${memberName}」被管理拒绝，如有疑问请联系会长`,
        guild_id: guildId,
        related_user_id: currentUser.id,
      });
    } catch (e) {
      console.error('创建认领结果通知失败:', e);
    }
  }

  // 任务书 #22 WP3-④：改名同步公会快照——本人所有公会的 guild_members.display_name
  // 经代理同步为新名（server.js 窄例外：单行 + body ⊆ {display_name} + 目标行本人）。
  // 快照用于向他人展示名字（审核区块申请人、「认领人：XXX」标签等），真源仍是 user_metadata。
  async function syncMyGuildDisplayName(displayName) {
    if (!supabaseClient || !currentUser) return;
    const { data: rows, error } = await supabaseClient
      .from('guild_members')
      .select('id, display_name')
      .eq('user_id', currentUser.id);
    if (error) throw error;
    const stale = (rows || []).filter(r => r.display_name !== displayName);
    for (const r of stale) {
      await dbUpdate('guild_members', { display_name: displayName }, { id: r.id });
    }
  }

  // ---- 公会成员管理 (SELECT 走 Supabase, 写入走代理) ----
  async function getGuildMembers() {    if (!supabaseClient || !currentGuild) return [];
    const { data, error } = await supabaseClient
      .from('guild_members')
      .select('*')
      .eq('guild_id', currentGuild.id)
      .order('created_at');
    if (error) throw error;
    return data || [];
  }

  // 创建成员加入通知
  async function createJoinNotification(guildId, userId, displayName) {
    try {
      const { data: members } = await supabaseClient
        .from('guild_members')
        .select('user_id, role')
        .eq('guild_id', guildId)
        .in('role', ['owner', 'editor']);

      if (members && members.length > 0) {
        for (const member of members) {
          await dbInsert('notifications', {
            user_id: member.user_id,
            type: 'member_join',
            title: '新成员加入',
            message: `${displayName} 加入了公会`,
            guild_id: guildId,
            related_user_id: userId,
          });
        }
      }
    } catch (e) {
      console.error('创建加入通知失败:', e);
    }
  }

  // 创建成员退出通知
  async function createLeaveNotification(guildId, userId, displayName) {
    try {
      const { data: members } = await supabaseClient
        .from('guild_members')
        .select('user_id, role')
        .eq('guild_id', guildId)
        .in('role', ['owner', 'editor']);

      if (members && members.length > 0) {
        for (const member of members) {
          if (member.user_id !== userId) {
            await dbInsert('notifications', {
              user_id: member.user_id,
              type: 'member_leave',
              title: '成员退出',
              message: `${displayName} 退出了公会`,
              guild_id: guildId,
              related_user_id: userId,
            });
          }
        }
      }
    } catch (e) {
      console.error('创建退出通知失败:', e);
    }
  }

  async function updateMemberRole(membershipId, newRole) {
    if (!supabaseClient || !currentGuild) return;
    await dbUpdate('guild_members', { role: newRole }, { id: membershipId, guild_id: currentGuild.id });
  }

  async function removeGuildMember(membershipId) {
    if (!supabaseClient || !currentGuild) return;
    
    const { data: member } = await supabaseClient
      .from('guild_members')
      .select('user_id, display_name')
      .eq('id', membershipId)
      .single();
    
    await dbDelete('guild_members', { id: membershipId, guild_id: currentGuild.id });
    
    if (member) {
      await createLeaveNotification(currentGuild.id, member.user_id, member.display_name);
    }
  }

  // ---- 公会设置 (写入走代理) ----
  async function deleteGuildCloud(guildId) {
    await dbDelete('guilds', { id: guildId });
  }

  async function leaveGuildCloud(membershipId) {
    if (!supabaseClient || !currentGuild) return;
    
    const displayName = currentUser.user_metadata?.display_name || currentUser.email.split('@')[0];
    
    await dbDelete('guild_members', { id: membershipId });
    
    await createLeaveNotification(currentGuild.id, currentUser.id, displayName);
  }

  async function resetGuildDataCloud(guildId) {
    // 删除公会下所有数据
    await dbDelete('raid_members', { guild_id: guildId });
    await dbDelete('activities', { guild_id: guildId });
    await dbDelete('loot_records', { guild_id: guildId });
    await dbDelete('wishlists', { guild_id: guildId });
  }

  // ---- 初始化示例数据 ----
  async function initGuildSampleData(guildId) {
    // 不自动初始化示例数据
  }

  // ---- 辅助函数 ----
  function generateInviteCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  function mapRoleToDb(roles) {
    if (!roles || !Array.isArray(roles) || roles.length === 0) return '输出';
    return roles[0];
  }

  function mapRoleFromDb(role) {
    return role || '输出';
  }

  function mapStatusToDb(status) {
    const map = { '出席': 'present', '缺席': 'absent', '迟到': 'late', '替补': 'backup', '请假': 'leave' };
    return map[status] || 'present';
  }

  function mapStatusFromDb(status) {
    const map = { 'present': '出席', 'absent': '缺席', 'late': '迟到', 'backup': '替补', 'leave': '请假' };
    return map[status] || '出席';
  }

  // ---- UI 控制 ----
  function showAuthView() {
    const authOverlay = document.getElementById('authOverlay');
    const appContainer = document.querySelector('.app-container');
    if (authOverlay) authOverlay.style.display = 'flex';
    if (appContainer) appContainer.style.display = 'none';
    // BUG-044（任务书 #13-补丁2）：回登录页复位按钮状态机（退出登录/退出公会不残留"登录中..."）
    if (typeof window.resetAuthButtons === 'function') window.resetAuthButtons();
  }

  function showAppView() {
    const authOverlay = document.getElementById('authOverlay');
    const appContainer = document.querySelector('.app-container');
    if (authOverlay) authOverlay.style.display = 'none';
    if (appContainer) appContainer.style.display = '';

    if (typeof window.loadData === 'function' && isCloudMode) {
      window.loadData();
    }
    if (typeof window.renderDashboard === 'function') {
      window.renderDashboard();
    }
  }

  function updateGuildUI() {
    const guildNameEl = document.getElementById('guildName');
    const userInfoEl = document.getElementById('userInfo');

    if (guildNameEl && currentGuild) {
      // BUG-073（任务书 #35 WP2）：统一走 app.js guildDisplayName 单一拼接真源（含服务器名）——
      // 本函数原写裸名（无 server_name），与 updateCloudUI 完整名双口径竞态（BUG-073 根因）
      // REQ-103（任务书 #36 WP4）：#guildBarName/#guildRole 随侧栏公会行整行移除，本函数不再写
      guildNameEl.textContent = (typeof window.guildDisplayName === 'function')
        ? window.guildDisplayName(currentGuild)
        : currentGuild.name;
    }
    if (userInfoEl && currentUser) {
      userInfoEl.textContent = currentUser.email;
    }

    // BUG-012：切换公会后角色可能变化，刷新 viewer 权限门
    if (typeof window.updatePermissionUI === 'function') {
      window.updatePermissionUI();
    }
  }

  function saveLocalCache() {
    if (typeof window.appData !== 'undefined') {
      localStorage.setItem('wow_raid_attendance_data', JSON.stringify(window.appData));
    }
  }

  // ---- 权限检查 ----
  function canEdit() {
    if (!isCloudMode) return true;
    return currentMembership && (currentMembership.role === 'owner' || currentMembership.role === 'editor');
  }

  function isOwner() {
    return currentMembership && currentMembership.role === 'owner';
  }

  // ==================== 用户中心 ====================

  // 获取用户资料
  async function getUserProfile() {
    if (!isCloudMode || !currentUser) return null;
    try {
      const { data, error } = await supabaseClient
        .from('user_profiles')
        .select('*')
        .eq('user_id', currentUser.id)
        .single();
      if (error && error.code !== 'PGRST116') throw error;
      return data;
    } catch (e) {
      console.error('获取用户资料失败:', e);
      return null;
    }
  }

  // ==================== 任务书 #42（REQ-105/107）：用户偏好统一列 preferences ====================
  // user_profiles.preferences jsonb 单列（sql/27）：nav_order（侧栏导航顺序，页签 key 数组）/
  // calendar_density（考勤日历密度 compact/comfortable）等 UI 偏好统装一列，逐键增量读写。
  // 写 = DB-first：SDK 直连（RLS 限本人）→ 成功后更新内存缓存；失败抛错由调用方 toast + 界面回滚（禁假成功）。
  let userPreferences = {};
  async function loadPreferences() {
    if (!isCloudMode || !currentUser) { userPreferences = {}; return userPreferences; }
    try {
      const { data, error } = await supabaseClient
        .from('user_profiles').select('preferences').eq('user_id', currentUser.id).single();
      if (error && error.code !== 'PGRST116') throw error;
      const p = data && data.preferences;
      userPreferences = (p && typeof p === 'object' && !Array.isArray(p)) ? p : {};
    } catch (e) {
      console.warn('[diag] 偏好加载失败，使用默认:', e && e.message);
      userPreferences = {};
    }
    return userPreferences;
  }
  function getPreference(key, dflt) {
    const v = userPreferences[key];
    return v === undefined ? dflt : v;
  }
  // 单键增量写：先读最新（防跨设备/多标签覆盖其它键）→ 合并单键 → upsert → 更新内存
  async function savePreference(key, value) {
    if (!isCloudMode || !currentUser) throw new Error('未登录');
    const { data, error } = await supabaseClient
      .from('user_profiles').select('preferences').eq('user_id', currentUser.id).maybeSingle();
    if (error) throw error;
    const cur = (data && data.preferences && typeof data.preferences === 'object' && !Array.isArray(data.preferences)) ? data.preferences : {};
    const next = { ...cur, [key]: value };
    const { error: e2 } = await supabaseClient
      .from('user_profiles').upsert({ user_id: currentUser.id, preferences: next }, { onConflict: 'user_id' });
    if (e2) throw e2;
    userPreferences = next;
    return next;
  }

  // 保存用户资料
  // 任务书 #21 WP1-④：账号显示名唯一真源 = auth user_metadata.display_name，禁止第二写入点——
  // 不再写 user_profiles.display_name；保存后立即更新本地缓存用户，右上角等读取处即时生效。
  async function saveUserProfile(profileData) {
    if (!isCloudMode || !currentUser) return null;
    try {
      const displayName = ((profileData && profileData.display_name) || '').trim();
      const { data, error } = await supabaseClient.auth.updateUser({ data: { display_name: displayName } });
      if (error) throw error;
      if (data && data.user) currentUser = data.user;
      return currentUser;
    } catch (e) {
      console.error('保存用户资料失败:', e);
      throw e;
    }
  }

  // 获取用户角色列表
  async function getUserCharacters() {
    if (!isCloudMode || !currentUser) return [];
    try {
      const { data, error } = await supabaseClient
        .from('user_characters')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    } catch (e) {
      console.error('获取用户角色失败:', e);
      return [];
    }
  }

  // 保存用户角色
  async function saveUserCharacter(characterData) {
    if (!supabaseClient || !currentUser) throw new Error('请先登录后管理个人角色');
    const ownerId = currentUser.id;
    try {
      // BUG-011 修复：upsert 不带 id 时主键永远新生成，会产生重复行。
      // 未指定 id 时先按 (user_id, server_name, character_name) 查已有行，复用其 id 做真正的更新。
      let rowId = characterData.id;
      if (!rowId) {
        const { data: existing, error: queryError } = await supabaseClient
          .from('user_characters')
          .select('id')
          .eq('user_id', ownerId)
          .eq('server_name', characterData.server_name || '')
          .eq('character_name', characterData.character_name || '')
          .maybeSingle();
        if (queryError) throw queryError;
        if (existing) rowId = existing.id;
      }
      if (currentUser?.id !== ownerId) throw new Error('账号已切换，请重新操作');
      const { data, error } = await supabaseClient
        .from('user_characters')
        .upsert({
          user_id: ownerId,
          ...characterData,
          id: rowId || undefined,
          updated_at: new Date().toISOString()
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    } catch (e) {
      console.error('保存用户角色失败:', e);
      throw e;
    }
  }

  // 删除用户角色
  async function deleteUserCharacter(characterId) {
    if (!supabaseClient || !currentUser) throw new Error('请先登录后管理个人角色');
    const ownerId = currentUser.id;
    try {
      const { error } = await supabaseClient
        .from('user_characters')
        .delete()
        .eq('id', characterId)
        .eq('user_id', ownerId);
      if (error) throw error;
      return true;
    } catch (e) {
      console.error('删除用户角色失败:', e);
      throw e;
    }
  }

  // BUG-149：恢复登录后可能没有公会。收件箱依赖账号，不依赖团队数据的加载模式。
  const notificationOwner = () => supabaseClient && currentUser?.id;

  // 获取通知列表
  async function getNotifications(limit = 50) {
    const ownerId = notificationOwner();
    if (!ownerId) return [];
    let guildRows = [];
    try {
      const { data, error } = await supabaseClient
        .from('notifications')
        .select('*')
        .eq('user_id', ownerId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) throw error;
      guildRows = data || [];
    } catch (e) {
      console.error('获取通知失败:', e);
    }
    if (currentUser?.id !== ownerId) return [];
    const community = window.HousingCommunity ? await HousingCommunity.notifications() : { rows: [] };
    if (currentUser?.id !== ownerId) return [];
    return [...guildRows, ...community.rows].sort((a,b) => new Date(b.created_at)-new Date(a.created_at));
  }

  // 获取未读通知数量
  async function getUnreadNotificationCount() {
    const ownerId = notificationOwner();
    if (!ownerId) return 0;
    let guildCount = 0;
    try {
      const { data, error } = await supabaseClient
        .rpc('get_unread_notification_count', { p_user_id: ownerId });
      if (error) throw error;
      guildCount = Number.isSafeInteger(data) ? data : 0;
    } catch (e) {
      console.error('获取未读通知数量失败:', e);
    }
    if (currentUser?.id !== ownerId) return 0;
    let communityCount = 0;
    try {
      if (window.HousingCommunity) communityCount = (await HousingCommunity.notifications()).unread;
    } catch (e) {
      console.error('获取社区未读通知失败:', e);
    }
    return currentUser?.id === ownerId ? guildCount + communityCount : 0;
  }

  // 标记通知为已读
  async function markNotificationRead(notificationId) {
    const ownerId = notificationOwner();
    if (!ownerId) return false;
    if (notificationId.startsWith('hc-')) {
      await HousingCommunity.mutate('read', { id: notificationId.slice(3) });
      return currentUser?.id === ownerId;
    }
    try {
      const { error } = await supabaseClient
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notificationId)
        .eq('user_id', ownerId);
      if (error) throw error;
      return currentUser?.id === ownerId;
    } catch (e) {
      console.error('标记通知已读失败:', e);
      return false;
    }
  }

  // 标记所有通知为已读
  async function markAllNotificationsRead() {
    const ownerId = notificationOwner();
    if (!ownerId) return false;
    if (window.HousingCommunity) await HousingCommunity.mutate('read', {});
    if (currentUser?.id !== ownerId) return false;
    try {
      const { error } = await supabaseClient
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', ownerId)
        .or('type.is.null,type.neq.guild_invite')
        .eq('is_read', false);
      if (error) throw error;
      return currentUser?.id === ownerId;
    } catch (e) {
      console.error('标记所有通知已读失败:', e);
      return false;
    }
  }

  // 任务书 #27 WP2：彻底删除成员——先写垃圾桶快照（含 history_counts），再删原行。
  // 删除后由 DB 外键接管：activity_attendance.member_id → SET NULL（member_name 快照保留），
  // loot_records.character_id → SET NULL（item_stats->>assignedTo 快照保留），wishlists → 级联删除。
  async function hardDeleteRaidMember(member, historyCounts) {
    if (!supabaseClient || !currentGuild) {
      throw new Error('云端连接未就绪（会话或公会上下文丢失），请刷新页面重试');
    }
    const row = {
      guild_id: currentGuild.id,
      name: member.name,
      class: member.class || '',
      spec: member.spec || member.main_spec || '',
      off_spec: member.off_spec || '',
      off_specs: member.off_specs || [],
      role: Array.isArray(member.role) ? member.role.join('、') : (member.role || ''),
      status: member.status || '',
      join_date: member.join_date || null,
      notes: member.notes || '',
      user_id: member.user_id || null,
      deleted_by: currentUser ? currentUser.id : null,
      history_counts: historyCounts || {},
    };
    await dbInsert('deleted_raid_members', row);
    await dbDelete('raid_members', { id: member.id });
  }

  // 解析英雄榜 URL
  function parseArmoryUrl(url) {
    if (!url) return null;
    
    // 匹配不同区域的英雄榜 URL
    // CN: https://worldofwarcraft.blizzard.cn/character-profile/服务器/角色名
    // Asia: https://worldofwarcraft.blizzard.com/character-profile/服务器/角色名
    // US/EU: https://worldofwarcraft.blizzard.com/character-profile/服务器/角色名
    const patterns = [
      /blizzard\.cn\/character-profile\/([^\/]+)\/([^\/\?]+)/i,
      /blizzard\.com\/character-profile\/([^\/]+)\/([^\/\?]+)/i,
    ];
    
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) {
        const serverName = decodeURIComponent(match[1]);
        const characterName = decodeURIComponent(match[2]);
        let region = 'CN';
        if (url.includes('blizzard.cn')) region = 'CN';
        else if (url.includes('asia')) region = 'Asia';
        else region = 'US-EU';
        
        return {
          server_name: serverName,
          server_region: region,
          character_name: characterName,
          armory_url: url
        };
      }
    }
    
    return null;
  }

  // ---- 暴露全局接口 ----
  window.CloudSync = {
    init: initSupabase,
    setupAuthListener: setupAuthListener,
    signIn: cloudSignIn,
    signUp: cloudSignUp,
    signOut: cloudSignOut,
    getCurrentUser: getCurrentUser,
    createGuild: createGuild,
    joinGuild: joinGuild,
    joinGuildById: joinGuildById,
    selectGuild: selectGuild,
    updateGuildProfile: updateGuildProfile,
    readGuildRecruitment: guildId => guildRecruitmentRequest(guildId),
    refreshGuildProfile,
    loadUserGuilds: loadUserGuilds,
    loadCloudData: loadCloudData,
    saveCloudData: saveCloudData,
    reloadData: reloadData,
    readHousingBuilds,
    copyHousingCode,
    readHousingPhoto: id => housingRequest('my-photo', { id }),
    hardDeleteRaidMember: hardDeleteRaidMember,
    getGuildMembers: getGuildMembers,
    setRaidMemberClaim: setRaidMemberClaim,
    unclaimRaidMember: unclaimRaidMember,
    // 任务书 #21 WP2：认领治理（approval 模式申请/审批/通知）
    insertClaimRequest: insertClaimRequest,
    getMyPendingClaimRequests: getMyPendingClaimRequests,
    getGuildPendingClaimRequests: getGuildPendingClaimRequests,
    resolveClaimRequest: resolveClaimRequest,
    deleteClaimRequest: deleteClaimRequest,
    getRaidMemberClaimState: getRaidMemberClaimState,
    createClaimResultNotification: createClaimResultNotification,
    // 任务书 #22 WP3-④：改名同步公会快照
    syncMyGuildDisplayName: syncMyGuildDisplayName,
    updateMemberRole: updateMemberRole,
    removeGuildMember: removeGuildMember,
    clearCurrentGuild: clearCurrentGuild,
    getLastGuildId: getLastGuildId, // BUG-078（任务书 #44 WP1）：用户维度「上次公会」读取
    isServerColumnReady: () => serverColumnReady, // REQ-095（任务书 #45）：sql/28 迁移就绪探测（null=未探测）
    deleteGuild: deleteGuildCloud,
    leaveGuild: leaveGuildCloud,
    resetGuildData: resetGuildDataCloud,
    canEdit: canEdit,
    isOwner: isOwner,
    showAuthView: showAuthView,
    showAppView: showAppView,
    isCloudMode: () => isCloudMode,
    getCurrentGuild: () => currentGuild,
    // BUG-023（任务书 #12）：同步读取当前用户（localStorage 视图偏好 key 需 userId，渲染链路是同步的）
    getCachedUser: () => currentUser,
    getCurrentMembership: () => currentMembership,
    getUserGuilds: () => userGuilds,
    getWowServers: getWowServers,
    getAllWowServers: getAllWowServers,
    dbQuery: dbQuery,
    // 任务书 #14：主数据层直连读取（RLS select 放行 authenticated；写仍走代理超管校验）
    getClient: () => supabaseClient,
    // REQ-032/033（任务书 #11）：前端调 /api/wcl/* 端点需复用同一途径取用户 JWT
    // REQ-185: dedicated authenticated account API; server owns authorization and writes.
    wclAccount: async function(action, body) {
      const token = await getAccessToken();
      if (!token) throw new Error('请先登录');
      const read = action === 'status' || action === 'characters' || action.startsWith('result?');
      const response = await fetch('/api/wcl/user/' + action, {method:read?'GET':'POST', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}, ...(read?{}:{body:JSON.stringify(body||{})})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || data.message || 'WCL 操作失败');
      return data;
    },
    getAccessToken: getAccessToken,
    authEmailEnabled: () => authEmailEnabled,
    getAuthEmail: () => authEmail,
    completeEmailRegistration: async () => { await getCurrentUser(); await onUserSignedIn(); },
    // 用户中心
    getUserProfile: getUserProfile,
    saveUserProfile: saveUserProfile,
    loadPreferences: loadPreferences, // 任务书 #42
    getPreference: getPreference,
    savePreference: savePreference,
    getUserCharacters: getUserCharacters,
    saveUserCharacter: saveUserCharacter,
    deleteUserCharacter: deleteUserCharacter,
    getNotifications: getNotifications,
    getUnreadNotificationCount: getUnreadNotificationCount,
    markNotificationRead: markNotificationRead,
    markAllNotificationsRead: markAllNotificationsRead,
    parseArmoryUrl: parseArmoryUrl,
    // REQ-094（任务书 #29 WP1）：修改密码 + 玩家ID
    verifyCurrentPassword: verifyCurrentPassword,
    updatePassword: updatePassword,
    ensureTagNum: ensureTagNum,
    getTagNum: getTagNum,
    getPlayerId: getPlayerId,
    setAppData: (data) => { if (typeof window !== 'undefined') window.appData = data; },
  };

})();
