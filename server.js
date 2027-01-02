"use strict";
const http = require("http");
const https = require("https");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = __dirname;
const bridge = process.env.WB_RELEASE_BRIDGE === '1';
const release = require('./lib/releaseBridge.cjs');
const previousAssets = release.previousAssets(ROOT);
const { publicConfig: authEmailConfig, tokenDeadline } = require('./lib/auth-email/config.cjs');
const { templateResponse } = require('./lib/auth-email/templates.cjs');
const {isResourceChunk}=require('./lib/resources/routes.cjs');
const {createPortalRoutes,isPortalImageUpload}=require('./lib/portal/routes.cjs');
const searchPages = require('./js/publicSearchPages.js');
const {libraryRoute} = require('./lib/library-routes.cjs');
const searchOrigin = 'https://wow.ddctl.com';
const publicSearchPaths = new Map(Object.entries(searchPages).map(([key, page]) => [page.path, key]));
const { createTokenMarket, MARKETS: tokenMarkets, HOURS: tokenHours } = require("./lib/wowToken.cjs");
const {createItemIcons, warmPublicItemIcons}=require('./lib/itemIcons.cjs');
const itemIcons=createItemIcons();
const { handleMythicPlanner } = require("./lib/mythicPlanner.cjs");
const { handleCnLeaderboards } = require("./lib/cnLeaderboards.cjs");
const { createReplayRoutes } = require('./lib/replay/routes.cjs');
// 任务书 #23 WP2：data.html 数据公示页（免登录公开页，与 index.html 同级放行）；
// 任务书 #51 WP2：decor.html 家宅图鉴公示页同级放行（免登录，anon 只读）
const PUBLIC_STATIC_FILES = new Set(["index.html","data.html","decor.html","guild-report.html","guild-recruitment.html","replay.html"].map(name => path.join(ROOT,name)));
const PUBLIC_STATIC_ROOTS = ["assets", "css", "js", "font-manager"].map(
  (dir) => `${path.join(ROOT, dir)}${path.sep}`
);

// ------------------------------------------------------------
// 静态文件边界：项目目录不是 Web 根目录。
// 只公开浏览器运行所需文件，其余文件默认不可达。
// ------------------------------------------------------------
function isPublicStaticFile(filePath) {
  if (PUBLIC_STATIC_FILES.has(filePath)) return true;
  return PUBLIC_STATIC_ROOTS.some((root) => filePath.startsWith(root));
}

// 读取项目根目录 .env 文件（手写解析，零依赖）。
// 已存在的系统环境变量优先，.env 只补缺。
function loadDotEnv() {
  if (process.env.WOW_BUTLER_SKIP_DOTENV === '1') return;
  try {
    const content = fs.readFileSync(path.join(ROOT, ".env"), "utf8");
    for (const line of content.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue; // 注释和空行自然不匹配
      let value = m[2];
      if (
        (value.startsWith("'") && value.endsWith("'")) ||
        (value.startsWith('"') && value.endsWith('"'))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[m[1]]) process.env[m[1]] = value;
    }
  } catch {
    // .env 不存在或不可读时静默跳过，由其他来源（系统环境变量 / Coze 平台）提供配置
  }
}
loadDotEnv();

// REQ-257. Local index of public leaderboard names, independent of site accounts.
let cnRoleDirectory = null;

// Keep quotes across releases, outside the checkout and the public static roots.
const tokenDataRoot = process.env.WB_TOKEN_HISTORY_DIR || path.join(
  process.env.WB_PORTAL_RESOURCE_ROOT || process.env.WB_RESOURCE_ROOT ||
    path.join(require('node:os').homedir(), '.wow-butler'), 'token-history');
const tokenMarket = createTokenMarket({ historyFile: path.join(tokenDataRoot, 'cn.json'), readOnly: bridge });

const PORT = parseInt(process.env.DEPLOY_RUN_PORT || "5000", 10);
const HOST = process.env.DEPLOY_RUN_HOST || "127.0.0.1";
const MAX_REQUEST_BODY_BYTES = 1024 * 1024;
const ALLOWED_CORS_ORIGINS = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || "https://ddctl.com")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

const MIME = {
  ".gz": "application/gzip",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
};

// Load Supabase env vars
let envLoaded = false;
function loadEnv() {
  if (envLoaded || (process.env.COZE_SUPABASE_URL && process.env.COZE_SUPABASE_ANON_KEY)) {
    envLoaded = true;
    return;
  }
  try {
    const pythonCode = `
import os, sys
try:
    from coze_workload_identity import Client
    client = Client()
    env_vars = client.get_project_env_vars()
    client.close()
    for ev in env_vars:
        print(f"{ev.key}={ev.value}")
except Exception as e:
    print(f"# Error: {e}", file=sys.stderr)
`;
    const output = execSync(`python3 -c '${pythonCode.replace(/'/g, "'\"'\"'")}'`, {
      encoding: "utf-8",
      timeout: 10000,
      stdio: ["pipe", "pipe", "pipe"],
    });
    for (const line of output.trim().split("\n")) {
      if (line.startsWith("#")) continue;
      const eqIndex = line.indexOf("=");
      if (eqIndex > 0) {
        const key = line.substring(0, eqIndex);
        let value = line.substring(eqIndex + 1);
        if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
          value = value.slice(1, -1);
        }
        if (!process.env[key]) process.env[key] = value;
      }
    }
    envLoaded = true;
  } catch {
    // silently fail
  }
}

function getSupabaseConfig() {
  loadEnv();
  return {
    url: process.env.COZE_SUPABASE_URL || process.env.SUPABASE_URL || "",
    anonKey: process.env.COZE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "",
  };
}

function getServiceRoleKey() {
  loadEnv();
  return process.env.COZE_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
}

function getSupabaseUrl() {
  loadEnv();
  return process.env.COZE_SUPABASE_URL || process.env.SUPABASE_URL || "";
}

// 任务书 #17 M1：转发专用连接池，keepAlive=false——每次请求全新 TCP 连接。
// 病根：Node 19+ 全局默认 agent 复用跨国旧连接，连接被链路悄悄掐死后靠 TCP 重传
// （RTO 约 15-18 秒）才恢复，EdgeOne 约 15 秒放弃返回 524，但写入最后实际落库（幽灵成功）。
const upstreamAgent = new https.Agent({ keepAlive: false });

// Verify JWT token with Supabase Auth
function verifyToken(accessToken, callback) {
  const supabaseUrl = getSupabaseUrl();
  const anonKey = process.env.COZE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || "";
  
  if (!accessToken) {
    callback(null);
    return;
  }

  const url = new URL(`${supabaseUrl}/auth/v1/user`);
  const options = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname,
    method: "GET",
    agent: upstreamAgent, // 任务书 #17 M1：全新连接，禁用全局复用池
    headers: {
      "apikey": anonKey,
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
  };

  // 任务书 #17 M2：done 标志，保证 callback 只被调用一次
  let done = false;
  const finish = (user) => {
    if (done) return;
    done = true;
    callback(user);
  };

  const req = https.request(options, (res) => {
    let data = "";
    res.on("data", (chunk) => { data += chunk; });
    res.on("end", () => {
      if (res.statusCode === 200) {
        try {
          finish(JSON.parse(data));
        } catch {
          finish(null);
        }
      } else {
        finish(null);
      }
    });
  });

  // 任务书 #17 M4：验证 6 秒超时，超时按验证失败处理（走原有 callback(null) → 401 路径）
  req.setTimeout(6000, () => {
    const err = new Error("verify token timeout");
    err.code = "ETIMEDOUT";
    req.destroy(err);
  });

  // 任务书 #24 WP2：连接阶段硬截止——req.setTimeout 只在 socket 连接建立后生效，
  // TCP connect + TLS 握手阶段无超时覆盖；从发起即计时 6s，到点 destroy socket（走统一超时处理）
  const hardTimer = setTimeout(() => {
    const err = new Error("verify token connect timeout");
    err.code = "ETIMEDOUT";
    req.destroy(err);
  }, 6000);
  const clearHard = () => clearTimeout(hardTimer);
  req.on("response", clearHard);
  req.on("error", clearHard);
  req.on("close", clearHard);

  req.on("error", () => finish(null));
  req.end();
}

// REQ-227：本人只读 RPC 保留已验真的调用者身份；表写仍由代理鉴权后使用服务身份。
function proxyToSupabase(method, supabasePath, headers, body, callback, verifiedUserToken = null) {
  if (verifiedUserToken && (method !== "POST" || supabasePath !== "/rest/v1/rpc/get_unread_notification_count")) {
    callback({ statusCode: 403, headers: {}, body: JSON.stringify({ message: "不允许转发调用者身份" }) });
    return;
  }
  const supabaseUrl = getSupabaseUrl();
  const apiKey = verifiedUserToken ? getSupabaseConfig().anonKey : getServiceRoleKey();
  const url = new URL(`${supabaseUrl}${supabasePath}`);

  const forwardHeaders = {
    "apikey": apiKey,
    "Authorization": `Bearer ${verifiedUserToken || apiKey}`,
    "Content-Type": headers["content-type"] || "application/json",
    "Prefer": headers["prefer"] || "return=representation",
  };

  // 任务书 #17 M3：显式 Content-Length，去掉 chunked 传输编码（跨国中间设备对 chunked 处理不可靠）
  if (body) {
    forwardHeaders["Content-Length"] = Buffer.byteLength(body);
  }

  // Forward query params are already in supabasePath

  const options = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname + url.search,
    method: method,
    headers: forwardHeaders,
    agent: upstreamAgent, // 任务书 #17 M1：全新连接，禁用全局复用池
  };

  // 任务书 #17 M2：done 标志，保证 callback 只被调用一次（响应完成后又触发 error 的场景）
  let done = false;
  const finish = (result) => {
    if (done) return;
    done = true;
    callback(result);
  };

  const req = https.request(options, (res) => {
    // Buffer chunks may split a UTF-8 character. Decode across chunk boundaries.
    res.setEncoding("utf8");
    let data = "";
    res.on("data", (chunk) => { data += chunk; });
    res.on("end", () => {
      finish({
        statusCode: res.statusCode,
        headers: res.headers,
        body: data,
      });
    });
  });

  // 任务书 #17 M2：上游 10 秒超时；Node 不会自动销毁，timeout 事件里必须 destroy
  req.setTimeout(10000, () => {
    const err = new Error("upstream timeout");
    err.code = "ETIMEDOUT";
    req.destroy(err);
  });

  // 任务书 #24 WP2：连接阶段（TCP connect + TLS 握手）硬截止 8s，从发起即计时——
  // req.setTimeout 只在连接建立后生效，连接阶段此前无超时覆盖（524 系列病的根）。
  // 到点 destroy socket 并标记 connectPhase，错误处理据此返回「上游连接超时，请重试」——
  // 连接阶段请求从未发出，重试安全（GET 幂等重试 1 次铁律不变；写操作禁重试铁律不变）。
  const hardTimer = setTimeout(() => {
    const err = new Error("upstream connect timeout");
    err.code = "ETIMEDOUT";
    err.connectPhase = true;
    req.destroy(err);
  }, 8000);
  const clearHard = () => clearTimeout(hardTimer);
  req.on("response", clearHard); // 已收到响应头 = 连接阶段结束，转由 req.setTimeout 覆盖在途阶段
  req.on("error", clearHard);
  req.on("close", clearHard);

  req.on("error", (err) => {
    const code = err && err.code;
    // 任务书 #17 M2：超时/ECONNRESET → 504 + 中文提示（errCode 供 supabaseRestGet 重试判定，M5）
    if (code === "ETIMEDOUT" || code === "ECONNRESET") {
      finish({
        statusCode: 504,
        headers: {},
        body: JSON.stringify({
          message: err && err.connectPhase
            ? "上游连接超时，请重试" // 任务书 #24 WP2：连接阶段硬截止，请求未发出，可安全重试
            : "数据库响应超时：本次写入结果未知，请先刷新列表确认，再决定是否重试",
        }),
        errCode: code,
      });
    } else {
      console.error("Supabase proxy error", { code, message: err && err.message });
      finish({
        statusCode: 500,
        headers: {},
        body: JSON.stringify({ message: "数据库服务暂时不可用，请稍后重试" }),
        errCode: code,
      });
    }
  });

  if (body) {
    req.write(body);
  }
  req.end();
}

// ------------------------------------------------------------
// 家宅保存一次最多八张已压缩图片（每张 175 KiB，再作 Base64 编码）。
// ------------------------------------------------------------
function requestBodyLimit(req) {
  if (isPortalImageUpload(req)) return 32 * 1024 * 1024;
  if (isResourceChunk(req)) return 4 * 1024 * 1024;
  if (req.method === 'POST' && req.url.split('?', 1)[0] === '/api/housing-builds/save-v2') {
    return 2 * 1024 * 1024;
  }
  return MAX_REQUEST_BODY_BYTES;
}

