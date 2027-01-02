/* ============================================================
 * REQ-141 全站埋点采集层（任务书 #54 WP1）——零依赖 IIFE，全局 WBTrack
 * 三壳共用（index/decor/data）：PV 自动上报 + vid 访客牌 + 静默兜底。
 * 红线：任何异常不得影响页面业务行为；服务端白名单外事件自动吞。
 * ============================================================ */
(function () {
  "use strict";

  // Browser and receiver share the same public page boundary. Query strings,
  // fragments and campaign parameters are never environment switches.
  var publicOrigin = "https://wow.ddctl.com";
  function publicPage(url) {
    if (url.origin !== publicOrigin) return false;
    var path = url.pathname;
    return /^\/(?:index\.html|decor\.html|data\.html|housing-decor|rankings)?$/.test(path) ||
      /^\/(?:trial|raid-planner|font-manager|collection|trading-post|guides)\/(?:index\.html)?$/.test(path) ||
      /^\/guides\/post\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/$/.test(path) ||
      /^\/library\/(?:collection|loot|sets|trading-post)\/$/.test(path) ||
      /^\/library\/terms\/(?:(?:spell|set_effect|encounter|item)\/[A-Za-z0-9_.-]+\/)?$/.test(path) ||
      /^\/blue-news\/(?:(?:retail|forever|post\/[a-f0-9]{32})\/)?$/.test(path);
  }

  // A source is the previous website, not the host serving the page. Do not
  // retain a local host, IP, port, path, or other arbitrary text as its domain.
  function sourceDomain(value) {
    if (typeof value !== "string" || value.length > 253) return null;
    var domain = value.toLowerCase().replace(/\.$/, "");
    if (!/^(?:[a-z0-9-]{1,63}\.)+[a-z][a-z0-9-]{0,62}$/.test(domain) ||
        /\.(?:localhost|local|test|invalid|internal)$/.test(domain)) return null;
    return domain;
  }

  // Same explicit markers as the history filter (SQL 74). The receiver must
  // inspect these before projecting event properties into its allowlist.
  function previewEvent(page, event, props) {
    return page === "index:test" || /^index:([a-z-]+-)?preview(-|$)/.test(page) ||
      /^preview(_|$)/.test(event) || !!(props && (
        props.preview === true || props.preview === "true" ||
        [true, "true", "t54", "t55"].includes(props.test)));
  }

  // BUG-214. Keep the source in page. Only the level and known destination
  // may reach the receiver; SQL 82 applies the same list to retained rows.
  function navigationTarget(page, props) {
    if (!page.startsWith('index:') || page === 'index:login' || !props) return null;
    var allowed = props.level === 1 ?
      ['home','team','personal','house','changelog','lootdrop','rankings'] :
      props.level === 2 ?
        ['guild-settings','guild-permissions','guild','dashboard','members','attendance','loot',
         'wishlist','reports','data','datacenter','decor','decor-plan','community',
         'personal','characters','privacy','assets','claims'] : [];
    return allowed.includes(props.key) ? {level:props.level, key:props.key} : null;
  }

  function automated(ua) {
    return /bot\b|spider|crawler|slurp|HeadlessChrome|Lighthouse|PageSpeed|facebookexternalhit|bingpreview|GPTBot|GoogleOther|Google-InspectionTool|Baiduspider/i.test(ua || '');
  }
  function visitPage(page) {
    return /^index:[a-z-]+$/.test(page) && !previewEvent(page,'',{}) &&
      !/^(?:index:(?:resources|analytics|login)|index:[a-z-]+-admin)$/.test(page);
  }

  // 端上和接收端共用。true 只记次数，false 拒绝跨页，其他事件走原有规则。
  function guideAndTermAction(page, event) {
    if (/^visit_/.test(event)) return visitPage(page);
    if (/^calendar_/.test(event)) return page === 'index:home';
    if (/^keystone_/.test(event)) return page === 'index:rankings';
    if (/^decor_(?:recent_|recipe_|profession_filter$)/.test(event)) return page === 'index:decor';
    if (/^collection_recent_/.test(event)) return page === 'index:collection';
    if (/^shop_admin_/.test(event)) return page === 'index:shop-admin';
    if (page==='index:shop-admin') return false;
    if (/^update_admin_/.test(event)) return page === 'index:update-admin';
    if (/^update_home_/.test(event)) return page === 'index:home';
    if (/^update_/.test(event)) return page === 'index:changelog';
    if (page === 'index:update-admin') return false;
    if (/^article_share_/.test(event)) return (page === "index:blue-news" || page === "index:guides") &&
      /^article_share_(open|link|copy|poster|download|fallback|error|receive)$/.test(event);
    if (/^home_(guides_tab|terms_tab|terms_entry)$/.test(event)) return false;
    if (/^library_(collection|terms|drops|sets|shop)$/.test(event))
      return ["index:collection","index:terms","index:lootdrop","index:trading-post"].includes(page);
    if (/^home_guides_/.test(event)) return page === "index:home";
    if (/^guide_/.test(event)) return page === "index:guides";
    if (/^terms_(search|resolve|card|detail|change|source|error)$/.test(event))
      return ["index:terms","index:blue-news","index:guides"].includes(page);
    // 目录筛选、关联技能卡展示和技能/天赋跳转仅属资料库，禁止在攻略、蓝帖的通用引用卡混计。
    if (/^terms_/.test(event)) return page === "index:terms";
    if (event !== "page_view" && (page === "index:guides" || page === "index:terms")) return false;
  }

  if (typeof window === "undefined") {
    module.exports = {automated:automated, navigationTarget:navigationTarget, publicOrigin:publicOrigin, publicPage:publicPage, sourceDomain:sourceDomain, previewEvent:previewEvent, guideAndTermAction:guideAndTermAction};
    return;
  }

  // Only explicit loopback test harnesses may examine events in memory.
  // They never fall through to the HTTP collector, even when their callback fails.
  var live = publicPage(location);
  if (new URLSearchParams(location.search).has('noticePreview')) {
    window.WBTrack = {event:function(){},pageView:function(){}};
    return;
  }
  var isolated = !live && /^(?:127\.0\.0\.1|\[::1\]|(?:[a-z0-9-]+\.)*localhost)$/.test(location.hostname) &&
    typeof window.__wbTrackTestSink === "function" ? window.__wbTrackTestSink : null;
  if (!live && !isolated) {
    window.WBTrack = {event:function () {},pageView:function () {}};
    return;
  }

  var VID_KEY = "wb_vid";
  var currentPage = null; // 当前页（index 壳随 switchPage 包装更新，自定义事件跟随所在页签）
  var preview = false;

  // ---- vid：localStorage 临时访客牌 ----
  function getVid() {
    try {
      var vid = localStorage.getItem(VID_KEY);
      if (!vid) {
        if (window.crypto && typeof window.crypto.randomUUID === "function") {
          vid = window.crypto.randomUUID();
        } else {
          // 降级：时间戳+随机数拼接（老浏览器无 randomUUID）
          vid = "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        }
        localStorage.setItem(VID_KEY, vid);
      }
      return vid;
    } catch (e) {
      return null; // localStorage 不可用（隐私模式等）→ 本轮不带 vid
    }
  }

  // ---- page 推导：按外壳 pathname ----
  function derivePage() {
    var p = location.pathname || "";
    if (p.startsWith("/library/terms/")) return "index:terms";
    if (p.startsWith("/guides/")) return "index:guides";
    if (p === "/library/loot/" || p === "/library/sets/") return "index:lootdrop";
    if (p === "/library/collection/" || p.startsWith("/collection/")) return "index:collection";
    if (p === "/library/trading-post/" || p.startsWith("/trading-post/")) return "index:trading-post";
    if (p.startsWith("/blue-news/")) return "index:blue-news";
    if (p.indexOf("decor.html") !== -1) return "decor";
    if (p.indexOf("data.html") !== -1) return "data";
    // 主壳首条 PV 随 switchPage 上报。路由生效前的缺省页与主站入口一致。
    var h = location.hash || "";
    if (/^#\/house\/decor\/item\/\d+\/?$/.test(h) || (!h && p === "/housing-decor")) return "index:decor";
    var m = h.match(/^#\/house\/(decor|plan|community)$/);
    if (m) return "index:" + (m[1] === "plan" ? "decor-plan" : m[1]);
    m = h.match(/^#\/team\/([a-z-]+)$/);
    if (m) return "index:" + m[1];
    if (h === "#/lootdrop") return "index:lootdrop";
    if (h === "#/updates" || h === "#/changelog") return "index:changelog";
    if (/^#\/rankings(?:\/|$)/.test(h) || (!h && p === "/rankings")) return "index:rankings";
    if (h === "#/home") return "index:home";
    if (h === "#/team" || h === "#/team/") return "index:team-guide";
    return "index:home";
  }

  // ---- ref_dom：referrer 只取域（hostname），空 = 直接访问 → null ----
  function getRefDom() {
    try {
      if (!document.referrer) return null;
      return sourceDomain(new URL(document.referrer).hostname);
    } catch (e) {
      return null;
    }
  }

  // ---- 发送：sendBeacon 优先，fetch keepalive 兜底，全程静默 ----
  function send(payload) {
    // Reuse the sole collector. A fixed marker gives the short trial a separate
    // rate budget before the request body is read. The server checks the event.
    var endpoint = /^visit_/.test(payload.event) ? "/api/track?quality=1" : "/api/track";
    var body;
    try {
      body = JSON.stringify(payload);
      if (isolated) {
        Promise.resolve(isolated(JSON.parse(body))).catch(function () {});
        return;
      }
      if (!publicPage(location)) return;
    } catch (e) {
      return;
    }
    try {
      if (navigator.sendBeacon) {
        var ok = navigator.sendBeacon(
          endpoint,
          new Blob([body], { type: "application/json" })
        );
        if (ok) return;
      }
    } catch (e) { /* 落入 fetch 兜底 */ }
    try {
      fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        keepalive: true,
      }).catch(function () { /* 静默 */ });
    } catch (e) { /* 静默 */ }
  }

  // REQ-216. An observation is independent of page_view. Its strongest signal
  // advances at most twice, regardless of scrolling frequency or repeated taps.
  var stopVisit, earlyHome=false, windowRequest, windowUntil=0;
  // BUG-218. A fresh document can confirm the trial before another network
  // round trip. Missing or stripped headers fall back to the existing API.
  function navigationWindow() {
    try {
      if (performance.now()>=60000) return;
      const metrics=performance.getEntriesByType('navigation')[0]?.serverTiming;
      const value=metrics?.find(entry=>entry.name==='wbvisit')?.description;
      if (value==='off') return null;
      if (!/^\d{13}:\d{13}$/.test(value)) return;
      const [start,end]=value.split(':').map(Number);
      if (end-start===604800000) return {start,end};
    } catch { /* Older browsers may not expose navigation timings. */ }
  }
  function trialWindow() {
    const initial=navigationWindow();
    if (initial!==undefined) return Promise.resolve(initial);
    if (isolated) return Promise.resolve(window.__wbTrackTestWindow);
    if (!windowRequest || Date.now()>=windowUntil) {
      windowUntil=Date.now()+60000;
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),6000);
      windowRequest=fetch('/api/track/window',{
        credentials:'omit',referrerPolicy:'no-referrer',priority:'low',signal:controller.signal
      }).then(r=>r.ok ? r.json() : null).catch(()=>null).finally(()=>clearTimeout(timeout));
    }
    return windowRequest;
  }

  function visibleContent(page) {
    if (document.visibilityState!=='visible' || document.prerendering) return false;
    if (document.getElementById('authOverlay')?.getClientRects().length) return false;
    const selector={
      'index:blue-news':'main article[data-item], main .bn-detail .bn-text',
      'index:home':'#page-home.active .home-hero-title',
      'index:terms':'main .wt-grid,main .wt-book',
      'index:guides':'main .browse,main article.post,main .editor',
      'index:decor':'#page-decor.active .dh-card',
      'index:lootdrop':'#page-lootdrop.active .dp-explorer, #page-lootdrop.active .dp-card',
      'index:collection':'#library:not([hidden]) #raid',
      'index:trading-post':'#catalog:not([hidden]) #shopProducts:not([hidden]) #items .good, #catalog:not([hidden]) #shopPhase:not([hidden]), #detail:not([hidden]) .showcase',
      'index:font-manager':'main','index:raid-planner':'main','index:trial':'main'
    }[page] || '#page-'+page.slice(6)+'.active';
    const el=document.querySelector(selector);
    return !!(el && el.getClientRects().length && el.textContent.trim() &&
      !el.closest('[hidden],[aria-hidden="true"]') && getComputedStyle(el).visibility==='visible');
  }

  function homeEntry() {
    return (location.pathname==='/' || location.pathname==='/index.html') &&
      (!location.hash || location.hash==='#/home') &&
      [...new URLSearchParams(location.search).keys()].every(k=>k==='from'||k.startsWith('utm_'));
  }

  function observeVisit(page, early=false) {
    if (stopVisit) stopVisit();
    if (!visitPage(page) || preview || window.top!==window || (isolated ? !window.__wbTrackTestWindow :
      (navigator.webdriver || automated(navigator.userAgent)))) return false;
    const request=trialWindow();
    let ended=false, timer, frame, readTimer, checkTimer, watcher;
    let config, opened=0, acted=0, entered=null, elapsed=0, read=false, inputUntil=0;
    const control=new AbortController();
    const cancel=stopVisit=()=>{
      if (ended) return;
      ended=true;
      control.abort();
      clearTimeout(timer); clearTimeout(readTimer); clearTimeout(checkTimer);
      if (frame) cancelAnimationFrame(frame);
      if (watcher) watcher.disconnect();
    };
    // A slow config response can arrive after a click or an SPA transition.
    // Keep only local timestamps until confirmed, and never reattribute to the new route.
    function track(event, at) {
      if (!config || !at || at<config.start || at>=config.end || Date.now()>=config.end) return;
      const vid=getVid();
      if (vid) send({event,page,uid:window.__wbUid||null,vid,ref_dom:null,props:{}});
    }
    const visible=()=>!ended && !preview && (currentPage===page || (early && !currentPage)) &&
      (!early || homeEntry()) && (!config || (Date.now()>=config.start && Date.now()<config.end)) &&
      visibleContent(page);
    const options={capture:true,passive:true,signal:control.signal};
    function refresh() {
      clearTimeout(readTimer);
      const now=performance.now();
      if (entered!==null) elapsed+=Math.max(0,now-entered);
      entered=null;
      if (!visible()) return;
      if (!opened) {
        opened=Date.now();
        track('visit_foreground',opened);
      }
      if (config) {
        watcher.disconnect();
        clearTimeout(checkTimer);
      }
      if (read) return;
      if (config && elapsed>=10000) {
        read=true;
        track('visit_read',Date.now());
      } else {
        entered=now;
        if (config) readTimer=setTimeout(refresh,Math.ceil(10000-elapsed));
      }
    }
    function action() {
      if (!visible()) return;
      if (!opened) refresh();
      acted=Date.now();
      if (config) {
        track('visit_action',acted);
        cancel();
      }
    }
    function input(e) {
      if (!e.isTrusted || document.visibilityState!=='visible') return;
      if (e.type==='click') {
        if (e.composedPath().some(el=>el.matches?.('a[href],summary,button:enabled,[role="button"]:not([aria-disabled="true"]),[role="tab"],input[type="checkbox"]:enabled,input[type="radio"]:enabled'))) action();
      } else if (e.type==='input' || e.type==='change') {
        if (e.target?.matches?.('input,textarea,select,[contenteditable="true"]')) action();
      } else if (e.type==='scroll') {
        if (inputUntil>performance.now()) action();
      } else if (e.type!=='keydown' || ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','PageUp','PageDown','Home','End',' '].includes(e.key)) {
        if (!e.ctrlKey && !e.altKey && !e.metaKey) inputUntil=performance.now()+650;
      }
    }
    for(const name of ['click','change','input','wheel','touchmove','keydown','scroll'])
      window.addEventListener(name,input,options);
    document.addEventListener('visibilitychange',refresh,options);
    function ready() {
      if (ended || frame || (opened && !config)) return;
      frame=requestAnimationFrame(()=>{ frame=0; refresh(); });
    }
    // Empty shells and failed requests wait for an actual content render.
    watcher=new MutationObserver(ready);
    watcher.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
    const overlay=document.getElementById('authOverlay');
    if(overlay) watcher.observe(overlay,{attributes:true,attributeFilter:['style','class']});
    checkTimer=setTimeout(()=>watcher.disconnect(),30000);
    ready();
    function begin(next) {
      const now=Date.now();
      if (!next || !Number.isFinite(next.start) || !Number.isFinite(next.end) ||
          next.end-next.start!==604800000 || now>=next.end) return cancel();
      config=next;
      if (opened && opened<next.start) {
        opened=0;
        elapsed=0;
        entered=null;
      }
      if (now<next.start) {
        if (!ended) timer=setTimeout(()=>begin(next),Math.min(2147483647,next.start-now));
        return;
      }
      if (acted>=next.start && !opened) opened=acted;
      track('visit_foreground',opened);
      if (acted>=next.start) {
        track('visit_action',acted);
        return cancel();
      }
      if (ended) return;
      timer=setTimeout(cancel,next.end-now);
      ready();
    }
    request.then(begin).catch(cancel);
    return true;
  }

  function reportPageView(pageKey, props) {
    try {
      if (document.prerendering) {
        document.addEventListener("prerenderingchange", function () { reportPageView(pageKey, props); }, {once:true});
        return;
      }
      currentPage = pageKey || currentPage || derivePage();
      preview = previewEvent(currentPage, "page_view", props);
      const reuseHome=earlyHome && currentPage==='index:home' && !preview && homeEntry();
      earlyHome=false;
      if (stopVisit && !reuseHome) stopVisit();
      if (preview) return;
      if (currentPage === "index:guides") props = {}; // 只保留下方白名单推广渠道。
      var params = new URLSearchParams(location.search);
      var source = params.get('utm_source') || params.get('from');
      if (['nga', 'qq', 'wechat', 'bilibili'].includes(source)) {
        props = Object.assign({}, props, {utm_source: source});
      }
      send({
        event: "page_view",
        page: currentPage,
        uid: window.__wbUid || null, // 登录用户 id（app.js 授权两行写入）
        vid: getVid(),
        ref_dom: getRefDom(),
        props: props || {},
      });
      if (!reuseHome) observeVisit(currentPage);
    } catch (e) { /* 静默兜底：埋点永不得影响业务 */ }
  }

  // ---- index 壳页签 PV：包装 window.switchPage，原函数执行后上报 index:<key> ----
  function wrapSwitchPage() {
    try {
      if (typeof window.switchPage !== "function") return; // 非 index 壳 / 函数不存在不炸
      if (window.switchPage.__wbTrackWrapped) return; // 幂等防重复包装
      var orig = window.switchPage;
      var wrapped = function (pageName) {
        var ret = orig.apply(this, arguments);
        try {
          if (typeof pageName === "string" && pageName && !["analytics","resources","site-admin"].includes(pageName)) {
            reportPageView("index:" + pageName);
          } else {
            earlyHome=false;
            if (stopVisit) stopVisit();
          }
        } catch (e) { /* 静默 */ }
        return ret;
      };
      wrapped.__wbTrackWrapped = true;
      window.switchPage = wrapped;
    } catch (e) { /* 静默 */ }
  }

  function boot() {
    wrapSwitchPage();
    var p = derivePage();
    // 深链可能在统计脚本前就已完成路由。只补内容实际就绪、未被包装器捕获的首条浏览。
    if (!currentPage && (p === "index:lootdrop" || p === "index:decor") &&
        document.getElementById?.("mainContent")?.dataset?.page === p.slice(6)) {
      reportPageView(p);
    }
    // 任务书 #59 WP3（同上授权勘定）：index 壳不发 boot 缺省 PV——WP1 起落地必经 iaApplyRoute→switchPage，
    // 由包装器按实际落地页签上报（#/home 首条即 index:home，不再虚报 index:dashboard）；
    // decor/data 壳（含 WP3 重定向壳）无 switchPage，维持 boot 自动 PV（旧口径 decor/data 不断）
    var entry = document.getElementById?.('homeCollectionLink');
    if (entry) entry.addEventListener('click', function (e) {
      if (!e.defaultPrevented && entry.getAttribute('href') === '/library/collection/' &&
          (currentPage || derivePage()) === 'index:home') window.WBTrack?.event('collection_entry');
    });
    if (p === "decor" || p === "data" || p === "index:blue-news" || p === "index:terms") reportPageView();
  }

  // 首页的主程序可能晚于 DOM 就绪，必须等 switchPage 定义后再安装一次包装器。
  const ready = document.documentElement?.dataset?.wbReady;
  if (ready) {
    document.addEventListener(ready, boot, {once:true});
    // The real home shell and tools are interactive before app.js / switchPage.
    // Only the trial starts here. Preserve the original route-driven PV and clicks.
    function watchInitialHome() {
      try {
        if (!currentPage && homeEntry()) earlyHome=observeVisit('index:home',true);
      } catch {}
    }
    if (document.prerendering) document.addEventListener('prerenderingchange',watchInitialHome,{once:true});
    else watchInitialHome();
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  // ---- 对外 API：自定义事件（WP3 挂点时调用；服务端白名单外自动吞） ----
  window.WBTrack = {
    event: function (name, props) {
      try {
        var page = currentPage || derivePage();
        if (/^shop_admin_/.test(name)) {
          if (location.hash !== '#/admin/shop' || !window.MasterData?.isSuperadmin()) return;
          page = 'index:shop-admin';
        }
        if (/^update_admin_/.test(name)) {
          if (location.hash !== '#/admin/updates' || !window.MasterData?.isSuperadmin()) return;
          page = 'index:update-admin';
        }
        if (document.prerendering || preview || previewEvent(page, name, props)) return;
        if (name === 'tab_click') {
          props = navigationTarget(page, props);
          if (!props) return;
        }
        var scoped = guideAndTermAction(page, name);
        if (scoped === false) return;
        if (scoped) props = {};
        // 与接收端一致。先识别预览标记，再丢弃掉落和升级测算的全部参数。
        if (/^decor_fx_/.test(name)) {
          if (page !== "index:decor") return;
          props = {};
        }
        if (/^lootdrop_/.test(name)) {
          if (page !== "index:lootdrop") return;
          props = {};
        }
        send({
          event: name,
          page: page,
          uid: window.__wbUid || null,
          vid: getVid(),
          ref_dom: /^visit_/.test(name) ? null : getRefDom(),
          props: props || {},
        });
      } catch (e) { /* 静默 */ }
    },
    // 供页签切换等内部调用（WP1 由 switchPage 包装自动触发）
    pageView: reportPageView,
  };
})();