function readBody(req) {
  const limit = requestBodyLimit(req);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const failTooLarge = () => {
      if (settled) return;
      settled = true;
      req.removeListener("data", onData);
      req.resume();
      const error = new Error(`请求体超过 ${limit / (1024 * 1024)} MiB 限制`);
      error.statusCode = 413;
      reject(error);
    };
    const onData = (chunk) => {
      size += chunk.length;
      if (size > limit) return failTooLarge();
      chunks.push(chunk);
    };
    if (Number(req.headers["content-length"] || 0) > limit) {
      failTooLarge();
      return;
    }
    req.on("data", onData);
    req.on("end", () => {
      if (!settled) resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

function getCorsHeaders(req) {
  const origin = req.headers.origin || "";
  if (!origin || !ALLOWED_CORS_ORIGINS.has(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Prefer, Accept, X-Guild-Invite-Code, X-Guild-Invitation-Id",
    "Vary": "Origin",
  };
}

function isJsonRequest(req) {
  return /^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "");
}

// ------------------------------------------------------------
// REQ-141 全站埋点采集（任务书 #54 WP1）：POST /api/track 配套
// 事件白名单一处维护——扩名单只改此常量，并与 docs/开发规范.md 埋点纪律章事件表一一对应。
// 红线：明文 IP 永不落库（仅 ip_h 日盐 hash）；埋点静默兜底，恒 204。
// ------------------------------------------------------------
const trackPolicy = require('./js/track.js');
const TRACK_EVENTS = [
  "visit_foreground", "visit_read", "visit_action",
  "update_home_b", "update_home_a", "update_home_s", "update_home_persist", "update_home_a_persist", "update_home_open",
  "update_home_fold", "update_home_unfold", "update_home_all",
  "update_home_close", "update_highlights", "update_logs", "update_read",
  "update_related", "update_cta", "update_past", "update_version",
  "update_filter", "update_detail", "update_retry", "update_admin_save",
  "update_admin_publish", "update_admin_withdraw", "update_admin_schedule", "update_admin_cancel",
  "update_admin_delete", "update_admin_preview", "update_admin_try", "update_admin_error",
  "update_admin_copy", "update_admin_search", "update_admin_select", "update_admin_open",
  "update_admin_new", "update_admin_art", "update_admin_persist", "update_admin_pin", "update_admin_window",
  "article_share_open", "article_share_link", "article_share_copy", "article_share_poster",
  "article_share_download", "article_share_fallback", "article_share_error", "article_share_receive",
  "guide_job", "guide_spec", "guide_filter", "guide_search",
  "guide_empty", "guide_suggest",
  "guide_read", "guide_video", "guide_like", "guide_unlike", "guide_save",
  "guide_remove", "guide_folder", "guide_comment", "guide_uncomment", "guide_history",
  "guide_format", "guide_frame", "guide_card", "guide_outlink", "guide_parse",
  "guide_parse_fail", "guide_declare", "guide_invalid", "guide_create", "guide_draft",
  "guide_auto", "guide_restore", "guide_image", "guide_cover", "guide_insert",
  "guide_preview", "guide_submit", "guide_discard", "guide_discard_local", "guide_approve", "guide_reject",
  "guide_publish", "guide_revise", "guide_withdraw", "guide_reference", "guide_conflict",
  "guide_failure", "guide_composer", "guide_reading", "guide_drafts", "guide_review",
  "guide_post", "home_guides_entry", "home_guides_post", "home_guides_write",
  "terms_guide",
  "terms_class", "terms_spec", "terms_kind", "terms_hero", "terms_page",
  "decor_fx_ready", "decor_fx_play", "decor_fx_pause", "decor_fx_trigger", "decor_fx_failed",
  "terms_spell_peek", "terms_spell_link", "terms_talent_link",
  "home_tools_new_view", "home_tools_new_add", "home_tools_default_preview", "home_tools_personal_restore",
  "news_home_product", "news_home_ptr", "news_home_days", "news_home_reset", "news_home_all", "news_home_matches", "news_home_article", "news_home_empty", "news_home_error", "news_home_retry", "news_archive_product", "news_archive_source", "news_archive_stage", "news_archive_days", "news_archive_reset", "news_archive_page", "news_archive_empty", "home_tools_open", "home_tools_click", "home_tools_edit", "home_tools_save", "home_tools_reset", "home_news_expand", "home_news_collapse", "terms_search", "terms_resolve", "terms_card", "terms_detail", "terms_change", "terms_source", "terms_error",
  "page_view", "user_register", "guild_create", "guild_join", "attendance_save", "loot_assign", "wishlist_add", "smart_import",
  "decor_plan_add", "decor_plan_save", "decor_plan_export_text",
  "decor_plan_create", "decor_plan_switch", "decor_plan_export_image",
  "tab_click", "font_apply_success", "raid_roster_apply", "home_banner_click", "home_banner_visible", "blue_news_interaction",
  "raid_review_entry", "raid_review_loaded", "raid_review_fight", "raid_review_copy",
  "shop_admin_open", "shop_admin_refresh", "shop_admin_alert", "shop_admin_error",
  "shop_preview", "shop_provisional", "shop_official", "shop_previous",
  "shop_visible", "shop_entry", "shop_month", "shop_detail", "shop_model", "shop_demo",
  "shop_try", "shop_body", "shop_save", "shop_share", "shop_receive", "shop_import",
  "lootdrop_search", "lootdrop_empty", "lootdrop_season", "lootdrop_source",
  "lootdrop_instance", "lootdrop_filter", "lootdrop_sets", "lootdrop_detail",
  "lootdrop_copy", "lootdrop_difficulty", "lootdrop_level", "lootdrop_reward", "lootdrop_appearance",
  "lootdrop_df", "lootdrop_tww", "lootdrop_mid", "lootdrop_track", "lootdrop_stage",
  "lootdrop_stat_level", "lootdrop_history_level", "lootdrop_history_reward", "lootdrop_history_difficulty", "lootdrop_set_class",
  "lootdrop_set_spec", "lootdrop_set_piece", "lootdrop_set_origin", "lootdrop_set_return", "lootdrop_stat_retry",
  "lootdrop_upgrade_open", "lootdrop_upgrade_rank", "lootdrop_upgrade_target",
  "lootdrop_model", "lootdrop_model_color", "lootdrop_try_on", "lootdrop_body",
  "lootdrop_look_save", "lootdrop_look_share", "lootdrop_look_receive", "lootdrop_look_import",
  "lootdrop_slot_search", "lootdrop_slot_empty", "lootdrop_slot_pick", "lootdrop_model_fail", "lootdrop_try_fail",
  "library_entry", "library_collection", "library_terms", "library_drops", "library_sets", "library_shop",
  "decor_profession_filter", "decor_recipe_view", "decor_recipe_expand", "decor_recipe_failed",
  "decor_recent_view", "decor_recent_open", "decor_recent_item", "decor_recent_back",
  "collection_recent_view", "collection_recent_open", "collection_recent_item", "collection_recent_back",
  "keystone_by_name", "keystone_by_url", "keystone_realms_error", "keystone_realms_retry", "keystone_name_success",
  "home_keystone_view", "keystone_tab", "keystone_submit", "keystone_request_error",
  "keystone_one", "keystone_tenth", "keystone_recent", "keystone_forget", "keystone_forget_all",
  "keystone_search", "keystone_search_empty", "keystone_search_error", "keystone_pick", "keystone_armory_search",
  "keystone_search_filter", "keystone_search_page", "keystone_search_source",
  "keystone_season", "keystone_armory", "keystone_open", "keystone_cutoffs", "keystone_target", "keystone_profile",
  "keystone_realm_open", "keystone_realm_letter", "keystone_realm_pick",
  "keystone_error", "keystone_manual", "keystone_steady", "keystone_fast",
  "keystone_met", "keystone_limit", "keystone_unavailable",
  "home_keystone_click", "home_tools_keystone_click", "home_drops_click", "home_rankings_click", "collection_page_size", "collection_home",
  "collection_season", "collection_instance", "collection_page",
  "collection_entry", "collection_scope", "collection_filter", "collection_search",
  "collection_empty", "collection_item", "collection_dye", "collection_model",
  "collection_source", "collection_light", "collection_illusion", "collection_illusion_ready",
  "collection_illusion_switch", "collection_illusion_compare", "collection_illusion_pause", "collection_illusion_page",
  "collection_illusion_filter", "collection_slot_search", "collection_slot_empty", "collection_slot_pick",
  "collection_try", "collection_body", "collection_save", "collection_share",
  "collection_import", "collection_receive", "collection_outfit", "collection_retry",
  "collection_error",
  "calendar_open", "calendar_month",
  "calendar_season_banner", "calendar_season_panel", "calendar_season_source", "calendar_season_back", "calendar_season_plan",
  "wow_token_open", "wow_token_market", "wow_token_period", "wow_token_card_market", "wow_token_source"];
const TRACK_PAGE_RE = /^(decor|data|index:[a-z-]+)$/; // 任务书 #58-WP2-3：index 页签 key 放行连字符（修复 index:decor-plan PV 被吞）
const TRACK_MAX_BODY_BYTES = 8 * 1024;   // body >8KB → 204 吞掉
const TRACK_MAX_PROPS_BYTES = 2 * 1024;  // props 序列化 >2KB → 204 吞掉
const TRACK_RATE_LIMIT_PER_MIN = 60;     // 同 IP ≤60 次/分钟（滑动窗口）
const trackRateBuckets = new Map();      // ip -> 时间戳数组（进程内，零依赖）

// The endpoint is anonymous. These checks separate deployments, not users.
// A privacy-preserving browser may omit Origin and/or Referer on same-site POSTs.
function publicTrackRequest(headers) {
  const host = /^(?:wow\.ddctl\.com)(?::443)?$/i;
  if (!host.test(headers.host) ||
      (headers['x-forwarded-host'] && !host.test(headers['x-forwarded-host'])) ||
      (headers['x-forwarded-proto'] && headers['x-forwarded-proto'] !== 'https') ||
      (headers['sec-fetch-site'] && headers['sec-fetch-site'] !== 'same-origin') ||
      (headers.origin && headers.origin !== trackPolicy.publicOrigin)) return false;
  if (!headers.referer) return true;
  try {
    const url = new URL(headers.referer);
    return !url.searchParams.has('noticePreview') && trackPolicy.publicPage(url);
  }
  catch { return false; }
}


// REQ-216. One absolute start, shared by both release slots. Never infer it
// from process startup. An invalid or absent configuration disables the trial.
let visitorWindow=null, visitorRefresh=0;
function visitWindow(now=Date.now()) {
  if (now < visitorRefresh) return visitorWindow;
  visitorRefresh=now+60000;
  let value=process.env.WB_VISIT_TRIAL_START;
  if (!value) {
    try { value=JSON.parse(fs.readFileSync('/srv/wowbutler-managed/visit-trial.json','utf8')).start; }
    catch { value=''; }
  }
  const start=typeof value==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/.test(value)
    ? Date.parse(value) : NaN;
  visitorWindow=Number.isFinite(start) ? {start,end:start+7*86400000} : null;
  return visitorWindow;
}
function allowVisit(headers, body) {
  const trial=visitWindow(), now=Date.now();
  return trial && now>=trial.start && now<trial.end &&
    !trackPolicy.automated(headers['user-agent']) &&
    typeof body.vid==='string' && /^[a-zA-Z0-9-]{1,80}$/.test(body.vid);
}

function trackClientIp(req) {
  // 当前无反代直连；兼容将来反代场景取 x-forwarded-for 首段
  const xff = req.headers["x-forwarded-for"];
  if (xff) return String(xff).split(",")[0].trim();
  return req.socket.remoteAddress || "";
}

function trackRateLimited(ip) {
  const now = Date.now();
  const cutoff = now - 60000;
  let arr = trackRateBuckets.get(ip);
  if (!arr) { arr = []; trackRateBuckets.set(ip, arr); }
  while (arr.length && arr[0] <= cutoff) arr.shift();
  if (arr.length >= TRACK_RATE_LIMIT_PER_MIN) return true;
  arr.push(now);
  // 兜底清扫防 Map 无界增长（大量一次性 IP 场景）
  if (trackRateBuckets.size > 10000) {
    for (const [k, v] of trackRateBuckets) {
      if (!v.length || v[v.length - 1] <= cutoff) trackRateBuckets.delete(k);
    }
  }
  return false;
}

function trackIpHash(ip) {
  // 日盐：YYYYMMDD 每日轮换，跨日不可关联
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return crypto
    .createHash("sha256")
    .update(`${ip}|${ymd}|${process.env.TRACK_SALT || "wb-track"}`)
    .digest("hex");
}

// ------------------------------------------------------------
// REQ-141 访问统计看板（任务书 #55 WP1）：POST /api/analytics/summary 配套
// 查询权限取认证服务返回的网站角色，与前端和公会身份独立。
// ------------------------------------------------------------
const ANALYTICS_SUMMARY_MAX_BODY_BYTES = 8 * 1024; // body >8KB → 400
const ANALYTICS_SUMMARY_RATE_PER_MIN = 30;         // 同 uid ≤30 次/分钟（滑动窗口，与 track 限流桶分离）
const ANALYTICS_MAX_RANGE_MS = 92 * 24 * 60 * 60 * 1000; // 90 天保留 + 2 天余量
const ANALYTICS_GRAINS = ["hour", "day", "week", "month"];
const ANALYTICS_PAGE_RE = /^(all|index|decor|data|index:[a-z-]+)$/; // 任务书 #58-WP2-3：与 TRACK_PAGE_RE 同口径放行连字符（否则看板无法按 index:decor-plan 筛选）
const analyticsSummaryRateBuckets = new Map();     // uid -> 时间戳数组（进程内，零依赖）

function analyticsSummaryRateLimited(uid) {
  const now = Date.now();
  const cutoff = now - 60000;
  let arr = analyticsSummaryRateBuckets.get(uid);
  if (!arr) { arr = []; analyticsSummaryRateBuckets.set(uid, arr); }
  while (arr.length && arr[0] <= cutoff) arr.shift();
  if (arr.length >= ANALYTICS_SUMMARY_RATE_PER_MIN) return true;
  arr.push(now);
  // 兜底清扫防 Map 无界增长（与 trackRateLimited 同款）
  if (analyticsSummaryRateBuckets.size > 10000) {
    for (const [k, v] of analyticsSummaryRateBuckets) {
      if (!v.length || v[v.length - 1] <= cutoff) analyticsSummaryRateBuckets.delete(k);
    }
  }
  return false;
}

// 90 天滚动清理（server.js 版——侦察闸 3 定案：pg_cron 不启用，二选一不并装）
// 启动 10 分钟首跑、之后每 24h 一次 RPC analytics_purge_90d；异常 console.error 不崩进程。
const ANALYTICS_PURGE_FIRST_DELAY_MS = 10 * 60 * 1000;
const ANALYTICS_PURGE_INTERVAL_MS = 24 * 60 * 60 * 1000;

function runAnalyticsPurge() {
  try {
    proxyToSupabase(
      "POST",
      "/rest/v1/rpc/analytics_purge_90d",
      { "content-type": "application/json", "prefer": "return=representation" },
      "{}",
      (result) => {
        if (!result || result.statusCode >= 300) {
          console.error(
            "[analytics] 90 天滚动清理失败 status=" + (result && result.statusCode),
            result && String(result.body).slice(0, 200)
          );
          return;
        }
        console.log("[analytics] 90 天滚动清理完成，删除行数=" + String(result.body).trim());
      }
    );
  } catch (e) {
    console.error("[analytics] 90 天滚动清理异常（已吞，不影响进程）:", e);
  }
}

function scheduleAnalyticsPurge() {
  // unref：计时器不拖住事件循环（require server.js 的测试进程可自然退出）
  setTimeout(() => {
    runAnalyticsPurge();
    setInterval(runAnalyticsPurge, ANALYTICS_PURGE_INTERVAL_MS).unref();
  }, ANALYTICS_PURGE_FIRST_DELAY_MS).unref();
}

function authorizeRpcPayload(user, fnName, rawBody) {
  let payload;
  try {
    payload = JSON.parse(rawBody || "{}");
  } catch {
    return { ok: false, status: 400, message: "请求体不是有效 JSON" };
  }
  if (fnName === "get_unread_notification_count" && payload.p_user_id !== user.id) {
    return { ok: false, status: 403, message: "只能查询本人的未读通知" };
  }
  return { ok: true };
}

// ==================== SEC-001 代理层公会级鉴权 ====================
// 所有经 /api/db/rest/v1/* 的写操作以 service_role 执行（绕过 RLS），
// 因此必须在代理层完成 "用户 → 公会成员身份 → 角色" 三级校验。
// 规则映射见 tasks/任务书05 与 docs/开发规范.md 2.2。

// Promise 版 JWT 验证
function verifyTokenAsync(accessToken) {
  return new Promise((resolve) => verifyToken(accessToken, resolve));
}

// ==================== 任务书 #10 性能缓存 ====================
// 诊断结论：每次 HTTPS 往返 Supabase ≈700ms，写路径串行 3-5 次往返，
// JWT 验证与角色联查合计占一半以上且是重复查询，故加缓存；行归属联查不缓存。
//
// 缓存失效策略（安全优先于速度）：
// 1. JWT 缓存：按 token 缓存 60 秒。风险：用户登出/删号后最长 60 秒内旧 token
//    仍被认作"有效用户"，但公会级角色校验仍逐次生效，且 token 自身会过期，可接受。
// 2. 角色缓存：按 user+guild 缓存 120 秒。任何经本代理的 guild_members / guilds
//    写操作成功后立即清空全部角色缓存（见转发回调），因此权限变更经本代理即时生效；
//    直接改库的最晚 120 秒（TTL 上限）生效。
// 3. 行归属联查（resolveGuildIds / fetchRowById）不缓存——归属判断必须实时。
const JWT_CACHE_TTL = 60 * 1000;
const ROLE_CACHE_TTL = 120 * 1000;
const jwtCache = new Map(); // token → { user, exp }
const roleCache = new Map(); // `${userId}:${guildId}` → { role, exp }

function cacheSet(map, key, value) {
  if (map.size >= 5000) { // 防内存膨胀：先清过期，再淘汰最早项
    const now = Date.now();
    for (const [k, v] of map) { if (v.exp <= now) map.delete(k); }
    while (map.size >= 5000) map.delete(map.keys().next().value);
  }
  map.set(key, value);
}

function verifyTokenCached(accessToken) {
  const hit = jwtCache.get(accessToken);
  if (hit && hit.exp > Date.now()) return Promise.resolve(hit.user);
  return verifyTokenAsync(accessToken).then((user) => {
    const exp = tokenDeadline(accessToken);
    if (user && exp > Date.now()) cacheSet(jwtCache, accessToken, { user, exp });
    return user;
  });
}

async function getGuildRoleCached(guildId, userId) {
  const key = `${userId}:${guildId}`;
  const hit = roleCache.get(key);
  if (hit && hit.exp > Date.now()) return hit.role;
  const role = await getGuildRole(guildId, userId);
  cacheSet(roleCache, key, { role, exp: Date.now() + ROLE_CACHE_TTL });
  return role;
}

// service_role REST 查询（仅鉴权模块内部使用）
function supabaseRestGet(restPath, {countExact = false} = {}) {
  // 任务书 #17 M5：鉴权内部 GET 幂等，超时/ECONNRESET 允许重试 1 次
  // （M1 之后每次请求本来就是新连接，直接重发即可）。
  // POST/PATCH/DELETE 一律禁止自动重试——上游可能已落库，自动重试 = 制造重复数据。
  const attempt = (retried) =>
    new Promise((resolve) => {
      proxyToSupabase("GET", restPath, countExact ? {prefer:"count=exact"} : {}, null, (result) => {
        if (!retried && (result.errCode === "ETIMEDOUT" || result.errCode === "ECONNRESET")) {
          resolve(attempt(true));
          return;
        }
        let body = null;
        try { body = JSON.parse(result.body); } catch { body = null; }
        const reply = { status: result.statusCode, body };
        if (countExact) {
          const match = /\/(\d+)$/.exec(result.headers?.["content-range"] || "");
          if (match && Number.isSafeInteger(Number(match[1]))) reply.total = Number(match[1]);
        }
        resolve(reply);
      });
    });
  return attempt(false);
}

// 查询用户在指定公会的角色（owner/editor/viewer），非成员返回 null
async function getGuildRole(guildId, userId) {
  if (!isGuildUuid(guildId) || !isGuildUuid(userId)) return null;
  const { body } = await supabaseRestGet(
    `/rest/v1/guild_members?guild_id=eq.${guildId}&user_id=eq.${userId}&select=role&limit=1`
  );
  return Array.isArray(body) && body[0] ? body[0].role : null;
}

// Read the effective permission from the database for every protected operation. A role
// reassignment or switch change must take effect even for an already signed-in member.
async function hasGuildPermission(guild, user, permission) {
  if (!isGuildUuid(guild) || !isGuildUuid(user)) return false;
  const result = await supabaseRestWrite('POST','/rest/v1/rpc/req191_has_permission',{
    p_guild:guild, p_user:user, p_permission:permission
  });
  return result.status === 200 && result.body === true;
}

// 解析 query string 中的 eq. 过滤条件 → { 列名: [值, ...] }
function parseEqFilters(queryString) {
  const filters = Object.create(null);
  const qs = (queryString || "").replace(/^\?/, "");
  for (const pair of qs.split("&")) {
    if (!pair) continue;
    const eqIdx = pair.indexOf("=");
    if (eqIdx < 0) continue;
    const key = decodeURIComponent(pair.slice(0, eqIdx));
    const value = decodeURIComponent(pair.slice(eqIdx + 1));
    if (value.startsWith("eq.")) {
      if (!filters[key]) filters[key] = [];
      filters[key].push(value.slice(3));
    }
  }
  return filters;
}

function isGuildUuid(value) {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

async function joinAsViewer(row, headers) {
  const code = headers['x-guild-invite-code'] || null;
  const invitation = headers['x-guild-invitation-id'] || null;
  if (Boolean(code) === Boolean(invitation) || (code && (typeof code !== 'string' || code.length > 128)) ||
      (invitation && !isGuildUuid(invitation))) {
    return {status:403, body:{message:'请使用有效邀请码或本人收到的邀请'}};
  }
  const result = await supabaseRestWrite('POST','/rest/v1/rpc/req212_join_guild',{
    p_guild:row.guild_id, p_user:row.user_id, p_display_name:row.display_name || '', p_invite_code:code, p_invitation:invitation
  });
  if (result.status===200 && isGuildUuid(result.body)) {
    roleCache.clear();
    return {status:201, body:[{id:result.body, guild_id:row.guild_id, user_id:row.user_id, role:'viewer', display_name:row.display_name || ''}]};
  }
  if (result.body?.code==='42501') return {status:403,body:{message:'邀请码或邀请无效，请重新确认'}};
  if (result.body?.code==='23505') return {status:409,body:{code:'23505',message:'你已经是该公会成员'}};
  return {status:503,body:{message:'入会结果暂未确认，请刷新后再试'}};
}

// 把请求体规范化为行数组（POST 支持单对象或数组批量）
function parseBodyRows(rawBody) {
  if (!rawBody) return [];
  try {
    const parsed = JSON.parse(rawBody);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
}

// 解析本次写操作涉及的 guild_id 集合
// table: 目标表；filters: query 中的 eq 过滤；rows: 请求体行
async function resolveGuildIds(table, filters, rows) {
  const guildIds = new Set();
  const add = (v) => { if (v) guildIds.add(v); };

  // 1. 请求体 / query 直接携带 guild_id
  rows.forEach((r) => add(r && r.guild_id));
  (filters.guild_id || []).forEach(add);

  // Resolve the stored record independently of any submitted guild_id and check referenced
  // characters/activities in batches. A stale or missing reference cannot authorize a write.
  async function collect(target, ids, viaActivity = false) {
    const values = [...new Set(ids.filter(value => value != null))];
    for (let start = 0; start < values.length; start += 80) {
      const chunk = values.slice(start, start + 80);
      const select = viaActivity ? 'id,activities!inner(guild_id)' : 'id,guild_id';
      const {status,body} = await supabaseRestGet(`/rest/v1/${target}?id=in.(${chunk.join(',')})&select=${select}`);
      if (status !== 200 || !Array.isArray(body) || body.length !== chunk.length) return false;
      for (const row of body) {
        const guild = viaActivity ? row.activities?.guild_id : row.guild_id;
        if (!isGuildUuid(guild)) return false;
        add(guild);
      }
    }
    return true;
  }
  const refs = field => [...(filters[field] || []), ...rows.map(row => row?.[field])];
  if (!await collect(table, filters.id || [], table === 'activity_attendance')) return new Set();
  if (table === 'activity_attendance' && !await collect('activities',refs('activity_id'))) return new Set();
  if (['activity_attendance','wishlists','claim_requests'].includes(table) && !await collect('raid_members',refs('member_id'))) return new Set();
  if (table === 'loot_records' && (!await collect('raid_members',refs('character_id')) ||
      !await collect('activities',refs('allocation_activity_id')))) return new Set();

  return guildIds;
}

// 按 id 查询单行（用于归属判断）
async function fetchRowById(table, id, select) {
  const { status,body } = await supabaseRestGet(`/rest/v1/${table}?id=eq.${encodeURIComponent(id)}&select=${select}&limit=1`);
  if (status !== 200 || !Array.isArray(body)) throw new Error('无法核实记录归属');
  return body[0] || null;
}

// 鉴权主函数：返回 { ok, status, message }
const guildWritePermissions = Object.freeze({
  raid_members:'assign-claim', claim_requests:'assign-claim', deleted_raid_members:'assign-claim',
  activities:'attendance', activity_attendance:'attendance', loot_records:'allocate', wishlists:'wishlist'
});
async function authorizeProxyRequest(user, table, method, queryString, rawBody) {
  const uid = user.id;
  const deny = (message) => ({ ok: false, status: 403, message });
  const badRequest = (message) => ({ ok: false, status: 400, message });
  const filters = parseEqFilters(queryString);
  const rows = parseBodyRows(rawBody);
  const isGuildData = Object.hasOwn(guildWritePermissions,table);
  if (isGuildData || table === 'guild_members' || table === 'guilds') {
    const fields = ['id','guild_id','member_id','character_id','activity_id','allocation_activity_id'];
    if (method !== 'GET' && [...new URLSearchParams(queryString)].some(([column,value]) =>
      !/^[a-z_]+$/.test(column) || !value.startsWith('eq.') || ['select','columns','on_conflict','or','and'].includes(column))) {
      return badRequest('请使用记录本身的精确过滤条件');
    }
    for (const field of fields) {
      if ([...(filters[field] || []),...rows.map(row => row?.[field])].some(value => value != null && !isGuildUuid(value))) {
        return badRequest('记录编号无效');
      }
    }
  }

  if (['housing_builds', 'housing_build_gallery', 'housing_build_images'].includes(table)) return deny('家宅作品请使用专用入口');
  if (table.startsWith('housing_community_') || ['housing_build_reactions','housing_build_comments','housing_build_community_totals'].includes(table)) return deny('社区互动请使用专用入口');

  if (['guild_people','guild_person_attendance'].includes(table) ||
      table==='raid_members'&&rows.some(r=>r&&Object.prototype.hasOwnProperty.call(r,'person_id')) ||
      table==='activities'&&rows.some(r=>r&&Object.prototype.hasOwnProperty.call(r,'attendance_mode'))) {
    return deny('团员关联与考勤口径请使用专用入口');
  }

  if ((method === "POST" || method === "PATCH") && rows.length === 0) {
    return badRequest("新增或修改必须提供有效的 JSON 数据");
  }
  if ((method === "PATCH" || method === "DELETE") && Object.keys(filters).length === 0) {
    return badRequest("修改或删除必须提供精确过滤条件");
  }

  // ---- GET：仅放行 guilds（邀请码/按 id 查找公会的唯一代理读场景），且必须带精确过滤，防止全表遍历 ----
  if (method === "GET") {
    if (table === "guilds") {
      const params = new URLSearchParams(queryString);
      const matches = [...params].filter(([key]) => key === 'invite_code' || key === 'id');
      if (matches.length !== 1 || !matches[0][1].startsWith('eq.') ||
          [...params.keys()].some(key => !['id','invite_code','select','limit'].includes(key))) return deny("请提供一个完整的邀请码或公会 ID");
      const [key, expression] = matches[0];
      const value = expression.slice(3);
      if (!value || value.length > 128 || key === 'id' && !isGuildUuid(value)) return deny("公会编号或邀请码无效");
      // 加入前只读出匹配的编号。客户端提供的投影及关联参数均不转发。
      return {ok:true, queryString:'?' + new URLSearchParams({[key]:'eq.'+value, select:'id', limit:'1'})};
    }
    return deny("该表不允许通过代理读取");
  }

  // ---- guilds ----
  if (table === "guilds") {
    if (method === "POST") {
      if (rows.some((row) => !row || row.owner_id !== uid)) {
        return deny("只能以当前账号创建公会");
      }
      return { ok: true };
    }
    // PATCH/DELETE：资料和认领设置独立授权，其他设置由会长维护。
    // 任务书 #70：wcl_* 绑定字段只走 /api/wcl/bind-*、/api/wcl/unbind-guild 专用端点
    // （服务端核实 WCL 公会名、统一中文报错、token 密文不落明文），通用代理一律拦截
    if (method === "PATCH" && rows.some((row) => row && Object.keys(row).some((k) => k.startsWith("wcl_")))) {
      return deny("WCL 绑定字段仅可通过 WCL 专用端点修改");
    }
    const ids = filters.id || [];
    if (ids.length === 0) return badRequest("修改或删除公会必须提供公会 ID");
    for (const guildId of ids) {
      const fields = rows.flatMap(row => Object.keys(row || {}));
      const profilePermissions = {
        description:'settings', loot_rule_type:'settings', loot_rule_text:'settings',
        show_claimer_label:'settings', claim_mode:'claim-mode'
      };
      if (method === 'PATCH' && fields.every(key => Object.hasOwn(profilePermissions,key))) {
        for (const permission of new Set(fields.map(key => profilePermissions[key]))) {
          if (!await hasGuildPermission(guildId,uid,permission)) return deny('缺少相应的公会资料编辑权限');
        }
      } else if (await getGuildRole(guildId,uid) !== 'owner') return deny("仅公会会长可以修改或删除公会");
    }
    return { ok: true };
  }

  // ---- guild_members ----
  if (table === "guild_members") {
    if (method === "POST") {
      if (rows.length !== 1 || queryString) return deny("请逐一加入公会");
      for (const row of rows) {
        if (!row || row.user_id !== uid || !isGuildUuid(row.guild_id) ||
            Object.keys(row).some(key => !['guild_id','user_id','role','display_name'].includes(key))) return deny("只能将自己的账号加入公会");
        if (row.role === "owner") {
          // 防自我提权：owner 行仅允许建在本人拥有的公会
          const guild = await fetchRowById("guilds", row.guild_id, "owner_id");
          if (!guild || guild.owner_id !== uid) return deny("无权在该公会设置会长角色");
        } else if (row.role !== "viewer" && row.role !== "editor") {
          return deny("非法的成员角色");
        } else if (row.role === "editor") {
          return deny("加入公会时不能以编辑身份加入");
        } else {
          return {ok:true, joinAsViewer:row};
        }
      }
      return { ok: true };
    }
    // PATCH/DELETE：解析目标行
    const ids = filters.id || [];
    if (ids.length === 0) return badRequest("修改或删除公会成员必须提供成员关系 ID");
    if (method === "PATCH" && rows.some(row => !row || Object.keys(row).some(key => key !== 'display_name'))) {
      return deny("请使用角色管理入口分配公会身份");
    }
    for (const rowId of ids) {
      const row = await fetchRowById("guild_members", rowId, "guild_id,user_id,role");
      if (!row) continue; // 目标不存在，no-op 放行
      if (method === "PATCH") {
        // 任务书 #22 WP3-④：本人改名同步公会快照 窄例外——单行（filters.id 与 body 均单条）
        // + body 字段 ⊆ {display_name} + 目标行 user_id=本人；不满足落原有分支（owner 角色变更等逻辑一字不动）。
        const onlyDisplayName =
          ids.length === 1 && rows.length === 1 && rows[0] &&
          "display_name" in rows[0] &&
          Object.keys(rows[0]).every((k) => k === "display_name");
        if (!(onlyDisplayName && row.user_id === uid)) {
          const role = await getGuildRole(row.guild_id, uid);
          if (role !== "owner") return deny("仅公会会长可以修改其他成员的显示名");
        }
      } else if (method === "DELETE") {
        if (row.role === 'owner') return deny('请先完成会长交接');
        if (row.user_id === uid) continue;
        if (!await hasGuildPermission(row.guild_id,uid,'remove')) return deny('缺少移出公会成员权限');
      }
    }
    return { ok: true };
  }

  // ---- notifications ----
  if (table === "notifications") {
    if (method === "POST") {
      if (queryString) return deny("通知创建参数无效");
      // 入/退会通知等：调用者必须是目标公会成员
      for (const row of rows) {
        if (!row || !row.guild_id) return deny("通知缺少目标公会");
        if (!isGuildUuid(row.guild_id)) return deny("通知公会无效");
        const role = row.type === 'guild_invite'
          ? (await supabaseRestGet('/rest/v1/guild_members?select=role&guild_id=eq.'+row.guild_id+'&user_id=eq.'+uid+'&limit=1')).body?.[0]?.role
          : await getGuildRoleCached(row.guild_id, uid);
        if (!role) return deny("无权向该公会成员发送通知");
      }
      return { ok: true };
    }
    // PATCH/DELETE：仅限本人通知
    if (!filters.user_id && !filters.id) {
      return badRequest("修改或删除通知必须提供通知 ID 或用户 ID");
    }
    if (filters.user_id && filters.user_id.some((v) => v !== uid)) return deny("只能操作本人的通知");
    for (const rowId of filters.id || []) {
      const row = await fetchRowById("notifications", rowId, "user_id");
      if (row && row.user_id !== uid) return deny("只能操作本人的通知");
    }
    if (method === "PATCH") {
      for (const row of rows) {
        if (!row || row.is_read !== true || Object.keys(row).some(key => key !== 'is_read')) return deny("仅可将本人的通知标为已读");
      }
    }
    return { ok: true };
  }

  // ---- user_profiles / user_characters：仅限本人 ----
  if (table === "user_profiles" || table === "user_characters") {
    // REQ186: manual character edits use RLS + DB trigger; WCL identities only dedicated routes.
    // Generic service-role proxy must never bypass verified-field protection.
    if (table === 'user_characters' && ['POST','PATCH','PUT'].includes(method)) return deny('个人角色请使用专用入口保存');
    if ((method === "PATCH" || method === "DELETE") && !filters.user_id && !filters.id) {
      return badRequest("修改或删除用户数据必须提供记录 ID 或用户 ID");
    }
    if (filters.user_id && filters.user_id.some((v) => v !== uid)) return deny("只能操作本人的数据");
    for (const row of rows) {
      if (row && row.user_id && row.user_id !== uid) return deny("只能操作本人的数据");
    }
    for (const rowId of filters.id || []) {
      const row = await fetchRowById(table, rowId, "user_id");
      if (row && row.user_id !== uid) return deny("只能操作本人的数据");
    }
    return { ok: true };
  }

  // ---- 主数据表（任务书 #14 V2.2）：全登录用户可读，仅产品超管（app_metadata.role='superadmin'）可写 ----
  // 决策 #1（运营拍板）：全产品共用一套字典，所有公会只读，仅超管维护。
  // 正常读取前端直连 Supabase（RLS select 放行），代理读仅兜底；写必须超管。
  // dungeon_loot（任务书 #23 WP1）：与既有 9 表同一分支模式，仅加入白名单，不改分支逻辑
  // tier_set_pieces（任务书 #65 WP2，sql/37）：套装件表同一分支模式——读公开（RLS select true），写仅超管走本分支
  const MASTER_TABLES = ["game_patches", "game_seasons", "game_raids", "game_bosses", "boss_loot", "dungeon_loot", "tier_sets", "game_dungeons", "game_classes", "game_specs", "tier_set_pieces"];
  if (MASTER_TABLES.includes(table)) {
    if (method === "GET") return { ok: true };
    const appRole = user.app_metadata && user.app_metadata.role;
    if (appRole !== "superadmin") return deny("仅产品超管可以维护游戏字典");
    return { ok: true };
  }

  // ---- 任务书 #19 WP1：viewer 自助认领/解绑 窄例外 ----
  // 仅 raid_members PATCH 且请求体字段集合 ⊆ {user_id} 时进入；这是"开口"不是"改规则"——
  // 不满足放行条件时不直接 403，落入下方通用分支（owner/editor 的改派/编辑原样保留，viewer 自然被 403）。
  // 放行条件（任一）：
  //   认领：user_id 改为当前用户本人 且 目标行未被认领（防抢）；
  //   解绑：user_id 清空 且 目标行当前认领人是本人（只能解自己的）。
  // 任务书 #21 WP2：认领放行前多读一行 guilds.claim_mode——
  //   free 走现状；assign 拒绝；approval 不直写 raid_members（转 claim_requests 申请通道）。
  //   解绑自己已认领的角色不受模式限制。claim_mode 列未迁移时按 free（不改变现状）。
  if (table === "raid_members" && method === "PATCH") {
    const claimIds = filters.id || [];
    const onlyUserIdField =
      rows.length > 0 &&
      rows.every((r) => r && "user_id" in r && Object.keys(r).every((k) => k === "user_id"));
    if (claimIds.length === 1 && onlyUserIdField) {
      const target = await fetchRowById("raid_members", claimIds[0], "user_id,guild_id");
      if (target) {
        const newVal = rows[0].user_id;
        const isSelfClaim = newVal === uid && target.user_id === null;
        const isSelfUnclaim = newVal === null && target.user_id === uid;
        if (isSelfUnclaim) return { ok: true };
        if (isSelfClaim) {
          const g = await fetchRowById("guilds", target.guild_id, "claim_mode");
          const mode = (g && g.claim_mode) || "free";
          if (mode === "free" && await hasGuildPermission(target.guild_id,uid,'claim')) return { ok: true };
          // 任务书 #21-补丁 A：approval/assign 拒绝「认领形态」前先解析角色（复用 getGuildRoleCached）——
          // owner/editor 的管理权不被窄例外短路：不落拒绝，放行落入下方通用业务分支（通用分支再校验一次，双保险）；
          // viewer/非成员维持现状拒绝（文案不变）。
          const isManager = await hasGuildPermission(target.guild_id,uid,'assign-claim');
          if (!isManager) {
            if (mode === "assign") return deny("本公会由管理者统一分配认领");
            return deny("本公会认领需审核，请提交认领申请");
          }
        }
      }
    }
  }

  // ---- 任务书 #21 WP2：approval 模式认领申请 窄例外 ----
  // viewer 可 INSERT claim_requests，全部满足才放行，不满足落通用分支（owner/editor 权力原样）：
  //   单行；请求体字段 ⊆ {guild_id, member_id, user_id} 且三字段齐全；user_id=本人；
  //   目标成员属于该公会且当前未认领；所在公会 claim_mode='approval'。
  if (table === "claim_requests" && method === "POST") {
    const applyKeys = ["guild_id", "member_id", "user_id"];
    const isApplyShape =
      rows.length === 1 && rows[0] &&
      applyKeys.every((k) => rows[0][k]) &&
      Object.keys(rows[0]).every((k) => applyKeys.includes(k));
    if (isApplyShape && rows[0].user_id === uid) {
      const member = await fetchRowById("raid_members", rows[0].member_id, "guild_id,user_id");
      if (member && member.guild_id === rows[0].guild_id && member.user_id === null) {
        const g = await fetchRowById("guilds", rows[0].guild_id, "claim_mode");
        if (g && g.claim_mode === "approval" && await hasGuildPermission(member.guild_id,uid,'claim')) return { ok: true };
      }
    }
  }

  // ---- 任务书 #21 WP2：viewer 撤回自己 pending 的申请（DELETE 单行、本人、pending）----
  if (table === "claim_requests" && method === "DELETE") {
    const ids = filters.id || [];
    if (ids.length === 1) {
      const row = await fetchRowById("claim_requests", ids[0], "user_id,status");
      if (row && row.user_id === uid && row.status === "pending") return { ok: true };
    }
  }

  // REQ-191: raw evidence and canonical records only change through transactional routes.
  if (table === 'loot_drops') return deny('拾取记录请使用提交或核对入口');
  if (table === 'loot_records' && rows.some(row => row && 'source_drop_id' in row)) return deny('拾取关联请使用专用分配入口');
  if(table==='loot_records'&&method==='PATCH') {
    if(!filters.id?.length)return deny('修改分配须指定记录');
    for(const id of filters.id){
      const row=await fetchRowById('loot_records',id,'source_drop_id');
      if(row?.source_drop_id)return deny('有拾取来源的分配请使用专用分配入口');
    }
  }
  // ---- 公会业务表：raid_members / activities / activity_attendance / loot_records / wishlists / claim_requests / deleted_raid_members / loot_drops ----
  // claim_requests（任务书 #21 WP2）：owner/editor 审批操作（PATCH 批准/拒绝、DELETE）走本通用分支；
  // viewer 的 INSERT/撤回已在上方窄例外处理。
  // deleted_raid_members（任务书 #27 WP2）：垃圾桶表，INSERT（删除成员时写快照）走本通用分支，无新权限分支。
  // loot_drops（任务书 #75）：拾取记录表，导入/删除走本通用分支（owner/editor 可写，viewer 只读）。
  if (isGuildData) {
    // REQ-020（任务书 #12）：activities.status 白名单校验，仅 normal / cancelled。
    // 仅针对 activities 表（raid_members 的 status 是中文，不受影响）；行不带 status 字段不校验。
    if (table === "activities" && (method === "POST" || method === "PATCH")) {
      for (const row of rows) {
        if (row && row.status !== undefined && row.status !== "normal" && row.status !== "cancelled") {
          return { ok: false, status: 400, message: "非法的活动状态" };
        }
      }
    }
    if (method !== 'POST' && !filters.id && !filters.guild_id && !(table === 'activity_attendance' && filters.activity_id)
        && !(table === 'wishlists' && filters.member_id)) return badRequest('请指定要修改的记录或公会');
    const guildIds = await resolveGuildIds(table, filters, rows);
    if (guildIds.size !== 1) return badRequest("无法确认目标数据属于同一公会");
    const [guild] = guildIds;
    if (!await hasGuildPermission(guild,uid,guildWritePermissions[table])) return deny("缺少此项公会权限");
    return { ok: true };
  }

  // ---- 未知表：一律拒绝 ----
  return deny("不允许代理访问该表");
}

// ==================== 任务书 #11 WCL 集成 ====================
// 两个端点（/api/wcl/report-summary、/api/wcl/attendance-snapshot）共用：
// JWT 验证 → 公会角色鉴权（owner/editor，viewer/非成员 403）→ 解析 reportCode → 调 WCL GraphQL。
// 安全纪律：鉴权全部通过后才读取 WCL 凭证 / 调用 WCL API；报告数据不缓存，仅缓存 token。

// 支持完整 URL 或纯 code 入参（与 scripts/verify-wcl-api.js 一致）
function parseReportCode(input) {
  const m = String(input || "").match(/reports\/([A-Za-z0-9]+)/);
  if (m) return m[1];
  if (/^[A-Za-z0-9]{10,20}$/.test(String(input || ""))) return input;
  return null;
}

function wclError(status, message) {
  const e = new Error(message);
  e.wclStatus = status;
  return e;
}

// 带 10s 超时的 HTTPS 请求（WCL 专用）
function wclHttpsRequest(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => { if(options.signal && data.length+chunk.length>2097152) req.destroy(Error("LIMIT")); else data += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, body: data }));
    });
    req.on("error", reject);
    req.setTimeout(10000, () => {
      const err = new Error("请求超时（10s）");
      err.code = "WCL_TIMEOUT";
      req.destroy(err);
    });
    // 任务书 #24 WP2：连接阶段（TCP connect + TLS 握手）硬截止 10s，从发起即计时——
    // req.setTimeout 只在连接建立后生效；到点 destroy 走既有 WCL_TIMEOUT → 504 中文映射
    const hardTimer = setTimeout(() => {
      const err = new Error("连接阶段超时（10s）");
      err.code = "WCL_TIMEOUT";
      req.destroy(err);
    }, 10000);
    const clearHard = () => clearTimeout(hardTimer);
    req.on("response", clearHard);
    req.on("error", clearHard);
    req.on("close", clearHard);
    if (body) req.write(body);
    req.end();
  });
}

// WCL client_credentials token 缓存：未过期（提前 60s）则复用
const wclTokenCache = { accessToken: null, expiresAt: 0 };

async function getWclAccessToken() {
  if (wclTokenCache.accessToken && wclTokenCache.expiresAt > Date.now() + 60 * 1000) {
    return wclTokenCache.accessToken;
  }
  const clientId = process.env.WCL_CLIENT_ID || "";
  const clientSecret = process.env.WCL_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) throw wclError(500, "服务器未配置 WCL 凭证");
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  let res;
  try {
    res = await wclHttpsRequest(
      {
        hostname: "www.warcraftlogs.com",
        path: "/oauth/token",
        method: "POST",
        headers: {
          "Authorization": `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
      },
      "grant_type=client_credentials"
    );
  } catch {
    throw wclError(502, "WCL 授权失败");
  }
  if (res.status !== 200) throw wclError(502, "WCL 授权失败");
  let json = null;
  try { json = JSON.parse(res.body); } catch { json = null; }
  if (!json || !json.access_token) throw wclError(502, "WCL 授权失败");
  wclTokenCache.accessToken = json.access_token;
  wclTokenCache.expiresAt = Date.now() + (json.expires_in || 3600) * 1000;
  return json.access_token;
}

// 与 scripts/verify-wcl-api.js 相同的报告查询
const WCL_REPORT_QUERY = `
query ($code: String!) {
  reportData {
    report(code: $code) {
      title
      startTime
      endTime
      masterData { actors(type: "Player") { id name server subType } }
      fights { id encounterID name startTime endTime friendlyPlayers friendlySpecs }
    }
  }
  rateLimitData { limitPerHour pointsSpentThisHour pointsResetIn }
}`;

// 拉取报告并汇总为考勤比对结构（报告数据不缓存）
async function fetchWclReportSummary(code) {
  const token = await getWclAccessToken();
  let res;
  try {
    res = await wclHttpsRequest(
      {
        hostname: "www.warcraftlogs.com",
        path: "/api/v2/client",
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      },
      JSON.stringify({ query: WCL_REPORT_QUERY, variables: { code } })
    );
  } catch (e) {
    if (e && e.code === "WCL_TIMEOUT") throw wclError(504, "WCL 接口请求超时，请稍后再试");
    throw wclError(502, "WCL 接口请求失败，请稍后再试");
  }

  const bodyText = res.body || "";
  let json = null;
  try { json = JSON.parse(bodyText); } catch { json = null; }
  // rate limit 判定：HTTP 429，或 GraphQL errors 中含 rate limit 字样。
  // 注意不能全文扫 bodyText——正常 200 响应里带有 rateLimitData 字段名，会误伤。
  const hasGraphqlErrors = !!(json && json.errors && json.errors.length);
  const rateLimited =
    res.status === 429 ||
    (hasGraphqlErrors && json.errors.some((e) => /rate ?limit/i.test((e && e.message) || "")));
  if (rateLimited) {
    throw wclError(429, "WCL 接口速率超限，请稍后再试");
  }
  // 区分上游故障与"报告不存在"（验收用例 9：错误提示须准确）：
  // 非 JSON（如 WCL 的 HTML 错误页）或 HTTP 5xx 且无 GraphQL errors 结构 → 上游暂时不可用
  if (!json || (res.status >= 500 && !hasGraphqlErrors)) {
    throw wclError(502, "WCL 服务暂时不可用，请稍后再试");
  }
  // HTTP 200 且带 GraphQL errors，或其余非 200 响应 → 报告不存在/私有
  if (res.status !== 200 || hasGraphqlErrors) {
    throw wclError(502, "无法读取该 WCL 报告（不存在或为私有日志）");
  }
  const report = json.data && json.data.reportData && json.data.reportData.report;
  if (!report) {
    throw wclError(502, "无法读取该 WCL 报告（不存在或为私有日志）");
  }

  const actors = (report.masterData && report.masterData.actors) || [];
  const fights = report.fights || [];
  const bossFights = fights.filter((f) => f.encounterID > 0);
  const players = actors.map((a) => ({
    id: a.id,
    name: a.name,
    server: a.server || "",
    subType: a.subType || "",
    specs: wclActorSpecs(bossFights, a.id),
    bossFights: bossFights.filter(
      (f) => Array.isArray(f.friendlyPlayers) && f.friendlyPlayers.includes(a.id)
    ).length,
  }));
  return {
    title: report.title || "",
    startTime: report.startTime,
    endTime: report.endTime,
    bossFightTotal: bossFights.length,
    players,
  };
}

// REQ-182: WCL schema guarantees friendlySpecs matches friendlyPlayers exactly.
// Only boss fights count; reject malformed pairs instead of guessing by class/name.
function wclActorSpecs(bossFights, actorId) {
  const counts = new Map();
  for (const fight of bossFights) {
    if (!Array.isArray(fight.friendlyPlayers) || !Array.isArray(fight.friendlySpecs) ||
        fight.friendlyPlayers.length !== fight.friendlySpecs.length) continue;
    const index = fight.friendlyPlayers.indexOf(actorId);
    const spec = fight.friendlySpecs[index];
    if (typeof spec !== 'string' || !/^[A-Za-z]+$/.test(spec)) continue;
    const entry = counts.get(spec) || { name: spec, bossFights: 0, lastSeen: 0 };
    entry.bossFights++;
    entry.lastSeen = Math.max(entry.lastSeen, Number(fight.startTime) || 0);
    counts.set(spec, entry);
  }
  return [...counts.values()].sort((a, b) => b.bossFights - a.bossFights ||
    b.lastSeen - a.lastSeen || a.name.localeCompare(b.name));
}

// 两个 WCL 端点的共用处理器；withSnapshot=true 时附带活动已有快照供前端比对
async function handleWclRequest(req, res, corsHeaders, withSnapshot) {
  const t0 = Date.now();
  const endpoint = withSnapshot ? "attendance-snapshot" : "report-summary";
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(obj));
  };
  try {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) return send(401, { message: "未登录或登录已过期，请重新登录" });
    const user = await verifyTokenCached(token);
    if (!user) return send(401, { message: "登录状态无效，请重新登录" });

    const rawBody = await readBody(req);
    let payload = {};
    try { payload = JSON.parse(rawBody || "{}"); } catch { payload = {}; }

    const guildId = payload.guildId;
    if (!guildId) return send(400, { message: "缺少公会 ID（guildId）" });

    const required = withSnapshot ? ['attendance'] : ['find-wcl','attendance','assign-claim'];
    const grants = await Promise.all(required.map(permission => hasGuildPermission(guildId,user.id,permission)));
    if (!grants.some(Boolean)) return send(403, { message: "缺少读取该活动报告的权限" });

    const code = parseReportCode(payload.reportCode);
    if (!code) return send(400, { message: "无法识别的 WCL 报告链接或代码" });

    let snapshotExtra = {};
    if (withSnapshot) {
      const activityId = payload.activityId;
      if (!isGuildUuid(activityId)) return send(400, { message: "活动编号无效" });
      const { body } = await supabaseRestGet(
        `/rest/v1/activities?id=eq.${activityId}&select=guild_id,wcl_snapshot&limit=1`
      );
      const activity = Array.isArray(body) && body[0] ? body[0] : null;
      if (!activity) return send(404, { message: "活动不存在" });
      if (activity.guild_id !== guildId) {
        return send(403, { message: "无权访问该公会的活动" });
      }
      snapshotExtra = {
        existingSnapshot: activity.wcl_snapshot != null ? activity.wcl_snapshot : null,
        hasSnapshot: activity.wcl_snapshot != null,
      };
    }

    // 鉴权全部通过后才接触 WCL 凭证 / API
    const summary = await fetchWclReportSummary(code);
    console.log(`[perf] WCL ${endpoint} code=${code} total=${Date.now() - t0}ms`);
    send(200, { ...summary, ...snapshotExtra });
  } catch (e) {
    const status = e.statusCode || e.wclStatus || 500;
    console.log(`[perf] WCL ${endpoint} failed total=${Date.now() - t0}ms err=${e.message}`);
    send(status, { message: e.message || "服务器内部错误" });
  }
}

// ==================== 任务书 #70 WCL 公会绑定与报告同步（WP1：方案A + 共用功能） ====================
// 五个端点：guild-lookup / bind-guild-paste / unbind-guild / reports / report-fights。
// 安全纪律同任务书 #11：鉴权全部通过后才接触 WCL 凭证 / API；
// 绑定字段（guilds.wcl_*）只允许经本区端点写入——通用 /api/db 代理已拦截 wcl_ 前缀键
// （见 authorizeProxyRequest guilds 分支）。看板查询只拉首领级聚合字段，不碰玩家个人数据。

// service_role 通用写（仅本区端点与定时 sweep 使用；POST/PATCH 不自动重试，防重复落库）
function supabaseRestWrite(method, restPath, bodyObj) {
  return new Promise((resolve) => {
    proxyToSupabase(method, restPath, { "content-type": "application/json" }, JSON.stringify(bodyObj), (result) => {
      let body = null;
      try { body = JSON.parse(result.body); } catch { body = null; }
      resolve({ status: result.statusCode, body });
    });
  });
}

// WCL 公开 API（/api/v2/client，client_credentials）通用 GraphQL 查询，错误映射与 fetchWclReportSummary 同口径
async function wclClientQuery(query, variables, localized = false, signal) {
  const token = await getWclAccessToken();
  let res;
  try {
    res = await wclHttpsRequest(
      {
        signal, hostname: localized ? "cn.warcraftlogs.com" : "www.warcraftlogs.com",
        path: "/api/v2/client",
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      },
      JSON.stringify({ query, variables: variables || {} })
    );
  } catch (e) {
    if (e && e.code === "WCL_TIMEOUT") throw wclError(504, "WCL 接口请求超时，请稍后再试");
    throw wclError(502, "WCL 接口请求失败，请稍后再试");
  }
  let json = null;
  try { json = JSON.parse(res.body); } catch { json = null; }
  const hasGraphqlErrors = !!(json && json.errors && json.errors.length);
  const rateLimited =
    res.status === 429 ||
    (hasGraphqlErrors && json.errors.some((e) => /rate ?limit/i.test((e && e.message) || "")));
  if (rateLimited) throw wclError(429, "WCL 接口速率超限，请稍后再试");
  if (!json || (res.status >= 500 && !hasGraphqlErrors)) {
    throw wclError(502, "WCL 服务暂时不可用，请稍后再试");
  }
  if (res.status !== 200 || hasGraphqlErrors) {
    if (localized && isMissingWclReport(res.status, json)) {
      throw Object.assign(wclError(422, "WCL 已确认该报告不存在。"), { wclReportMissing: true });
    }
    throw wclError(502, "WCL 查询失败，请稍后再试");
  }
  return json.data;
}

const WCL_GUILD_BY_ID_QUERY = `
query ($id: Int!) {
  guildData { guild(id: $id) { id name server { name } } }
}`;
const WCL_GUILD_BY_NAME_QUERY = `
query ($name: String!, $server: String!, $region: String!) {
  guildData { guild(name: $name, serverSlug: $server, serverRegion: $region) { id name server { name } } }
}`;
// 首领级聚合字段——红线：不拉玩家个人数据（无 masterData.actors / friendlyPlayers）
// 注：任务书 §6.2 伪代码的 guildReports 在实际 schema 中不存在，正确字段为 reportData.reports(guildID:)（实测订正）
const WCL_GUILD_REPORTS_QUERY = `
query ($gid: Int!, $limit: Int!) {
  reportData {
    reports(guildID: $gid, limit: $limit) {
      total
      data { code title startTime endTime zone { name } }
    }
  }
}`;
const WCL_REPORT_FIGHTS_QUERY = `
query ($code: String!) {
  reportData {
    report(code: $code) {
      title
      startTime
      endTime
      fights { encounterID name kill fightPercentage difficulty startTime endTime }
    }
  }
}`;

// 查 WCL 公会信息；支持 id 直查或 中文名+服务器+大区 组合（serverSlug 传中文，#69 实测命中）
async function fetchWclGuildInfo(params) {
  let guild = null;
  if (params.id) {
    const data = await wclClientQuery(WCL_GUILD_BY_ID_QUERY, { id: params.id });
    guild = data && data.guildData && data.guildData.guild;
  } else {
    const data = await wclClientQuery(WCL_GUILD_BY_NAME_QUERY, {
      name: params.name, server: params.server, region: params.region,
    });
    guild = data && data.guildData && data.guildData.guild;
  }
  if (!guild || !guild.id) return null;
  return {
    id: guild.id,
    name: guild.name || "",
    serverName: (guild.server && guild.server.name) || "",
    region: params.region || "cn",
  };
}

// 绑定/解绑/同步/看板共用：JWT → 公会角色鉴权 → 读公会行
// WCL 查找 / 绑定、报告发现、团队统计分别授权。
async function wclGuildAuth(req, send, guildId, permission) {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.replace("Bearer ", "");
  if (!token) { send(401, { message: "未登录或登录已过期，请重新登录" }); return null; }
  const user = await verifyTokenCached(token);
  if (!user) { send(401, { message: "登录状态无效，请重新登录" }); return null; }
  if (!guildId) { send(400, { message: "缺少公会 ID（guildId）" }); return null; }
  if (!await hasGuildPermission(guildId,user.id,permission)) {
    send(403, { message:"缺少此项公会权限" }); return null;
  }
  const { body } = await supabaseRestGet(
    `/rest/v1/guilds?id=eq.${encodeURIComponent(guildId)}&select=id,wcl_guild_id,wcl_guild_name,wcl_server_name,wcl_region,wcl_bind_method,wcl_auto_create_event&limit=1`
  );
  const guild = Array.isArray(body) && body[0] ? body[0] : null;
  if (!guild) { send(404, { message: "公会不存在" }); return null; }
  return { user, guild };
}

// GET /api/wcl/guild-lookup?guildId=&id= 或 ?guildId=&name=&server=&region=
async function handleWclGuildLookup(req, res, corsHeaders, query) {
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(obj));
  };
  try {
    const auth = await wclGuildAuth(req, send, query.guildId, "wcl");
    if (!auth) return;
    const params = { region: (query.region || "cn").toLowerCase() };
    const rawId = String(query.id || "").trim();
    if (rawId) {
      if (!/^\d+$/.test(rawId)) return send(400, { message: "WCL 公会 ID 必须是数字" });
      params.id = Number(rawId);
    } else {
      const name = String(query.name || "").trim();
      const server = String(query.server || "").trim();
      if (!name || !server) return send(400, { message: "缺少公会名或服务器名" });
      params.name = name;
      params.server = server;
    }
    const info = await fetchWclGuildInfo(params);
    if (!info) return send(404, { message: "未找到该 WCL 公会（请核对链接/名称与服务器）" });
    send(200, info);
  } catch (e) {
    send(e.wclStatus || 500, { message: e.message || "服务器内部错误" });
  }
}

// POST /api/wcl/bind-guild-paste { guildId, wclGuildId }
// 服务端重新向 WCL 核实公会名（防前端伪造名称），再落库
async function handleWclBindPaste(req, res, corsHeaders) {
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(obj));
  };
  try {
    const rawBody = await readBody(req);
    let payload = {};
    try { payload = JSON.parse(rawBody || "{}"); } catch { payload = {}; }
    const auth = await wclGuildAuth(req, send, payload.guildId, "wcl");
    if (!auth) return;
    if (auth.guild.wcl_guild_id) return send(409, { message: "已绑定 WCL 公会，请先解绑再重新绑定" });
    const wclGuildId = Number(payload.wclGuildId);
    if (!Number.isInteger(wclGuildId) || wclGuildId <= 0) return send(400, { message: "WCL 公会 ID 必须是数字" });
    const info = await fetchWclGuildInfo({ id: wclGuildId, region: "cn" });
    if (!info) return send(404, { message: "未找到该 WCL 公会（请核对链接/名称与服务器）" });
    if (!await hasGuildPermission(payload.guildId,auth.user.id,"wcl")) return send(403,{message:"公会绑定权限已变化"});
    const wr = await supabaseRestWrite("PATCH", `/rest/v1/guilds?id=eq.${encodeURIComponent(payload.guildId)}`, {
      wcl_guild_id: info.id,
      wcl_guild_name: info.name,
      wcl_server_name: info.serverName,
      wcl_region: info.region,
      wcl_bind_method: "paste",
      wcl_bound_at: new Date().toISOString(),
    });
    if (wr.status === 409 || (wr.body && wr.body.code === "23505")) {
      return send(409, { message: "该 WCL 公会已被其他管家公会绑定" });
    }
    if (wr.status >= 300) return send(502, { message: "绑定写入失败，请稍后再试" });
    roleCache.clear(); // guilds 写成功 → 角色缓存失效惯例（同 /api/db 转发回调）
    send(200, { ok: true, wclGuild: info });
  } catch (e) {
    send(e.statusCode || e.wclStatus || 500, { message: e.message || "服务器内部错误" });
  }
}

// POST /api/wcl/unbind-guild { guildId } —— 清空 wcl_* 字段；已关联活动的报告链接不动
async function handleWclUnbind(req, res, corsHeaders) {
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(obj));
  };
  try {
    const rawBody = await readBody(req);
    let payload = {};
    try { payload = JSON.parse(rawBody || "{}"); } catch { payload = {}; }
    const auth = await wclGuildAuth(req, send, payload.guildId, "wcl");
    if (!auth) return;
    if (!auth.guild.wcl_guild_id) return send(400, { message: "当前公会尚未绑定 WCL" });
    if (!await hasGuildPermission(payload.guildId,auth.user.id,"wcl")) return send(403,{message:"公会绑定权限已变化"});
    const wr = await supabaseRestWrite("PATCH", `/rest/v1/guilds?id=eq.${encodeURIComponent(payload.guildId)}`, {
      wcl_guild_id: null,
      wcl_guild_name: null,
      wcl_server_name: null,
      wcl_region: null,
      wcl_bind_method: null,
      wcl_token: null,
      wcl_bound_at: null,
      wcl_auto_create_event: false,
    });
    if (wr.status >= 300) return send(502, { message: "解绑失败，请稍后再试" });
    roleCache.clear();
    send(200, { ok: true });
  } catch (e) {
    send(e.statusCode || e.wclStatus || 500, { message: e.message || "服务器内部错误" });
  }
}

// 拉公会 WCL 报告列表并标注已关联（供同步端点与定时 sweep 共用）
async function fetchGuildReportsMarked(guild) {
  const data = await wclClientQuery(WCL_GUILD_REPORTS_QUERY, { gid: guild.wcl_guild_id, limit: 20 });
  const gr = data && data.reportData && data.reportData.reports;
  const reports = (gr && gr.data) || [];
  const total = (gr && gr.total) || 0;
  const { body } = await supabaseRestGet(
    `/rest/v1/activities?guild_id=eq.${encodeURIComponent(guild.id)}&wcl_report_code=not.is.null&select=wcl_report_code`
  );
  const linked = new Set((Array.isArray(body) ? body : []).map((a) => a.wcl_report_code));
  return {
    total,
    reports: reports.map((r) => ({
      code: r.code,
      title: r.title || "",
      startTime: r.startTime,
      endTime: r.endTime,
      zoneName: (r.zone && r.zone.name) || "",
      is_linked: linked.has(r.code),
    })),
  };
}

// GET /api/wcl/reports?guildId= —— 手动同步（owner/editor）
async function handleWclReports(req, res, corsHeaders, query) {
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(obj));
  };
  try {
    const auth = await wclGuildAuth(req, send, query.guildId, "find-wcl");
    if (!auth) return;
    if (!auth.guild.wcl_guild_id) return send(400, { message: "当前公会尚未绑定 WCL，请先在公会设置中绑定" });
    const result = await fetchGuildReportsMarked(auth.guild);
    send(200, { ...result, syncedAt: Date.now() });
  } catch (e) {
    send(e.wclStatus || 500, { message: e.message || "服务器内部错误" });
  }
}

// GET /api/wcl/report-fights?guildId=&code= —— 团本速览看板（公会成员含 viewer 可看）
// 防线：code 必须是本公会已关联活动的报告，防止被当开放式 WCL 代理用
async function handleWclReportFights(req, res, corsHeaders, query) {
  const send = (status, obj) => {
    res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(obj));
  };
  try {
    const auth = await wclGuildAuth(req, send, query.guildId, "stats");
    if (!auth) return;
    const code = parseReportCode(query.code);
    if (!code) return send(400, { message: "无法识别的 WCL 报告代码" });
    const { body } = await supabaseRestGet(
      `/rest/v1/activities?guild_id=eq.${encodeURIComponent(query.guildId)}&wcl_report_code=eq.${encodeURIComponent(code)}&select=id&limit=1`
    );
    if (!Array.isArray(body) || !body[0]) {
      return send(403, { message: "该报告未关联到本公会活动" });
    }
    const data = await wclClientQuery(WCL_REPORT_FIGHTS_QUERY, { code });
    const report = data && data.reportData && data.reportData.report;
    if (!report) return send(502, { message: "无法读取该 WCL 报告（不存在或为私有日志）" });
    send(200, {
      title: report.title || "",
      startTime: report.startTime,
      endTime: report.endTime,
      fights: (report.fights || []).filter((f) => f.encounterID > 0),
    });
  } catch (e) {
    send(e.wclStatus || 500, { message: e.message || "服务器内部错误" });
  }
}





// REQ-259. Keep the shell, two stylesheets and a fixed set of scripts in at most two
// encodings. Never key this cache by client input or by modification time alone.
const zlib = require('node:zlib');
function homeSource(bytes) {
  const assets=new Set();
  const refs=/<(?:script|link)\b[^>]*?\s(?:href|src)=["'](\/?(?:[\w-]+\/)*[\w.-]+\.(?:js|css)\?v=[\w.-]+)["']/gi;
  for (const [,url] of bytes.toString('utf8').matchAll(refs)) {
    assets.add('/'+url.replace(/^\//,''));
  }
  const styles=new Map();
  for (const file of ['home-shell.css','main.css']) {
    const url=[...assets].find(a=>a.startsWith('/css/'+file+'?v='));
    if (url) styles.set(url,file);
  }
  return {bytes,assets,styles,encoded:new Map()};
}
let home=homeSource(fs.readFileSync(path.join(ROOT,'index.html')));
function homeEncoding(value='',identityOnly=false) {
  const weights=new Map();
  for (const entry of value.split(',')) {
    const match=/^\s*(br|gzip|identity|\*)\s*(?:;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i.exec(entry);
    if (match) weights.set(match[1].toLowerCase(),Number(match[2]??1));
  }
  const weight=code=>weights.get(code)??weights.get('*')??0;
  const br=weight('br'), gzip=weight('gzip');
  const identity=weights.get('identity')??(weights.get('*')===0?0:1);
  if (identityOnly) return identity?'identity':null;
  if (weights.has('identity') && identity>Math.max(br,gzip)) return 'identity';
  if (br || gzip) return br>=gzip?'br':'gzip';
  return identity?'identity':null;
}
function preparedBody(source,coding) {
  const {encoded,bytes}=source;
  if (!encoded.has(coding)) {
    const task=new Promise((resolve,reject)=>{
      const done=(err,data)=>err?reject(err):resolve(data);
      if (coding==='br') zlib.brotliCompress(bytes,{params:{
        [zlib.constants.BROTLI_PARAM_MODE]:zlib.constants.BROTLI_MODE_TEXT,
        [zlib.constants.BROTLI_PARAM_QUALITY]:source.script?8:11
      }},done);
      else zlib.gzip(bytes,{level:source.script?6:9},done);
    });
    encoded.set(coding,task);
    task.catch(()=>encoded.delete(coding));
  }
  return encoded.get(coding);
}
// Warm before the first visitor, off the event loop. An edit replaces only its own cache.
const homeStyles=new Map();
for (const coding of ['br','gzip']) preparedBody(home,coding);
for (const file of home.styles.values()) {
  fs.readFile(path.join(ROOT,'css',file),(error,bytes)=>{
    if (error || homeStyles.has(file)) return;
    const source={bytes,encoded:new Map()};
    homeStyles.set(file,source);
    for (const coding of ['br','gzip']) preparedBody(source,coding);
  });
}
let decorShell;
function sendHome(req,res,headers,bytes,decor=false) {
  if (decor) {
    if (!decorShell?.bytes.equals(bytes)) decorShell=homeSource(bytes);
  } else if (!home.bytes.equals(bytes)) home=homeSource(bytes);
  const source=decor ? decorShell : home;
  headers.Vary='Accept-Encoding';
  // Start the critical rules on receipt of the headers. Fetch the full sheet in parallel.
  if (source.styles.size) headers.Link=[...source.styles.keys()].map(url=>'<'+url+'>; rel=preload; as=style').join(', ');
  // The local cutover probe compares raw bytes. Some proxies add gzip on that hop.
  const coding=req.headers['x-wb-check']==='handover' ? 'identity' : homeEncoding(req.headers['accept-encoding']);
  if (!coding) { res.writeHead(406,headers); res.end(); return; }
  const send=body=>{
    if (res.destroyed) return;
    if (coding!=='identity') headers['Content-Encoding']=coding;
    headers['Content-Length']=body.length;
    res.writeHead(200,headers);
    res.end(req.method==='HEAD'?undefined:body);
  };
  if (coding==='identity') return send(bytes);
  preparedBody(source,coding).then(send,()=>{
    if (!res.destroyed) { res.writeHead(500,headers); res.end(); }
  });
}
function sendHomeStyle(req,res,headers,bytes,file) {
  headers.Vary='Accept-Encoding';
  const coding=req.headers['x-wb-check']==='handover' ? 'identity' : homeEncoding(req.headers['accept-encoding']);
  if (!coding) { res.writeHead(406,headers); res.end(); return; }
  if (coding==='identity') return sendVersioned(req,res,headers,bytes);
  if (!homeStyles.get(file)?.bytes.equals(bytes)) homeStyles.set(file,{bytes,encoded:new Map()});
  preparedBody(homeStyles.get(file),coding).then(body=>{
    if (res.destroyed) return;
    headers['Content-Encoding']=coding;
    sendVersioned(req,res,headers,body);
  },()=>{
    if (!res.destroyed) { res.writeHead(500,headers); res.end(); }
  });
}
// Compress only exact engine paths and the current version of three large
// homepage scripts. The previous release is always read by servePreviousAsset.
const engineScripts=new Set(['three.core','three.module','GLTFLoader','OrbitControls','BufferGeometryUtils']
  .map(name=>'/js/vendor/three-r180/'+name+'.js'));
const homeScripts=new Set(['/js/app.js','/js/cloud.js','/assets/vendor/supabase-js-2.js']);
const scriptBodies=new Map();
function scriptSource(file,bytes) {
  let source=scriptBodies.get(file);
  if (!source?.bytes.equals(bytes)) {
    source={bytes,encoded:new Map(),script:true};
    scriptBodies.set(file,source);
  }
  return source;
}
async function warmScripts() {
  // One worker at a time. Never replace bytes already read by a live request.
  for (const file of [...homeScripts,...engineScripts]) {
    try {
      const bytes=await fs.promises.readFile(path.join(ROOT,file));
      if (scriptBodies.has(file)) continue;
      const source=scriptSource(file,bytes);
      for (const coding of ['br','gzip']) await preparedBody(source,coding);
    } catch { /* Optional warmup. Read again on demand. */ }
  }
}
function sendScript(req,res,headers,bytes,file,versioned) {
  headers.Vary='Accept-Encoding';
  const accept=req.headers['accept-encoding'];
  const coding=req.headers['x-wb-check']==='handover'?'identity':homeEncoding(accept);
  if (!coding) return res.writeHead(406,headers).end();
  function send(body,encoding) {
    if (res.destroyed) return;
    if (encoding) headers['Content-Encoding']=encoding;
    if (versioned) return sendVersioned(req,res,headers,body);
    // Keep the existing cache policy of unversioned ES modules.
    headers['Content-Length']=body.length;
    res.writeHead(200,headers);
    res.end(req.method==='HEAD'?undefined:body);
  }
  if (coding==='identity') return send(bytes);
  preparedBody(scriptSource(file,bytes),coding).then(body=>send(body,coding),()=>{
    if (homeEncoding(accept,true)) send(bytes);
    else if (!res.destroyed) res.writeHead(500,headers).end();
  });
}
function sendVersioned(req,res,headers,bytes) {
  const tag='"'+crypto.createHash('sha256').update(bytes).digest('hex')+'"';
  headers['Cache-Control']='public, max-age=300, must-revalidate';
  headers.ETag=tag;
  const matches=(req.headers['if-none-match']||'').split(',').some(s=>{
    const token=s.trim();
    return token==='*' || token===tag || token==='W/'+tag;
  });
  if (matches) { res.writeHead(304,headers); res.end(); return; }
  headers['Content-Length']=bytes.length;
  res.writeHead(200,headers);
  res.end(req.method==='HEAD'?undefined:bytes);
}
function servePreviousAsset(req,res) {
  if (req.method!=='GET' && req.method!=='HEAD') return false;
  // Ask the existing snapshot reader for its verified bytes even for HEAD.
  // It alone decides exact URL membership. No lookup of old URLs on disk.
  let headers;
  return previousAssets({method:'GET',url:req.url},{
    writeHead(status,h) { headers={...h}; delete headers['Content-Length']; },
    end(bytes) { sendVersioned(req,res,headers,bytes); }
  });
}

function serveFile(res, filePath, req, searchKey) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME[ext] || "application/octet-stream";
  // 任务书 #23-补丁 修正项⑤（任务书 #66 1.5 强化）：.html 文档（含 / 根路径映射的 index.html）
  // 缓存头升为 no-cache, no-store, must-revalidate + Pragma/Expires——push 后用户免 F5 即取新版；
  // 只允许首页清单中精确匹配版本的公开脚本和样式短缓存。
  const isHtml = ext === ".html";
  const canRead = req.method === 'GET' || req.method === 'HEAD';
  const isHome = isHtml && canRead && (req.url === '/' || req.url === '/index.html') &&
    (!searchKey || searchKey === 'home') && filePath === path.join(ROOT,'index.html');

  fs.stat(filePath, (serr, stats) => {
    if (serr || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
    const headers = { "Content-Type": contentType };
    if (isHtml) {
      if (isHome) headers.Vary='Accept-Encoding';
      headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
      headers["Pragma"] = "no-cache";
      headers["Expires"] = "0";
      headers["Last-Modified"] = stats.mtime.toUTCString();
      const ims = req && req.headers["if-modified-since"];
      if ((!searchKey || searchKey === 'home') && ims && !Number.isNaN(Date.parse(ims)) && Date.parse(ims) >= Math.floor(stats.mtimeMs / 1000) * 1000) {
        res.writeHead(304, headers);
        res.end();
        return;
      }
    }
    if (ext === ".ttf" || ext === ".otf") {
      headers["Content-Length"] = stats.size;
      if (req.method === "HEAD") { res.writeHead(200, headers); res.end(); return; }
      const stream = fs.createReadStream(filePath);
      stream.on("error", () => {
        if (res.headersSent) res.destroy();
        else { res.writeHead(500); res.end(); }
      });
      res.on("close", () => stream.destroy());
      stream.once("open", () => { res.writeHead(200, headers); stream.pipe(res); });
      return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
        return;
      }
      if (isHome) return sendHome(req,res,headers,data);
      if (canRead && ext==='.css' && home.styles.has(req.url)) {
        return sendHomeStyle(req,res,headers,data,home.styles.get(req.url));
      }
      if (canRead && ext==='.js') {
        if (engineScripts.has(req.url)) return sendScript(req,res,headers,data,req.url,false);
        const file=req.url.split('?',1)[0];
        if (homeScripts.has(file) && home.assets.has(req.url)) return sendScript(req,res,headers,data,file,true);
      }
      if (canRead && (ext === '.js' || ext === '.css') && home.assets.has(req.url)) {
        return sendVersioned(req,res,headers,data);
      }
      if (searchKey && searchKey !== 'home') {
        const page = searchPages[searchKey];
        const panel = searchKey === 'sets' ? 'lootdrop' : searchKey;
        data = data.toString('utf8')
          .replace(/<title>[^<]*<\/title>/, '<title>' + page.title + '</title>')
          .replace(/(<meta name="description" content=")[^"]*/, '$1' + page.description)
          .replace(/(<link rel="canonical" href=")[^"]*/, '$1' + searchOrigin + page.path)
          .replace('class="page active" id="page-home"', 'class="page" id="page-home"')
          .replace('class="page" id="page-' + panel + '"', 'class="page active" id="page-' + panel + '"')
          .replace(/<h[12] data-page-heading="([^"]+)"([^>]*)>([\s\S]*?)<\/h[12]>/g, (_, key, attrs, body) => {
            const tag = key === panel ? 'h1' : 'h2';
            if (key === 'lootdrop' && key === panel) body = page.label;
            return `<${tag} data-page-heading="${key}"${attrs}>${body}</${tag}>`;
          })
          .replace('id="pageTitle">首页', 'id="pageTitle">' + (page.label || (searchKey === 'decor' ? '家宅图鉴' : '排行榜')));
        if (canRead && searchKey === 'decor') return sendHome(req,res,headers,Buffer.from(data),true);
      }
      res.writeHead(200, headers);
      res.end(data);
    });
  });
}

const { createBattleEvidenceReader, isMissingWclReport } = require('./lib/guildBattleEvidence.cjs');
const readBattleEvidence = createBattleEvidenceReader({
  get: supabaseRestGet,
  query: (query, variables) => wclClientQuery(query, variables, true),
});
const handleGuildRoles = require('./lib/guildRoleRoutes.cjs')({
  auth:verifyTokenCached,write:supabaseRestWrite,body:readBody,onChange:() => roleCache.clear()
});
const handleLootObservations = require('./lib/lootObservationRoutes.cjs')({auth:verifyTokenCached,get:supabaseRestGet,write:supabaseRestWrite,body:readBody,can:hasGuildPermission});
const handleGuildBattleReports = require('./lib/guildBattleReportRoutes.cjs')({
  auth:verifyTokenCached, get:supabaseRestGet, write:supabaseRestWrite, body:readBody, can:hasGuildPermission,
  readBattleEvidence
});
const handleGuildRecruitment = require('./lib/guildRecruitmentRoutes.cjs')({auth:verifyTokenCached, write:supabaseRestWrite, body:readBody});
const handlePeople = require('./lib/peopleRoutes.cjs')({can:hasGuildPermission,auth:verifyTokenCached,get:supabaseRestGet,write:supabaseRestWrite,body:readBody});
const handleHousingBuilds = require('./lib/housingBuildRoutes.cjs')({auth:verifyTokenCached,get:supabaseRestGet,write:supabaseRestWrite,body:readBody});
// REQ-221：网站超管每次读取可信当前身份，独立于公会与角色缓存。
const handleResources = require('./lib/resources/routes.cjs').createResourceRoutes({
  auth:verifyTokenAsync,get:supabaseRestGet,write:supabaseRestWrite,body:readBody,
  worker:!bridge, queueOnly:bridge, enabled:process.env.WB_RESOURCE_MANAGEMENT_ENABLED==='true',root:process.env.WB_RESOURCE_ROOT||'',
  legacyRoot:process.env.WB_RESOURCE_LEGACY_ROOT||'',
});
const handleHousingSupplies = require('./lib/housingSupplyRoutes.cjs')({auth:verifyTokenCached,get:supabaseRestGet,write:supabaseRestWrite,body:readBody});
const updateServices={auth:verifyTokenAsync,get:supabaseRestGet,write:supabaseRestWrite,body:readBody};
const updateTargets=require('./lib/updates/targets.cjs').createUpdateTargets(updateServices);
const handleUpdates=require('./lib/updates/routes.cjs').createUpdateRoutes({...updateServices,...updateTargets});
const handlePortal = createPortalRoutes({
  auth:verifyTokenAsync,get:supabaseRestGet,write:supabaseRestWrite,body:readBody,
  root:process.env.WB_PORTAL_RESOURCE_ROOT || process.env.WB_RESOURCE_ROOT || '',legacyRoot:process.env.WB_RESOURCE_LEGACY_ROOT || '',
});
const handleTradingPost = require('./lib/trading-post/routes.cjs').createTradingPostRoutes({root:ROOT});
// Public spec artwork and access-controlled uploads live outside the checkout.
const guideRoot = process.env.WB_PORTAL_RESOURCE_ROOT;
const handleGuides = require('./lib/guides/routes.cjs')({
  origin:searchOrigin,
  mediaRoot:process.env.WB_GUIDE_MEDIA_ROOT || (guideRoot && path.join(guideRoot, 'guides', 'media')),
  artRoot:process.env.WB_GUIDE_ART_ROOT || (guideRoot && path.join(guideRoot, 'guides', 'art')),
  auth:verifyTokenCached,write:supabaseRestWrite,body:readBody,signingKey:getServiceRoleKey,serveFile
});
const handleTerms = require('./lib/terms/routes.cjs').createTermRoutes(ROOT,{write:supabaseRestWrite});
const handleCollection = require('./lib/collection/routes.cjs').createCollectionRoutes(ROOT);
const handleDecorMaterialIcons = require('./lib/decorMaterialIcons.cjs').createDecorMaterialIcons();
const handleLootHistory = require('./lib/lootHistory.cjs').createLootHistory(process.env.WB_PORTAL_RESOURCE_ROOT || process.env.WB_RESOURCE_ROOT);
const handleLootAppearance = require('./lib/lootAppearance.cjs').createLootAppearanceRoutes(ROOT, handleCollection);
// BUG-171. Read-only editor key and authenticated collector only. No user or guild write access.
const handleBlueNewsSnapshot = require('./lib/blue-news/editor-snapshot.cjs')({
  body:readBody, signingKey:getServiceRoleKey,
});
const handleBlueNews = require('./lib/blue-news/routes.cjs')({
  auth:verifyTokenCached,get:supabaseRestGet,write:supabaseRestWrite,body:readBody,signingKey:getServiceRoleKey,origin:searchOrigin,
});
const handleHousingCommunity = require('./lib/housingCommunityRoutes.cjs')({auth:verifyTokenCached,get:supabaseRestGet,write:supabaseRestWrite,body:readBody});
const handleDecorEngagement = require('./lib/decorEngagementRoutes.cjs')({ auth: verifyTokenCached, get: supabaseRestGet, write: supabaseRestWrite, body: readBody, signingKey: getServiceRoleKey });
const handleTankEvidence = require('./lib/wclTankRoute.cjs')({
  verifyTokenCached, isGuildUuid, hasGuildPermission, supabaseRestGet, wclClientQuery,
});
const handlePlannerRoster = require('./lib/wclPlannerRoster.cjs')(wclClientQuery);
const handleRaidReview = require('./lib/raidReview.cjs').createReview({
  auth:verifyTokenAsync, body:readBody, query:wclClientQuery
});
const replayCoordinator = require("./lib/replay/coordinator.cjs");
const replayRoutes = createReplayRoutes({ paused:replayCoordinator.pressure(), query: wclClientQuery, readBody, auth:verifyTokenAsync, get:supabaseRestGet, enabled:()=>process.env.REPLAY_DISABLED!=="1" });
const handleWclUser = require('./lib/wclUserRoutes.cjs')({
  siteOrigin: origin => ALLOWED_CORS_ORIGINS.has(origin),
  auth: verifyTokenCached, role: getGuildRole, can:hasGuildPermission, get: supabaseRestGet,
  write: supabaseRestWrite, body: readBody,
  exchange: async (code, redirectUri) => {
    loadEnv();
    const tokenResult = await wclHttpsRequest({hostname:'www.warcraftlogs.com',path:'/oauth/token',method:'POST',headers:{
      Authorization:'Basic '+Buffer.from(process.env.WCL_CLIENT_ID+':'+process.env.WCL_CLIENT_SECRET).toString('base64'),
      'Content-Type':'application/x-www-form-urlencoded'
    }},new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:redirectUri}).toString());
    if(tokenResult.status!==200)throw Error('WCL授权失败，请重新开始');
    let token;try{token=JSON.parse(tokenResult.body).access_token;}catch{}
    if(!token)throw Error('WCL授权返回无效');
    const result=await wclHttpsRequest({hostname:'www.warcraftlogs.com',path:'/api/v2/user',method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}},JSON.stringify({query:'{ userData { currentUser { id name characters { id canonicalID name claimed classID server { name slug region { slug } } } } } }'}));
    if(result.status!==200)throw Error('WCL角色读取失败，请重新授权');
    let json;try{json=JSON.parse(result.body);}catch{}
    if(!json||json.errors||!json.data?.userData?.currentUser)throw Error('WCL角色读取失败，请重新授权');
    return json.data.userData.currentUser;
  }
});
const server = http.createServer(async (req, res) => {
  let urlPath = req.url.split("?")[0];
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (urlPath.startsWith("/api/")) res.setHeader("Cache-Control", "no-store");
  // BUG-218: publish only the same public window as /api/track/window. Keep
  // compressed HTML, asset validators and the handover byte comparison intact.
  if ((req.method==='GET'||req.method==='HEAD') &&
      trackPolicy.publicPage({origin:trackPolicy.publicOrigin,pathname:urlPath})) {
    const window=visitWindow();
    const value=window ? window.start+':'+window.end : 'off';
    res.setHeader('Server-Timing','wbvisit;desc="'+value+'"');
  }
  if (req.headers['x-wb-check'] === 'handover') {
    res.setHeader('X-WB-Serving', bridge ? 'bridge' : 'primary');
    if (require('./lib/roleDirectoryPath.cjs').directoryPath() && !cnRoleDirectory) {
      res.writeHead(503); res.end('Role index unavailable'); return;
    }
  }
  if (servePreviousAsset(req,res)) return;

  const corsHeaders = getCorsHeaders(req);

  // REQ-222：装备图标走本站缓存，浏览器不再直连外域；文件不写入源码目录。
  if(await handleDecorMaterialIcons(req,res))return;
  if(await itemIcons.handle(req,res))return;

  // Handle CORS preflight
  if (req.method === "OPTIONS" && urlPath.startsWith("/api/")) {
    const origin = req.headers.origin || "";
    if (origin && !ALLOWED_CORS_ORIGINS.has(origin)) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ message: "不允许的跨域来源" }));
      return;
    }
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  if (
    urlPath.startsWith("/api/") &&
    Number(req.headers["content-length"] || 0) > requestBodyLimit(req)
  ) {
    req.resume();
    res.writeHead(413, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify({ message: `请求体超过 ${requestBodyLimit(req) / (1024 * 1024)} MiB 限制` }));
    return;
  }

  if (urlPath.startsWith("/api/mythic-planner/")) {
    await handleMythicPlanner(req, res, urlPath, cnRoleDirectory?.search);
    return;
  }

  // REQ-213 权限：公开访客可读国服官方排行榜，不访问公会、账号或数据库。
  if (urlPath.startsWith("/api/cn-leaderboards/")) {
    await handleCnLeaderboards(req, res, corsHeaders, urlPath.slice("/api/cn-leaderboards/".length));
    return;
  }

  if (
    urlPath.startsWith("/api/") &&
    (req.method === "POST" || req.method === "PATCH" || req.method === "PUT") &&
    !isResourceChunk(req) && !isPortalImageUpload(req) &&
    !isJsonRequest(req)
  ) {
    res.writeHead(415, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify({ message: "请求必须使用 application/json" }));
    return;
  }

  if (urlPath === "/api/wow-token/cn") {
    if (req.method !== "GET") {
      res.writeHead(405, { Allow: "GET", ...corsHeaders });
      res.end();
      return;
    }
    const query = new URLSearchParams(req.url.split('?')[1]);
    const market = query.get('market') ?? 'wow_mainline';
    const hours = query.get('hours') ?? '24';
    if (!tokenMarkets.includes(market) || !tokenHours.map(String).includes(hours) ||
        query.getAll('market').length > 1 || query.getAll('hours').length > 1) {
      res.writeHead(400, { "Content-Type": "application/json", ...corsHeaders });
      res.end(JSON.stringify({ message: "请选择有效的服务器版本和时段" }));
      return;
    }
    const quote = await tokenMarket.read(market, Number(hours));
    res.writeHead(quote ? 200 : 503, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(quote || { message: "暂时无法取得该版本报价" }));
    return;
  }
  // REQ-185: authenticated account linking and confirmed batch claims.
  if (await handleGuildRoles(req, res, corsHeaders, urlPath)) return;
  if (await handleLootObservations(req, res, corsHeaders, urlPath)) return;
  if (await handleGuildBattleReports(req, res, corsHeaders, urlPath)) return;
  if (await handleGuildRecruitment(req, res, corsHeaders, urlPath)) return;
  if (await handlePeople(req, res, corsHeaders, urlPath)) return;
  if (await handleHousingBuilds(req, res, corsHeaders, urlPath)) return;
  if (await handleResources(req, res, corsHeaders, urlPath)) return;
  if (await handleUpdates(req, res, corsHeaders, urlPath)) return;
  if (await updateTargets.handleTargets(req, res, corsHeaders, urlPath)) return;
  if (await handlePortal(req, res, corsHeaders, urlPath)) return;
  urlPath = libraryRoute(req, res, urlPath);
  if (!urlPath) return;
  if (handleTradingPost(req, res, urlPath)) return;
  if (await handleGuides(req, res, corsHeaders, urlPath)) return;
  if (await handleTerms(req, res, urlPath)) return;
  if (urlPath.startsWith('/hist/') && await handleLootHistory(req,res,urlPath)) return;
  if (handleCollection(req, res, urlPath)) return;
  if (handleLootAppearance(req, res, urlPath)) return;
  if (urlPath === '/api/blue-news/editor-snapshot') return handleBlueNewsSnapshot(req,res);
  if (await handleBlueNews(req, res, corsHeaders, urlPath)) return;
  if (await handleHousingSupplies(req, res, corsHeaders, urlPath)) return;
  if (await handleHousingCommunity(req, res, corsHeaders, urlPath)) return;
  if (await handleDecorEngagement(req, res, corsHeaders, urlPath)) return;
  if (await handleWclUser(req, res)) return;

  // API: Supabase config
  const authTemplate = templateResponse(urlPath, req.method);
  if (authTemplate) {
    res.writeHead(authTemplate.status, authTemplate.headers);
    res.end(authTemplate.body);
    return;
  }
  if (urlPath === '/api/auth-email-config' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type':'application/json', 'Cache-Control':'no-store', ...corsHeaders });
    res.end(JSON.stringify(authEmailConfig(process.env, getSupabaseConfig().url)));
    return;
  }
  if (urlPath === "/api/supabase-config" && req.method === "GET") {
    const config = getSupabaseConfig();
    res.writeHead(200, { "Content-Type": "application/json", ...corsHeaders });
    res.end(JSON.stringify(config));
    return;
  }

  // 灭团研究所 P0/P1：超管内测，限公开报告与单场分析。原始事件只在任务内存中存在。
  const replayAction = /^\/api\/replay\/(access|summary|submit|status|cancel|personal)$/.exec(urlPath);
  if (replayAction && req.method === "POST") {
    const coordinatorPort = Number(process.env.REPLAY_COORDINATOR_PORT || 5000);
    if (PORT !== coordinatorPort) return replayCoordinator.forward(req,res,coordinatorPort);
    return replayRoutes.handle(req,res,replayAction[1]);
  }

  // API: WCL - /api/wcl/report-summary、/api/wcl/attendance-snapshot（任务书 #11）
  // JWT + 公会角色鉴权（owner/editor 可用，viewer/非成员 403），鉴权通过后才调 WCL API
  if (urlPath === "/api/wcl/raid-review" && req.method === "POST") {
    return handleRaidReview(req, res, corsHeaders);
  }
  if (urlPath === "/api/wcl/report-summary" && req.method === "POST") {
    handleWclRequest(req, res, corsHeaders, false);
    return;
  }
  if (urlPath === "/api/wcl/attendance-snapshot" && req.method === "POST") {
    handleWclRequest(req, res, corsHeaders, true);
    return;
  }

  // API: WCL 公会绑定与报告同步（任务书 #70 WP1）——鉴权栈同 #11，详见各处理器注释
  if (urlPath === "/api/wcl/guild-lookup" && req.method === "GET") {
    const q = Object.fromEntries(new URL(req.url, "http://x").searchParams);
    handleWclGuildLookup(req, res, corsHeaders, q);
    return;
  }
  if (urlPath === "/api/wcl/bind-guild-paste" && req.method === "POST") {
    handleWclBindPaste(req, res, corsHeaders);
    return;
  }
  if (urlPath === "/api/wcl/unbind-guild" && req.method === "POST") {
    handleWclUnbind(req, res, corsHeaders);
    return;
  }
  if (urlPath === "/api/wcl/reports" && req.method === "GET") {
    const q = Object.fromEntries(new URL(req.url, "http://x").searchParams);
    handleWclReports(req, res, corsHeaders, q);
    return;
  }
  if (urlPath === "/api/wcl/tank-evidence" && req.method === "GET") {
    handleTankEvidence(req, res, corsHeaders, new URL(req.url, "http://x").searchParams);
    return;
  }
  if (urlPath === "/api/wcl/planner-roster" && req.method === "GET") {
    handlePlannerRoster(req, res, corsHeaders, new URL(req.url, "http://x").searchParams);
    return;
  }
  if (urlPath === "/api/wcl/report-fights" && req.method === "GET") {
    const q = Object.fromEntries(new URL(req.url, "http://x").searchParams);
    handleWclReportFights(req, res, corsHeaders, q);
    return;
  }

  // API: 埋点采集 - POST /api/track（任务书 #54 WP1 / REQ-141）
  // 复刻 /api/db 同层先例（service_role 转发 PostgREST），但无鉴权无 JWT——
  // 公开采集端点，安全边界 = 白名单事件 + page 格式 + 限流 + 白名单列组装 + 恒 204。
  // 埋点永不得影响业务：任何异常/超限/非法一律 204 吞掉，自身异常 console.error 不 500。
  if (urlPath === "/api/track/window" && req.method === "GET") {
    // No user data, cookies or client-provided times. Cache the same response across the public pages.
    res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'public, max-age=60, must-revalidate'});
    res.end(JSON.stringify(visitWindow()));
    return;
  }
  if (urlPath === "/api/track" && req.method === "POST") {
    res.writeHead(204, corsHeaders);
    res.end();
    if (!publicTrackRequest(req.headers)) {
      req.resume?.();
      return;
    }
    (async () => {
      try {
        const ip = trackClientIp(req);
        // Check the fixed marker before reading a body, then require a matching
        // event below. Trial traffic cannot consume the ordinary PV/action budget.
        const quality=req.url==='/api/track?quality=1';
        if (trackRateLimited(quality?'quality:'+ip:ip)) return;
        let raw;
        try { raw = await readBody(req); } catch { return; } // 超 1MiB 硬限同样吞掉
        if (Buffer.byteLength(raw || "") > TRACK_MAX_BODY_BYTES) return;
        let body;
        try { body = JSON.parse(raw); } catch { return; }
        if (!body || typeof body !== "object") return;
        // 白名单校验：event 不在名单 / page 格式非法 → 吞掉（不入库不报错）
        if (!TRACK_EVENTS.includes(body.event)) return;
        if (quality!==body.event.startsWith('visit_') || (quality && !allowVisit(req.headers,body))) return;
        if (typeof body.page !== "string" || !TRACK_PAGE_RE.test(body.page)) return;
        if (trackPolicy.previewEvent(body.page, body.event, body.props)) return;
        let props =
          body.props && typeof body.props === "object" && !Array.isArray(body.props)
            ? body.props
            : {};
        if (JSON.stringify(props).length > TRACK_MAX_PROPS_BYTES) return;
        if (body.event === 'tab_click') {
          props = trackPolicy.navigationTarget(body.page, props);
          if (!props) return;
        }
        if (body.event.startsWith('raid_review_')) {
          if (body.page !== (body.event === 'raid_review_entry' ? 'index:home' : 'index:raid-review')) return;
          props = {};
        }
        if (body.event.startsWith('wow_token_')) {
          const {market, hours, source} = props;
          if (body.page !== 'index:home' || !tokenMarkets.includes(market)) return;
          if (body.event === 'wow_token_card_market') {
            props = {market};
          } else if (body.event === 'wow_token_source') {
            if (source !== 'official' && !(source === 'wowdata' && market === 'wow_mainline')) return;
            props = {market, source};
          } else {
            if (!tokenHours.includes(hours)) return;
            props = {market, hours};
          }
        }
        if (body.event.startsWith('decor_fx_')) {
          if (body.page !== 'index:decor') return;
          props = {};
        }
        if (body.event.startsWith('lootdrop_')) {
          if (body.page !== 'index:lootdrop') return;
          props = {}; // 副本掉落只统计动作，不保存搜索词、装备或筛选值。
        }
        if (body.event === 'home_drops_click' || body.event === 'home_rankings_click' ||
            body.event === 'home_keystone_click' || body.event === 'home_keystone_view') {
          if (body.page !== 'index:home') return;
          props = {};
        }
        if (body.event.startsWith('home_tools_') || body.event.startsWith('news_home_') ||
            ['home_news_expand','home_news_collapse'].includes(body.event)) {
          if(body.page !== 'index:home') return;
          props = {};
        }
        if (body.event.startsWith('news_archive_')) {
          if(body.page !== 'index:blue-news') return;
          props = {};
        }
        const scoped = trackPolicy.guideAndTermAction(body.page, body.event);
        if (scoped === false) return;
        if (scoped) props = {};
        if (body.event === 'library_entry') {
          if (!body.page.startsWith('index:') || body.page === 'index:collection') return;
          props = {};
        } else if (body.event.startsWith('collection_')) {
          if (body.page !== (body.event === 'collection_entry' ? 'index:home' : 'index:collection')) return;
          props = {};
        } else if (!scoped && body.page === 'index:collection' && body.event !== 'page_view') return;
        if (body.event.startsWith('shop_')) {
          const home = body.event === 'shop_visible' || body.event === 'shop_entry';
          if (body.page !== (home ? 'index:home' : body.event.startsWith('shop_admin_') ? 'index:shop-admin' : 'index:trading-post')) return;
          // 仅保存入口枚举，不接收商品、角色或分享内容。
          if (body.event === 'shop_entry') {
            if (!['all','reward','pick','return','3d','try','previous'].includes(props.target)) return;
            props = { target: props.target };
          } else props = {};
        }
        if (['home_banner_visible','home_banner_click'].includes(body.event)) {
          const {slot,position,campaign,revision,destination} = props;
          if (body.page !== 'index:home' || ![0,1,2].includes(slot) || !isGuildUuid(campaign) || !Number.isSafeInteger(revision) || revision < 1 ||
              !['internal','external'].includes(destination)) return;
          props = {slot,campaign,revision,destination};
          if ([1,2,3].includes(position)) props.position = position;
        }
        if (body.event === 'blue_news_interaction') {
          const {action,product} = props;
          if (!['visible','open','read','like','unlike','comment','delete_comment'].includes(action) ||
              !['retail','forever'].includes(product)) return;
          props = {action,product};
        }
        // uid 取 body.uid（前端显式传；WP1 不验 JWT，统计自用口径）；
        // 轻格式校验防脏值打爆 uuid 列，缺失/非法 → null
        const uid =
          typeof body.uid === "string" &&
          /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(body.uid)
            ? body.uid
            : null;
        // 只取白名单列组装行（event/page/uid/vid/ip_h/ref_dom/props），body 其余字段一律丢弃
        const row = {
          event: body.event,
          page: body.page,
          uid,
          vid: typeof body.vid === "string" && body.vid ? body.vid : null,
          ip_h: trackIpHash(ip),
          ref_dom: body.event.startsWith('visit_') ? null : trackPolicy.sourceDomain(body.ref_dom),
          props: body.event === 'page_view'
            ? {
                ...(["nga","qq","wechat","bilibili"].includes(props.utm_source) ? {utm_source:props.utm_source} : {}),
                ...(body.page === "index:trial" && props.entry === "trial_invite" ? {entry:"trial_invite"} : {})
              }
            : (["font_apply_success","raid_roster_apply"].includes(body.event) ? {} : props),
        };
        proxyToSupabase(
          "POST",
          "/rest/v1/analytics_events",
          { "content-type": "application/json", "prefer": "return=minimal" },
          JSON.stringify(row),
          (result) => {
            if (!result || result.statusCode >= 300) {
              console.error(
                "[track] 埋点写库失败 status=" + (result && result.statusCode),
                result && String(result.body).slice(0, 200)
              );
            }
          }
        );
      } catch (e) {
        console.error("[track] 埋点端点异常（已吞，不影响业务）:", e);
      }
    })();
    return;
  }

  // API: 访问统计查询 - POST /api/analytics/summary（任务书 #55 WP1 / REQ-141）
  // 两段鉴权（先声明权限要求，开发规范 §2.2）：
  //   ① 认证服务核验当前用户——未登录/无效 → 401；
  //   ② 网站超管 app_metadata.role，其他角色 → 403。
  // 站点运营数据不对普通团员暴露。通过后经 proxyToSupabase 调 RPC analytics_overview
  // （service_role；函数层已 revoke anon/authenticated，/api/db RPC 白名单亦不放行，三重防线）。
  if (urlPath === "/api/analytics/summary" && req.method === "POST") {
    (async () => {
      const send = (status, obj) => {
        res.writeHead(status, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify(obj));
      };
      try {
        const authHeader = req.headers["authorization"] || "";
        const token = authHeader.replace("Bearer ", "");
        if (!token) return send(401, { error: "未登录或登录已过期，请重新登录" });
        const user = await verifyTokenAsync(token);
        if (!user) return send(401, { error: "登录状态无效，请重新登录" });
        if (user.app_metadata?.role !== "superadmin") {
          return send(403, { error: "仅管理员可见" });
        }
        // 限流：同 uid 30 次/分（滑窗 Map，与 track 限流桶分离）
        if (analyticsSummaryRateLimited(user.id)) {
          return send(429, { error: "请求过于频繁，请稍后再试" });
        }
        let raw;
        try {
          raw = await readBody(req);
        } catch (e) {
          return send(e.statusCode || 400, { error: e.message || "无法读取请求内容" });
        }
        if (Buffer.byteLength(raw || "") > ANALYTICS_SUMMARY_MAX_BODY_BYTES) {
          return send(400, { error: "请求体超过 8KB 限制" });
        }
        let body;
        try {
          body = JSON.parse(raw);
        } catch {
          return send(400, { error: "请求体不是有效 JSON" });
        }
        if (!body || typeof body !== "object") {
          return send(400, { error: "请求体不是有效 JSON" });
        }
        // body {start, end, grain, page} 四项校验（与 RPC 同规则，非法 → 400 中文错误）
        const startMs = Date.parse(body.start);
        const endMs = Date.parse(body.end);
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
          return send(400, { error: "起止时间格式无效（需 ISO 时间串）" });
        }
        if (endMs <= startMs) {
          return send(400, { error: "结束时间必须晚于开始时间" });
        }
        if (endMs - startMs > ANALYTICS_MAX_RANGE_MS) {
          return send(400, { error: "时间范围不能超过 92 天" });
        }
        if (!ANALYTICS_GRAINS.includes(body.grain)) {
          return send(400, { error: "粒度参数无效（hour/day/week/month）" });
        }
        if (typeof body.page !== "string" || !ANALYTICS_PAGE_RE.test(body.page)) {
          return send(400, { error: "页面筛选参数无效" });
        }
        if (body.excludeSelf !== undefined && typeof body.excludeSelf !== 'boolean') {
          return send(400, {error:"本人访问筛选无效"});
        }
        const excludeSelf = body.excludeSelf === true;
        const currentVid = typeof body.currentVid === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(body.currentVid)
          ? body.currentVid : null;
        const query = {
          p_start: new Date(startMs).toISOString(), p_end: new Date(endMs).toISOString(),
          p_grain: body.grain, p_page: body.page
        };
        const summary = (rpc) => proxyToSupabase("POST", "/rest/v1/rpc/" + rpc,
          { "content-type": "application/json" }, JSON.stringify(rpc === "analytics_overview" ? query : {
            ...query, p_exclude_uid: excludeSelf ? user.id : null, p_current_vid: excludeSelf ? currentVid : null
          }), (result) => {
            if (rpc !== "analytics_overview" && result?.statusCode === 404 &&
                /"code"\s*:\s*"PGRST202"/.test(result.body)) {
              if (rpc === "analytics_overview_registrations") return summary("analytics_overview_channels");
              if (excludeSelf) return send(503, {error:"排除本人访问需要更新统计数据库。取消勾选可查看原始统计。"});
              return summary("analytics_overview"); // SQL 62 尚未部署，原统计仍可查。
            }
            if (!result || result.statusCode >= 300) {
              // RPC 失败 → 502 + console.error，不泄露内部细节
              console.error(
                "[analytics] 统计查询 RPC 失败 status=" + (result && result.statusCode),
                result && String(result.body).slice(0, 200)
              );
              return send(502, { error: "统计服务暂不可用" });
            }
            // Keep the established summary available if the optional trial RPC
            // is unavailable. Never turn an absent measurement into zeroes.
            const trial=visitWindow();
            if (!trial) {
              res.writeHead(200, { "Content-Type": "application/json", ...corsHeaders });
              return res.end(result.body);
            }
            const status=Date.now()<trial.start?'pending':Date.now()>=trial.end?'ended':'active';
            let data;
            try { data=JSON.parse(result.body); } catch { return send(502,{error:'统计数据异常'}); }
            const finish=extra=>send(200,{...data,visit_quality:{...trial,status,...extra}});
            if (status==='pending' || endMs<=trial.start || startMs>=trial.end || startMs>=Date.now()) return finish({});
            const {p_start,p_end,p_page}=query;
            proxyToSupabase('POST','/rest/v1/rpc/analytics_visitor_quality',
              {'content-type':'application/json'}, JSON.stringify({
                p_start,p_end,p_page, p_trial_start:new Date(trial.start).toISOString(),
                p_exclude_uid:excludeSelf?user.id:null, p_current_vid:excludeSelf?currentVid:null
              }), sample=>{
                let stats;
                try { if(sample?.statusCode===200) stats=JSON.parse(sample.body); } catch {}
                if (!stats?.total || !Array.isArray(stats.days)) return finish({unavailable:true});
                finish({stats});
              });
          }
        );
        summary("analytics_overview_registrations");
      } catch (e) {
        console.error("[analytics] 查询端点异常:", e);
        send(500, { error: "统计服务暂不可用" });
      }
    })();
    return;
  }

  // API: DB Proxy - /api/db/rest/v1/:table
  // 代理读写操作到 Supabase（service_role），转发前必须过 SEC-001 公会级鉴权
  if (urlPath.startsWith("/api/db/rest/v1/") && (req.method === "GET" || req.method === "POST" || req.method === "PATCH" || req.method === "DELETE")) {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.replace("Bearer ", "");

    if (!token) {
      res.writeHead(401, { "Content-Type": "application/json", ...corsHeaders });
      res.end(JSON.stringify({ message: "未登录或登录已过期，请重新登录" }));
      return;
    }

    (async () => {
      const perfT0 = Date.now();
      const user = await verifyTokenCached(token);
      const perfJwt = Date.now();
      if (!user) {
        res.writeHead(401, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ message: "登录状态无效，请重新登录" }));
        return;
      }

      const table = urlPath.replace("/api/db/rest/v1/", "").split("/")[0];
      let queryString = req.url.includes("?") ? req.url.substring(req.url.indexOf("?")) : "";
      let body;
      try {
        body = await readBody(req);
      } catch (e) {
        res.writeHead(e.statusCode || 400, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ message: e.message || "无法读取请求内容" }));
        return;
      }

      // SEC-001：公会级鉴权，失败返回 401/403 + 中文提示
      try {
        const authz = await authorizeProxyRequest(user, table, req.method, queryString, body);
        if (!authz.ok) {
          res.writeHead(authz.status, { "Content-Type": "application/json", ...corsHeaders });
          res.end(JSON.stringify({ message: authz.message }));
          return;
        }
        if (authz.joinAsViewer) {
          const joined = await joinAsViewer(authz.joinAsViewer,req.headers);
          res.writeHead(joined.status, { "Content-Type":"application/json", ...corsHeaders });
          res.end(JSON.stringify(joined.body));
          return;
        }
        if (authz.queryString) queryString = authz.queryString;
      } catch (e) {
        res.writeHead(500, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ message: "权限校验失败，请稍后重试" }));
        return;
      }
      const perfAuthz = Date.now();

      const supabasePath = `/rest/v1/${table}${queryString}`;
      const headers = req.method === 'POST' && (Object.hasOwn(guildWritePermissions,table) || ['guilds','guild_members','notifications'].includes(table))
        ? {...req.headers,prefer:'return=representation'} : req.headers;
      proxyToSupabase(req.method, supabasePath, headers, body, (result) => {
        const perfEnd = Date.now();
        // 任务书 #10：写路径分阶段计时日志（JWT 验证 / 鉴权联查 / 转发写入）
        console.log(`[perf] ${req.method} ${table} jwt=${perfJwt - perfT0}ms authz=${perfAuthz - perfJwt}ms write=${perfEnd - perfAuthz}ms total=${perfEnd - perfT0}ms`);
        // 任务书 #10 缓存失效：公会/成员写成功 → 权限可能已变更，清空角色缓存（安全优先，缓存重建代价低）
        if (result.statusCode < 300 && (table === "guild_members" || table === "guilds")) {
          roleCache.clear();
        }
        const responseHeaders = { ...corsHeaders, "Content-Type": "application/json" };

        // Forward content-range header if present
        if (result.headers["content-range"]) {
          responseHeaders["Content-Range"] = result.headers["content-range"];
        }

        res.writeHead(result.statusCode, responseHeaders);
        res.end(result.body);
      });
    })();
    return;
  }

  // API: RPC Proxy - /api/db/rpc/v1/:function_name
  // SEC-001：service_role 执行数据库函数风险高，仅放行白名单函数
  const RPC_ALLOWLIST = ["get_unread_notification_count"];
  if (urlPath.startsWith("/api/db/rpc/v1/") && req.method === "POST") {
    const authHeader = req.headers["authorization"] || "";
    const token = authHeader.replace("Bearer ", "");

    if (!token) {
      res.writeHead(401, { "Content-Type": "application/json", ...corsHeaders });
      res.end(JSON.stringify({ message: "未登录或登录已过期，请重新登录" }));
      return;
    }

    const fnName = urlPath.replace("/api/db/rpc/v1/", "").split("/")[0];
    if (!RPC_ALLOWLIST.includes(fnName)) {
      res.writeHead(403, { "Content-Type": "application/json", ...corsHeaders });
      res.end(JSON.stringify({ message: "不允许调用该函数" }));
      return;
    }

    verifyToken(token, (user) => {
      if (!user) {
        res.writeHead(401, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ message: "登录状态无效，请重新登录" }));
        return;
      }

      const supabasePath = `/rest/v1/rpc/${fnName}`;

      readBody(req).then((body) => {
        const authz = authorizeRpcPayload(user, fnName, body);
        if (!authz.ok) {
          res.writeHead(authz.status, { "Content-Type": "application/json", ...corsHeaders });
          res.end(JSON.stringify({ message: authz.message }));
          return;
        }
        proxyToSupabase("POST", supabasePath, req.headers, body, (result) => {
          const responseHeaders = { ...corsHeaders, "Content-Type": "application/json" };
          res.writeHead(result.statusCode, responseHeaders);
          res.end(result.body);
        }, token);
      }).catch((e) => {
        res.writeHead(e.statusCode || 400, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ message: e.message || "无法读取请求内容" }));
      });
    });
    return;
  }

  // API: PRD Document Download - /api/prd
  if (urlPath === "/api/prd" && req.method === "GET") {
    const prdPath = path.join(ROOT, "PRD.docx");
    fs.stat(prdPath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ error: "PRD document not found" }));
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": "attachment; filename=PRD.docx",
        "Content-Length": stats.size,
        ...corsHeaders
      });
      fs.createReadStream(prdPath).pipe(res);
    });
    return;
  }

  // API: Loot Design Document Download - /api/loot-design
  if (urlPath === "/api/loot-design" && req.method === "GET") {
    const docPath = path.join(ROOT, "public", "V2.1-装备履历模型设计方案.docx");
    fs.stat(docPath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { "Content-Type": "application/json", ...corsHeaders });
        res.end(JSON.stringify({ error: "Loot design document not found" }));
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": "attachment; filename=\"V2.1-Loot-Design.docx\"",
        "X-Original-Filename": encodeURIComponent("V2.1-装备履历模型设计方案.docx"),
        "Content-Length": stats.size,
        ...corsHeaders
      });
      fs.createReadStream(docPath).pipe(res);
    });
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", "Allow": "GET, HEAD" });
    res.end("Method Not Allowed");
    return;
  }

  if (urlPath === '/robots.txt' || urlPath === '/sitemap.xml') {
    const robots = urlPath === '/robots.txt';
    res.writeHead(200, { 'Content-Type': robots ? 'text/plain; charset=utf-8' : 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' });
    res.end(robots ? 'User-agent: *\nAllow: /\nSitemap: ' + searchOrigin + '/sitemap.xml\nSitemap: ' + searchOrigin + '/blue-news/sitemap.xml\n' :
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      [...publicSearchPaths.keys(), '/blue-news/'].map(p => '  <url><loc>' + searchOrigin + p + '</loc></url>').join('\n') + '\n</urlset>\n');
    return;
  }
  const normalizedPublicPath = urlPath.endsWith('/') ? urlPath.slice(0,-1) : urlPath + '/';
  if (urlPath !== '/' && !publicSearchPaths.has(urlPath) && publicSearchPaths.has(normalizedPublicPath)) {
    res.writeHead(308, {Location: normalizedPublicPath + req.url.slice(urlPath.length)});
    res.end();
    return;
  }
  if (urlPath === searchPages.fonts.path) urlPath = '/font-manager/index.html';
  const trialPath = searchPages.trial.path;
  if (urlPath.startsWith(trialPath)) {
    const asset = urlPath.slice(trialPath.length) || 'index.html';
    if (['index.html','story.css','story.js','chapter-turn.css','chapter-turn.js','ink-mask.png','ink-edge.png','cards.js','encounter.js','qrcode.js','qrcode-LICENSE.txt','journey-v2.css','journey-v2-scenes.js','journey-v2-profiles.js','journey-v2-model.js','journey-v2-ui.js','road.png','mist-road.mp3',...require('./lib/trialSceneFiles.cjs')].includes(asset) || /^scene-[1-6]\.webp$/.test(asset)) {
      serveFile(res, path.join(ROOT, 'design-plans', 'req175-trial', asset === 'index.html' ? 'journey.html' : asset), req);
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
    return;
  }
  // The planner's review files share a checkout with its runtime. Publish only
  // the page, scripts, styles and in-game artwork at the public tool URL.
  const tacticsPath = searchPages.tactics.path;
  if (urlPath.startsWith(tacticsPath)) {
    const asset = urlPath.slice(tacticsPath.length) || 'index.html';
    if (/^(?:index\.html|[a-z][a-z-]*\.(?:js|css)|art\/[a-z0-9_-]+\.jpg|art\/formation\/[a-z0-9_-]+\.(?:jpg|svg))$/.test(asset)) {
      serveFile(res, path.join(ROOT, 'design-plans', 'req219-tactics', asset), req);
    } else {
      res.writeHead(404);
      res.end('Not Found');
    }
    return;
  }
  const searchKey = publicSearchPaths.get(urlPath);
  if (searchKey) urlPath = '/index.html';

  const safePath = path.normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, "");
  const filePath = path.join(ROOT, safePath);

  if (!filePath.startsWith(ROOT) || !isPublicStaticFile(filePath)) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end("Not Found");
      return;
    }
    serveFile(res, filePath, req, searchKey);
  });
});

function startServer() {
  return server.listen(PORT, HOST, () => {
    const directoryPath = require('./lib/roleDirectoryPath.cjs').directoryPath();
    if (directoryPath) {
      try {
        cnRoleDirectory = bridge ? release.readDirectory(directoryPath) : require('./lib/roleDirectorySync.cjs').startDirectory(directoryPath, {
          // Show verified pages during the first build only. Later builds serve the last complete snapshot.
          partial: true,
          log: (status, ...counts) => console.info('[cn-directory]', status, ...counts)
        });
        server.once('close', () => {
          void cnRoleDirectory?.close();
          cnRoleDirectory = null;
        });
      } catch (err) {
        console.warn('[cn-directory] role index unavailable, exact realm lookup still enabled', err.code || 'config');
      }
    }
    if (bridge) {
      process.stderr.write('Release bridge listening\n');
      return; // The primary alone owns periodic collection, warming and maintenance.
    }
    void warmScripts();
    void warmPublicItemIcons(itemIcons,getSupabaseConfig()).then(result=>{
      if(result.loaded)process.stderr.write(`[item-icons] warmed ${result.loaded}, unavailable ${result.failed}\n`);
    }).catch(()=>process.stderr.write('[item-icons] warmup deferred; on-demand cache remains available\n'));
    // Collect even when nobody is viewing the homepage. Requests share the same refresh.
    void tokenMarket.read();
    const tokenTimer = setInterval(() => { void tokenMarket.read(); }, 60_000);
    tokenTimer.unref();
    server.once("close", () => clearInterval(tokenTimer));
    process.stderr.write(`Server listening on ${HOST}:${PORT}\n`);
    scheduleAnalyticsPurge(); // 任务书 #55 WP1：90 天滚动清理（10 分钟首跑 + 每 24h）
  });
}

if (require.main === module) startServer();

module.exports = {
  server, // 本地隔离验收复用相同的请求处理器，不启动定时任务。
  handlePlannerRoster,
  authorizeProxyRequest,
  authorizeRpcPayload,
  isPublicStaticFile,
  startServer,
  // 任务书 #24 WP2：仅供注入测试（scripts/verify-task24-wp2.js）直连上游代理验证连接阶段硬截止
  proxyToSupabase,
};
