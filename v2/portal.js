/* 美德少年 · 成长积分系统
   1. 完整品牌功能首页：未登录可浏览，不自动弹窗；登录/注册仅在导航入口
   2. 统一登录拦截：点任意受保护功能→当前页弹统一登录/注册窗，不跳旧版
      关闭弹窗停留原页；登录成功直达刚才点击的目标，不要求重新选择
   3. 真实鉴权：CloudBase Auth v3 /auth/v2/signin/username + 服务端 member_context
      按账号真实权限分发；家长建档复用 member_save_own；短信未上线时自助注册明确提示暂未开放
   4. 未登录绝不加载任何榜单/儿童数据；儿童资料接口由服务端 401 校验 */
(function () {
  "use strict";
  const PORTAL_BASE = "/v2";
  const $ = id => document.getElementById(id);
  const SESSION_KEY = "md-v2-session";
  const MEMBER_KEY = { family: "md-member:family", volunteer: "md-member:volunteer", staff: "md-member:staff" };
  const TARGETS = { family: "member", volunteer: "volunteer", staff: "member-admin" };
  const GATED = new Set(["total", "activity", "intro", "gallery", "signup", "archive"]);
  const LABELS = {
    home: "首页", total: "总积分榜", activity: "活动榜", intro: "活动介绍",
    gallery: "往期精彩", signup: "报名入口", archive: "成长档案"
  };

  let session = null;            // { token, ctx, username }
  let pendingTarget = "";        // 点击功能时记录的目标路由
  let modalMode = "";            // entry | choose | login | register
  let action = "login";          // login | register
  let chosenRole = "parent";     // parent | volunteer（仅界面语境，不授予权限）
  let regStep = 0, busy = false;
  let live = null, gallery = null, settings = null, dataStatus = "idle";
  let selectedActivity = null;

  /* ---------- 工具 ---------- */
  const esc = s => String(s ?? "").replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const fmtDate = v => { if (!v) return ""; const d = new Date(v + "T00:00:00"); return isNaN(d) ? v : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };
  const applyAttrs = (n, obj) => {
    for (const [k, v] of Object.entries(obj)) {
      if (v == null || v === false) continue;
      if (k === "style" && typeof v === "string") n.style.cssText = v;
      else if (k === "textContent") n.textContent = v;
      else if (k === "className") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n[k.toLowerCase()] = v;
      else n.setAttribute(k, String(v));
    }
  };
  const el = (tag, cls, ...children) => {
    const n = document.createElement(tag);
    if (cls && typeof cls === "string") n.className = cls;
    else if (cls && typeof cls === "object" && !(cls instanceof Node)) applyAttrs(n, cls);
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      if (typeof c === "object" && !(c instanceof Node)) applyAttrs(n, c);
      else n.append(c);
    }
    return n;
  };
  const icon = d => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.9");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", d); s.append(p);
    return s;
  };
  const ICONS = {
    arrow: "M4 12h16m-7-7 7 7-7 7",
    total: "M6 3h12v7a6 6 0 0 1-12 0V3Zm0 2H2v2q0 5 4.6 5M18 5h4v2q0 5-4.6 5M12 16v5m-5 0h10",
    activity: "M3 20v-6h4v6H3Zm7 0V9h4v11h-4Zm7 0V4h4v16h-4Z",
    intro: "M4 5h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M2 10h20M6 14h5m-5 3h8",
    gallery: "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 13 5-5 4 4 4-5 5 5M16 8h.1",
    signup: "M4 5h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM8 3v4m8-4v4M8 12h8m-8 3h5",
    archive: "M4 3h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM11 10a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0ZM5 17q.5-3 3.6-3t3.5 3M15 9h4m-4 4h3",
    parent: "M12 21v-7Q2 14 2 4Q12 4 12 14Q12 4 22 4Q22 14 12 14Z",
    volunteer: "M12 20.5S3.5 15 3.5 9.2a4.6 4.6 0 0 1 8.5-2.4 4.6 4.6 0 0 1 8.5 2.4c0 5.8-8.5 11.3-8.5 11.3Z",
    eye: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z",
    eyeOff: "M3 3l18 18M10.6 5.7A10.8 10.8 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a18 18 0 0 1-3.2 3.9M6.6 6.8A17.7 17.7 0 0 0 2 12s3.6 6.5 10 6.5a10.6 10.6 0 0 0 4-.8M9.9 9.9a3 3 0 0 0 4.2 4.2"
  };
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), 2200);
  }

  /* ---------- 真实请求 ---------- */
  async function request(path, params, signin = false, token = "") {
    if (typeof GW !== "string" || typeof PUBLISHABLE_KEY !== "string" || PUBLISHABLE_KEY.startsWith("__"))
      throw new Error("登录服务暂不可用，请联系工作人员。");
    const cancel = new AbortController();
    const timeout = setTimeout(() => cancel.abort(), 22000);
    try {
      const r = await fetch(GW + path, {
        method: "POST", cache: "no-store", credentials: "omit", redirect: "error",
        signal: cancel.signal,
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + (signin ? PUBLISHABLE_KEY : token) },
        body: JSON.stringify(params)
      });
      const result = await r.json().catch(() => null);
      if (signin && r.status === 429) throw new Error("请求太频繁，请稍后再试。");
      if (!r.ok || !result || (signin && result.error_code)) {
        if (signin && path.startsWith("/auth/v1/")) {
          if (path === "/auth/v1/verification") throw new Error("暂时无法发送验证码，请稍后重试或使用已有账号登录。");
          if (path.endsWith("/verify")) throw new Error("验证码有误或已过期，请重新输入或获取新验证码。");
          throw new Error("未能完成手机号验证，请重新获取验证码或联系活动工作人员。");
        }
        if (signin) throw new Error("登录失败，请检查用户名和密码。");
        if (r.status === 401) { clearSession(); throw new Error("登录已过期，请重新登录。"); }
        const message = String(result?.message || "");
        if (/^[\u4e00-\u9fff，。、；：！【】（）/＋\-0-9\s]{2,85}$/.test(message)) throw new Error(message);
        throw new Error(r.status === 403 ? "此账号暂无该入口权限。" : "操作未能确认，请刷新核对后再试。");
      }
      return result;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("连接超时，请检查网络后重试。");
      if (e instanceof TypeError) throw new Error("暂时无法连接登录服务，请检查网络。");
      throw e;
    } finally { clearTimeout(timeout); }
  }
  const rpc = (name, p = {}, token) => request("/v1/rdb/rest/rpc/" + name, p, false, token || session?.token || "");

  /* ---------- 会话 ---------- */
  function rolesOf(ctx) {
    const r = [];
    if (ctx?.parent === true) r.push("family");
    if (ctx?.volunteer === true) r.push("volunteer");
    if (ctx?.staff === true) r.push("staff");
    return r;
  }
  function saveSession(token, ctx, username) {
    session = { token, ctx, username: username || "" };
    try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(session)); } catch (_) {}
    // 同步供三端工作台使用（令牌仅存会话存储）
    Object.keys(MEMBER_KEY).forEach(k => sessionStorage.removeItem(MEMBER_KEY[k]));
    const roles = rolesOf(ctx);
    if (roles.length === 1) sessionStorage.setItem(MEMBER_KEY[roles[0]], token);
    syncNavAuth();
  }
  function clearSession() {
    session = null;
    try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {}
    Object.values(MEMBER_KEY).forEach(k => { try { sessionStorage.removeItem(k); } catch (_) {} });
    syncNavAuth();
  }
  async function restoreSession() {
    let raw;
    try { raw = sessionStorage.getItem(SESSION_KEY); } catch (_) { return; }
    if (!raw) return;
    let saved;
    try { saved = JSON.parse(raw); } catch (_) { clearSession(); return; }
    if (!saved?.token) { clearSession(); return; }
    try {
      const ctx = await rpc("member_context", {}, saved.token);
      if (!rolesOf(ctx).length) throw new Error("no role");
      session = { token: saved.token, ctx, username: saved.username || "" };
      const roles = rolesOf(ctx);
      if (roles.length === 1) sessionStorage.setItem(MEMBER_KEY[roles[0]], saved.token);
      syncNavAuth();
    } catch (_) { clearSession(); }
  }
  function syncNavAuth() {
    const b = $("navAuth");
    if (session) {
      b.classList.add("logged");
      b.textContent = "已登录 · 退出";
    } else {
      b.classList.remove("logged");
      b.textContent = "登录 / 注册";
    }
  }

  /* ---------- 首页渲染 ---------- */
  function yayaRig(cls) {
    return el("div", cls || "yaya-hero", { "aria-hidden": "true" },
      el("img", "part body", { src: "assets/yaya-walk/body.png", alt: "" }),
      el("img", "part eyes", { src: "assets/yaya-walk/eyes.png", alt: "" }),
      el("img", "part leaf", { src: "assets/yaya-walk/leaf.png", alt: "" }));
  }
  function featureCard(key, title, desc) {
    const card = el("button", "feature");
    card.type = "button";
    card.style.setProperty("--i", String(["total", "activity", "intro", "gallery", "signup", "archive"].indexOf(key)));
    card.dataset.gate = key;
    card.append(
      el("span", "fi", icon(ICONS[key])),
      el("h3", "", title),
      el("p", "", desc),
      el("span", "go", "›"));
    return card;
  }
  function homePage() {
    const hero = el("section", "hero",
      el("div", "hero-copy",
        el("p", "eyebrow", "公益实践 · 成长可见"),
        el("h1", "", "让每一次参与，", el("br"), el("em", "", "都有迹可循"), "。"),
        el("p", "hero-lead", "从报名、参加活动，到记录公益积分与成长档案。陪孩子把每一份善意，走成看得见的成长。"),
        el("div", "hero-actions",
          (() => { const b = el("button", "btn-primary", "查看活动与报名", el("span", "arr", "→")); b.type = "button"; b.dataset.gate = "signup"; return b; })(),
          (() => { const b = el("button", "btn-ghost", "查看成长积分", el("span", "arr", "→")); b.type = "button"; b.dataset.gate = "total"; return b; })())),
      el("div", "hero-art",
        el("span", "stage-glow"),
        el("span", "stage-ring"),
        el("span", "stage-ground"),
        yayaRig(),
        el("span", "float-chip c1", el("span", "dot"), "累计 ", el("b", "", "成长积分"), " 实时记录"),
        el("span", "float-chip c2", el("span", "dot"), el("b", "", "芽芽"), " 陪你一起成长")));

    const stats = el("section", "stats-strip", { id: "statsStrip", hidden: true },
      el("div", "stat", el("div", "num", "—"), el("div", "lbl", "上榜少年")),
      el("div", "stat", el("div", "num", "—"), el("div", "lbl", "公益活动")),
      el("div", "stat", el("div", "num", "—"), el("div", "lbl", "积分记录")));

    const features = el("section", "section",
      el("div", "section-head",
        el("p", "eyebrow", "探索"),
        el("h2", "", "孩子成长的每一步"),
        el("p", "", "从积分榜单到往期活动，从报名参与到成长档案，清晰记录每一次公益实践。")),
      el("div", "feature-grid",
        featureCard("total", "总积分榜", "所有活动的累计公益积分与排名"),
        featureCard("activity", "活动榜", "按单场活动查看孩子的参与积分"),
        featureCard("intro", "活动介绍", "了解美德少年活动与积分规则"),
        featureCard("gallery", "往期精彩", "回看活动照片与精彩瞬间"),
        featureCard("signup", "报名入口", "查看最新活动通知与报名方式"),
        featureCard("archive", "成长档案", "查看自己孩子的积分与成长报告")));

    const journey = el("section", "section",
      el("div", "journey",
        el("div", "journey-copy",
          el("p", "eyebrow", "成长路径"),
          el("h2", "", "把善意，变成看得见的成长"),
          el("p", "", "每一次报名、每一场活动、每一分积累，都会被认真记录，汇成孩子专属的成长轨迹。")),
        el("div", "steps",
          el("div", "step", el("div", "sn", "01"), el("b", "", "报名参与"), el("small", "", "查看活动通知，加入公益实践")),
          el("div", "step", el("div", "sn", "02"), el("b", "", "记录积分"), el("small", "", "工作人员记录参与与公益积分")),
          el("div", "step", el("div", "sn", "03"), el("b", "", "成长可见"), el("small", "", "在成长档案里回看每一份进步")))));

    return el("div", "", hero, stats, features, journey);
  }

  /* ---------- 公开内容数据（仅登录后加载） ---------- */
  function displayScore(x) { return String(Number(Number(x).toFixed(2))); }
  function hashCode(s) { return [...String(s)].reduce((a, c) => (a << 5) - a + c.charCodeAt(0) | 0, 0); }
  const AVATAR_BG = ["#e9f6d7", "#fdf0d5", "#e4f3ee", "#f5e9e2", "#e8eef8", "#f2ecd9"];
  function totals(activityId = null) {
    if (!live) return [];
    const rows = live.children.filter(c => c.active !== false && (c.participant_type || "child") === "child")
      .map(c => ({ child: c, points: 0, activities: new Set(), count: 0 }));
    const map = new Map(rows.map(r => [r.child.id, r]));
    live.ledger.forEach(l => {
      if (activityId && l.activityId !== activityId) return;
      const r = map.get(l.childId); if (!r) return;
      r.points += Number(l.points) || 0; r.activities.add(l.activityId); r.count++;
    });
    return rows.filter(r => r.count > 0 && r.points > 0)
      .map(r => ({ ...r, points: Number(r.points.toFixed(2)), activities: r.activities.size }))
      .sort((a, b) => b.points - a.points || a.child.name.localeCompare(b.child.name, "zh-CN"));
  }
  const rankAt = (rows, i) => rows.findIndex(r => r.points === rows[i].points) + 1;
  async function ensureContentData() {
    if (dataStatus === "ready") return true;
    if (dataStatus === "loading") return false;
    dataStatus = "loading";
    try {
      if (window.MeideCloud?.configured()) live = await window.MeideCloud.loadPublic();
    } catch (_) {}
    try { const r = await fetch("data/gallery.json", { cache: "no-store" }); if (r.ok) gallery = await r.json(); } catch (_) {}
    try { const r = await fetch("data/settings.json", { cache: "no-store" }); if (r.ok) settings = await r.json(); } catch (_) {}
    dataStatus = "ready";
    return true;
  }
  function fillStats() {
    const strip = $("statsStrip"); if (!strip || !live || !session) { if (strip) strip.hidden = true; return; }
    const nums = strip.querySelectorAll(".num");
    const vals = [totals().length, live.activities.length, live.ledger.length];
    nums.forEach((n, i) => { n.textContent = String(vals[i]); });
    strip.hidden = false;
  }

  /* ---------- 功能视图 ---------- */
  function viewHead(title) {
    return el("div", "view-head",
      el("h1", "", title),
      (() => { const b = el("button", "crumb", "‹ 返回首页"); b.type = "button"; b.dataset.nav = "home"; return b; })());
  }
  function rankingView(isActivity) {
    const acts = live?.activities || [];
    if (isActivity && !selectedActivity) selectedActivity = acts[0]?.id || null;
    const act = isActivity ? acts.find(a => a.id === selectedActivity) : null;
    const rows = (isActivity && !act) ? [] : totals(isActivity ? act.id : null);
    const card = el("div", "panel-card");
    const top = el("div", "link-row", { style: "justify-content:space-between;margin-bottom:8px" });
    if (isActivity && acts.length) {
      const sel = el("select", "search", { style: "max-width:340px", id: "actSel", "aria-label": "选择活动榜" });
      acts.forEach(a => { const o = el("option", "", [fmtDate(a.date), a.title].filter(Boolean).join(" · ")); o.value = a.id; if (a.id === selectedActivity) o.selected = true; sel.append(o); });
      sel.onchange = () => { selectedActivity = sel.value; renderView(); };
      top.append(sel);
    } else {
      top.append(el("span", "", { style: "font-size:13px;color:var(--muted)" }, isActivity ? "暂无活动" : "所有活动的累计积分"));
    }
    top.append(el("span", "", { style: "font-size:12.5px;color:var(--muted)" }, `上榜 ${rows.length} 人`));
    card.append(top);

    if (rows.length) {
      const order = rows.length < 3 ? rows.map((_, i) => i) : [1, 0, 2];
      const cls = rows.length < 3 ? ["first", "second"] : ["second", "first", "third"];
      const podium = el("div", "podium");
      order.forEach((idx, i) => {
        const r = rows[idx]; if (!r) { podium.append(el("div")); return; }
        const ava = el("div", "ava", esc(r.child.name.slice(0, 1)));
        ava.style.background = AVATAR_BG[Math.abs(hashCode(r.child.id)) % AVATAR_BG.length];
        podium.append(el("div", `podium-item ${cls[i]}`,
          el("div", "medal", rankAt(rows, idx)), ava,
          el("strong", "", esc(r.child.name)),
          el("div", "sc", displayScore(r.points), " 分"),
          el("div", "mt", "参与 ", r.activities, " 场活动")));
      });
      card.append(podium);
    }

    const search = el("input", "search", { type: "search", id: "rankSearch", placeholder: "搜索孩子姓名", "aria-label": "搜索孩子姓名" });
    const empty = el("div", "empty", "", { hidden: true });
    const table = el("table", "rank-table",
      el("thead", "", el("tr", "", el("th", "", "排名"), el("th", "", "姓名"), el("th", "", "参与活动"), el("th", "", "积分"))),
      el("tbody", "", rows.map((r, i) => el("tr", { "data-name": esc(r.child.name) },
        el("td", "", el("span", "rank-num", String(rankAt(rows, i)).padStart(2, "0"))),
        el("td", "", esc(r.child.name)),
        el("td", "", "参加 ", r.activities, " 场"),
        el("td", "score", displayScore(r.points), " 分")))));
    search.oninput = () => {
      const q = search.value.trim(); let m = 0;
      table.querySelectorAll("tbody tr").forEach(tr => { const ok = tr.dataset.name.includes(q); tr.hidden = !ok; if (ok) m++; });
      empty.hidden = !(rows.length && m === 0);
      const pod = card.querySelector(".podium"); if (pod) pod.hidden = !!q;
    };
    card.append(el("div", "search-row", search), empty, table);
    return el("div", "", viewHead(isActivity ? "活动榜" : "总积分榜"), card);
  }
  function introView() {
    const card = el("div", "panel-card info-block",
      el("h3", "", "参加美德少年活动"),
      el("p", "", "孩子在活动中参与实践、完成任务，工作人员会记录每一次参与和获得的公益积分。积分与成长记录可在成长档案中查看，公开榜单展示脱敏后的累计积分。"),
      el("div", "link-row",
        (() => { const b = el("button", "btn-primary", "查看活动与报名", el("span", "arr", "→")); b.type = "button"; b.dataset.gate = "signup"; return b; })(),
        (() => { const b = el("button", "btn-ghost", "查看总积分榜"); b.type = "button"; b.dataset.gate = "total"; return b; })()));
    return el("div", "", viewHead("活动介绍"), card);
  }
  function galleryView() {
    const photos = (gallery || []).filter(g => g && g.cover && !g.cover.includes("placeholder"));
    const card = el("div", "panel-card");
    if (photos.length) {
      card.append(el("div", "gallery-grid", photos.map(g => el("article", "photo-card",
        el("div", "photo-thumb", el("img", { src: esc(g.cover), alt: "" })),
        el("div", "photo-body", el("h3", "", esc(g.title || "活动照片")),
          el("p", "", (g.date ? fmtDate(g.date) + " · " : "") + esc(g.desc || "")))))));
    } else {
      card.append(el("div", "empty", "暂无已发布的活动照片"),
        yayaRig("mini-yaya"));
    }
    return el("div", "", viewHead("往期精彩"), card);
  }
  function signupView() {
    const url = settings?.registrationUrl || "";
    const notice = el("div", "notice", el("strong", "", "活动通知"),
      el("p", "", settings?.announcement || "暂无新的活动通知，请留意工作人员发布的活动信息。"));
    const row = el("div", "link-row");
    if (/^https?:\/\//i.test(url)) {
      const a = el("a", "btn-primary", "打开报名推文", el("span", "arr", "→"));
      a.href = esc(url); a.target = "_blank"; a.rel = "noopener noreferrer";
      const copy = el("button", "btn-ghost", "复制链接"); copy.type = "button";
      copy.onclick = async () => { try { await navigator.clipboard.writeText(url); toast("链接已复制"); } catch (_) { toast("复制失败，请手动复制"); } };
      row.append(a, copy);
    } else {
      row.append(el("p", "", { style: "font-size:13.5px;color:var(--muted)" }, "暂无开放报名的活动"));
    }
    const card = el("div", "panel-card info-block", notice, row);
    return el("div", "", viewHead("报名入口"), card);
  }
  function loadingView() {
    return el("div", "", viewHead(LABELS[currentRoute()] || "加载中"),
      el("div", "panel-card", el("div", "empty", "正在读取最新内容…")));
  }

  /* ---------- 路由与登录拦截 ---------- */
  const currentRoute = () => (location.hash || "#/home").replace(/^#\//, "").split("?")[0] || "home";
  function goHome() {
    if (location.hash !== "#/home") location.hash = "#/home";
    else renderView();
  }
  function handleRoute() {
    const route = currentRoute();
    syncNav(route);
    if (!GATED.has(route)) { renderView(); return; }
    if (!session) {
      // 未登录直达深层功能路由：留在原页（首页）并弹统一登录窗，不渲染受保护内容
      pendingTarget = route;
      if (location.hash !== "#/home") history.replaceState(null, "", "#/home");
      renderView();
      openModal("login");
      return;
    }
    pendingTarget = "";
    renderView();
  }
  function syncNav(route) {
    document.querySelectorAll("#nav a").forEach(a => {
      a.classList.toggle("active", a.getAttribute("href") === "#/" + route);
    });
  }
  function renderView() {
    const route = currentRoute();
    if (!GATED.has(route)) { $("view").replaceChildren(homePage()); return; }
    if (!session) { $("view").replaceChildren(homePage()); return; }
    if (dataStatus !== "ready") {
      $("view").replaceChildren(loadingView());
      ensureContentData().then(() => {
        if (session && GATED.has(currentRoute())) { fillStats(); renderView(); }
      });
      return;
    }
    let node;
    switch (route) {
      case "total": node = rankingView(false); break;
      case "activity": node = rankingView(true); break;
      case "intro": node = introView(); break;
      case "gallery": node = galleryView(); break;
      case "signup": node = signupView(); break;
      case "archive": node = null; break;
      default: node = homePage();
    }
    if (route === "archive") {
      // 成长档案 = 真实家庭工作台，需家长权限，直接按真实角色进入
      if (session.ctx?.parent === true) {
        sessionStorage.setItem(MEMBER_KEY.family, session.token);
        location.assign(`${PORTAL_BASE}/member/`);
      } else {
        $("view").replaceChildren(viewHead("成长档案"),
          el("div", "panel-card info-block",
            el("h3", "", "需要家长账号"),
            el("p", "", "成长档案仅对已开通的家长账号开放。当前账号未开通家庭权限，请联系工作人员核实，或使用家长账号重新登录。"),
            (() => { const b = el("button", "btn-ghost", "切换账号登录"); b.type = "button"; b.onclick = () => clearSession(); return b; })()));
      }
      return;
    }
    $("view").replaceChildren(node);
    fillStats();
  }

  /* ---------- 统一登录 / 注册弹窗 ---------- */
  const modal = () => $("authModal");
  function openModal(mode = "login") {
    pendingTarget = pendingTarget || "";
    modalMode = mode;
    showModalView(mode);
    if (!modal().open) modal().showModal();
  }
  function closeModal() {
    if (modal().open) modal().close();
    // 关闭弹窗：清除待办目标，停留当前页，恢复访客态
    pendingTarget = "";
    if (location.hash !== "#/home" && !session) history.replaceState(null, "", "#/home");
    if (!session) renderView();
  }
  function showModalView(mode) {
    modalMode = mode;
    const b = $("modalBody");
    if (mode === "entry") {
      b.replaceChildren(
        el("h2", "", "登录或注册"),
        el("div", "entry-actions",
          (() => { const x = el("button", "btn-primary", "登录"); x.type = "button"; x.id = "mLogin"; return x; })()),
        el("div", "auth-foot",
          el("span", "foot-note", "还没有账号？"),
          el("button", "linkbtn under", "点此注册", { type: "button", id: "mRegister" })));
      $("mLogin").onclick = () => { action = "login"; showModalView("choose"); };
      $("mRegister").onclick = () => { action = "register"; showModalView("choose"); };
    } else if (mode === "choose") {
      b.replaceChildren(
        (() => { const x = el("button", "back", "‹ 返回"); x.type = "button"; x.id = "mBack"; return x; })(),
        el("h2", "", action === "login" ? "登录" : "注册"),
        el("div", "role-cards",
          roleCard("parent", "我是家长", "查看孩子的积分与成长记录"),
          roleCard("volunteer", "我是志愿者", "记录活动现场的参与与表现")));
      $("mBack").onclick = () => showModalView("entry");
      b.querySelectorAll(".role-card[data-role]").forEach(c => {
        c.onclick = () => {
          chosenRole = c.dataset.role;
          showModalView(action === "login" ? "login" : "register");
        };
      });
    } else if (mode === "login") {
      showLoginForm();
    } else if (mode === "register") {
      showRegisterForm();
    }
  }
  function roleCard(role, title, desc) {
    const c = el("button", "role-card", { "data-role": role });
    c.type = "button";
    c.append(
      el("span", "rc-icon", icon(ICONS[role])),
      el("span", "", el("b", "", title), el("small", "", desc)),
      el("span", "rc-arrow", "›"));
    return c;
  }
  function showLoginForm() {
    const b = $("modalBody");
    const user = el("input", { id: "mUser", type: "text", required: true, autocomplete: "username", autocapitalize: "none", spellcheck: "false", maxLength: "100", placeholder: "请输入用户名" });
    const pass = el("input", { id: "mPass", type: "password", required: true, autocomplete: "current-password", placeholder: "请输入密码" });
    const toggle = el("button", "pw-toggle", { type: "button", id: "mPwToggle", "aria-label": "显示密码" });
    const submit = el("button", "btn-primary", { type: "submit", id: "mSubmit" });
    const msg = el("div", "msg", { id: "mMsg", role: "alert", "aria-live": "polite" });
    const form = el("form", "",
      el("div", "field", el("label", { for: "mUser" }, "用户名"), el("div", "input-wrap", user)),
      el("div", "field", el("label", { for: "mPass" }, "密码"), el("div", "input-wrap", pass, toggle)),
      submit, msg);
    form.onsubmit = e => { e.preventDefault(); doLogin(user.value.trim(), pass.value, msg, submit); };
    toggle.replaceChildren(icon(ICONS.eye));
    toggle.onclick = () => { const show = pass.type === "password"; pass.type = show ? "text" : "password"; toggle.replaceChildren(icon(show ? ICONS.eyeOff : ICONS.eye)); };
    const label = chosenRole === "volunteer" ? "志愿者登录" : "家长登录";
    b.replaceChildren(
      el("button", "back", "‹ 返回选择身份", { onclick: () => showModalView("choose") }),
      el("h2", "", label),
      form,
      el("div", "auth-foot",
        el("span", "foot-note", "还没有账号？"),
        el("button", "linkbtn under", "点此注册", { type: "button", onclick: () => { action = "register"; showModalView("choose"); } })));
    setSubmitLoading(submit, false);
    setTimeout(() => user.focus(), 100);
  }
  function setSubmitLoading(btn, on, text = "登录") {
    btn.disabled = on;
    btn.replaceChildren(on ? el("span", "spinner") : el("span", "", text), on ? null : icon(ICONS.arrow));
    const svg = btn.querySelector("svg"); if (svg) svg.classList.add("arr");
  }
  async function doLogin(username, password, msg, submit) {
    if (busy) return;
    if (!username || !password) { msg.textContent = "请填写用户名和密码。"; return; }
    msg.textContent = ""; busy = true; setSubmitLoading(submit, true);
    try {
      const j = await request("/auth/v2/signin/username", { username, password }, true);
      const token = j.access_token || j.data?.session?.access_token;
      if (!token) throw new Error("登录失败，请检查用户名和密码。");
      const ctx = await rpc("member_context", {}, token);
      if (!rolesOf(ctx).length) throw new Error("此账号尚未开通对应入口权限，请联系管理员核实。");
      $("mPass").value = "";
      onAuthed(token, ctx, username);
    } catch (err) {
      msg.textContent = err.message || "暂时无法完成登录，请稍后重试。";
      $("mPass")?.focus();
    } finally { busy = false; setSubmitLoading(submit, false); }
  }
  function onAuthed(token, ctx, username) {
    saveSession(token, ctx, username);
    const target = pendingTarget;
    closeModal();
    if (target && target !== "archive") {
      // 直达刚才点击的目标功能，不要求重新选择身份
      location.hash = "#/" + target;
      handleRoute();
      toast(`已进入${LABELS[target]}`);
      return;
    }
    if (target === "archive") {
      location.hash = "#/archive";
      handleRoute();
      return;
    }
    // 从导航「登录/注册」进入：按真实权限分发到对应工作台
    const roles = rolesOf(ctx);
    if (roles.length === 1) {
      sessionStorage.setItem(MEMBER_KEY[roles[0]], token);
      location.assign(`${PORTAL_BASE}/${TARGETS[roles[0]]}/`);
      return;
    }
    showRoleDispatch(ctx, token, roles);
  }
  function showRoleDispatch(ctx, token, roles) {
    const b = $("modalBody");
    const list = el("div", "role-cards");
    const names = { family: "家长成长空间", volunteer: "志愿者工作台", staff: "工作人员后台" };
    const descs = { family: "查看孩子的积分与成长记录", volunteer: "记录现场参与与表现", staff: "查找家庭、统筹活动" };
    roles.forEach(r => {
      const c = roleCard(r, names[r], descs[r]);
      c.onclick = () => { sessionStorage.setItem(MEMBER_KEY[r], token); location.assign(`${PORTAL_BASE}/${TARGETS[r]}/`); };
      list.append(c);
    });
    b.replaceChildren(el("h2", "", "选择进入的工作台"), list);
    if (!modal().open) modal().showModal();
  }

  /* ---------- 家长注册：手机号验证码 + 自设密码 → 完善孩子信息 ----------
     短信开关与后端 cloudbase/member/live/index.html 一致（FAMILY_SMS_ENABLED）。
     未上线时明确显示「验证码功能暂未开放」，绝不伪造验证、绝不以工作人员分发账号冒充自助注册。 */
  const SMS_ON = typeof FAMILY_SMS_ENABLED !== "undefined" && FAMILY_SMS_ENABLED === true;
  const grades = ["未入学", "幼儿园小班", "幼儿园中班", "幼儿园大班", "小学1年级", "小学2年级", "小学3年级", "小学4年级", "小学5年级", "小学6年级", "初一", "初二", "初三", "高一", "高二", "高三", "其他"];
  const sources = ["微信公众号/朋友圈", "学校或老师推荐", "社区活动", "商场/线下公益活动", "亲友推荐", "其他"];
  const fields = {};
  let regToken = "", regChallenge = null, regNextSendAt = 0;
  const SMS_CLOSED_TIP = "短信验证码功能暂未开放，暂不支持自助注册。已有账号请直接使用原用户名和密码登录。";
  const SMS_CLOSED_SHORT = "短信验证码功能暂未开放，暂不支持家长自助注册。";
  function mkField(label, type, opts = {}) {
    const input = el("input", { type });
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.maxLength) input.maxLength = opts.maxLength;
    if (opts.required) input.required = true;
    if (opts.autocomplete) input.autocomplete = opts.autocomplete;
    if (opts.inputMode) input.inputMode = opts.inputMode;
    if (opts.pattern) input.pattern = opts.pattern;
    return { wrap: el("div", "field", label ? el("label", "", label) : null, el("div", "input-wrap", input)), input };
  }
  function mkSelect(label, options) {
    const s = el("select", {});
    options.forEach(o => { const op = el("option", "", o); op.value = o; s.append(op); });
    return { wrap: el("div", "field", el("label", "", label), s), input: s };
  }
  function gradeFromBirth(value) {
    if (!value) return null;
    const birth = new Date(value + "T00:00:00");
    if (isNaN(birth.valueOf())) return null;
    const now = new Date();
    const ref = new Date(now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1, 8, 1);
    let age = ref.getFullYear() - birth.getFullYear();
    if (birth.getMonth() > 8 || (birth.getMonth() === 8 && birth.getDate() > 1)) age--;
    if (age < 3) return "未入学";
    if (age === 3) return "幼儿园小班";
    if (age === 4) return "幼儿园中班";
    if (age === 5) return "幼儿园大班";
    if (age <= 11) return "小学" + (age - 5) + "年级";
    if (age === 12) return "初一";
    if (age === 13) return "初二";
    if (age === 14) return "初三";
    if (age === 15) return "高一";
    if (age === 16) return "高二";
    if (age === 17) return "高三";
    return "其他";
  }
  function setRegMsg(t) { const n = $("mRegMsg"); if (n) { n.textContent = t || ""; n.className = t ? "msg" : ""; } }
  function renderRegStage() {
    const box = $("mRegBox");
    const steps = el("div", "reg-steps", [0, 1].map(i => el("span", i <= regStep ? "on" : "")));
    const stage = el("div", "reg-stage"), nav = el("div", "reg-nav");
    if (regStep === 0) {
      if (!SMS_ON) stage.append(el("div", "sms-notice", SMS_CLOSED_SHORT));
      const send = el("button", "sms-send", { type: "button", id: "mSendSms" });
      send.textContent = "获取验证码";
      const otpWrap = el("div", "field", el("label", "", "短信验证码"), el("div", "sms-line", fields.otp.input, send));
      const pwToggle = el("button", "pw-toggle", { type: "button", "aria-label": "显示密码" });
      pwToggle.replaceChildren(icon(ICONS.eye));
      pwToggle.onclick = () => { const show = fields.pass.input.type === "password"; fields.pass.input.type = show ? "text" : "password"; pwToggle.replaceChildren(icon(show ? ICONS.eyeOff : ICONS.eye)); };
      const passWrap = el("div", "field", el("label", "", "设置密码"), el("div", "input-wrap", fields.pass.input, pwToggle));
      stage.append(el("h3", "", "手机号注册"), fields.phone.wrap, otpWrap, passWrap);
      const next = el("button", "btn-primary", "下一步 · 完善孩子信息"); next.type = "button";
      next.onclick = verifyAndContinue;
      nav.append(next);
      const foot = el("div", "auth-foot",
        el("span", "foot-note", "已有账号？"),
        el("button", "linkbtn under", "点此登录", { type: "button", onclick: () => { action = "login"; showModalView("choose"); } }));
      box.replaceChildren(steps, stage, nav, foot);
      $("mSendSms").onclick = sendSmsCode;
      return;
    }
    stage.append(el("h3", "", "完善孩子信息"),
      fields.parentName.wrap, fields.source.wrap,
      fields.childName.wrap, el("div", "two", fields.childBirth.wrap, fields.childGrade.wrap), fields.childSchool.wrap);
    const prev = el("button", "btn-outline", "上一步"), next = el("button", "btn-primary", "完成注册");
    prev.type = "button"; next.type = "button";
    prev.onclick = () => { setRegMsg(""); regStep = 0; renderRegStage(); };
    next.onclick = submitChildProfile;
    nav.append(prev, next);
    box.replaceChildren(steps, stage, nav);
  }
  async function sendSmsCode() {
    if (busy) return;
    if (!SMS_ON) return setRegMsg(SMS_CLOSED_TIP);
    const phone = fields.phone.input.value.trim();
    if (!/^1[3-9]\d{9}$/.test(phone)) return setRegMsg("请输入 11 位中国大陆手机号。");
    if (Date.now() < regNextSendAt) return setRegMsg("请稍后再获取验证码。");
    setRegMsg(""); busy = true;
    const btn = $("mSendSms"), label = btn.textContent; btn.disabled = true; btn.textContent = "发送中…";
    try {
      const number = "+86 " + phone;
      const info = await request("/auth/v1/verification", { phone_number: number }, true);
      if (!info.verification_id) throw new Error("暂时无法发送验证码，请稍后再试。");
      regChallenge = { id: info.verification_id, existing: info.is_user === true, number };
      regNextSendAt = Date.now() + 60000;
      fields.phone.input.value = phone; fields.phone.input.readOnly = true; fields.otp.input.value = "";
      setRegMsg("验证码已发送，请查收短信。");
      btn.textContent = "重新发送";
      const tick = () => {
        if (!btn.isConnected) return;
        const left = Math.ceil((regNextSendAt - Date.now()) / 1000);
        btn.disabled = left > 0 || busy;
        btn.textContent = left > 0 ? left + " 秒后重发" : "重新发送";
        if (left > 0) setTimeout(tick, 1000);
      };
      tick(); fields.otp.input.focus();
    } catch (e) {
      setRegMsg(e.message || "暂时无法发送验证码，请稍后重试或使用已有账号登录。");
      btn.textContent = label; btn.disabled = false;
    } finally { busy = false; }
  }
  async function verifyAndContinue() {
    if (busy) return;
    if (!SMS_ON) return setRegMsg(SMS_CLOSED_TIP);
    const phone = fields.phone.input.value.trim(), code = fields.otp.input.value.trim(), pass = fields.pass.input.value;
    if (!/^1[3-9]\d{9}$/.test(phone)) return setRegMsg("请输入 11 位中国大陆手机号。");
    if (!regChallenge || regChallenge.number !== "+86 " + phone) return setRegMsg("请先获取短信验证码。");
    if (!/^\d{6}$/.test(code)) return setRegMsg("请输入 6 位短信验证码。");
    if (pass.length < 6) return setRegMsg("请自行设置至少 6 位的登录密码。");
    setRegMsg(""); busy = true;
    const btn = $("mRegBox").querySelector(".reg-nav .btn-primary");
    const label = btn.textContent; btn.disabled = true; btn.textContent = "验证中…";
    try {
      const { id, number, existing } = regChallenge;
      const v = await request("/auth/v1/verification/verify", { verification_id: id, verification_code: code }, true);
      if (!v.verification_token) throw new Error("验证码无效，请重新获取。");
      const auth = existing
        ? await request("/auth/v1/signin", { username: number, verification_token: v.verification_token }, true)
        : await request("/auth/v1/signup", { phone_number: number, verification_token: v.verification_token, verification_code: code, password: pass }, true);
      const token = auth.access_token || auth.data?.session?.access_token;
      if (!token) throw new Error("未能完成手机号验证，请重新获取验证码。");
      regToken = token;
      regStep = 1; setRegMsg(""); renderRegStage();
    } catch (e) {
      setRegMsg(e.message || "未能完成手机号验证，请重新获取验证码。");
      btn.disabled = false; btn.textContent = label;
    } finally { busy = false; }
  }
  async function submitChildProfile() {
    if (busy) return;
    if (!SMS_ON || !regToken) return setRegMsg(SMS_CLOSED_TIP);
    if (!fields.parentName.input.value.trim()) return setRegMsg("请填写家长真实姓名。");
    if (!fields.childName.input.value.trim()) return setRegMsg("请填写孩子姓名。");
    if (!fields.childBirth.input.value) return setRegMsg("请填写孩子出生日期。");
    if (!fields.childSchool.input.value.trim()) return setRegMsg("请填写就读学校，未上学可填「未入学」。");
    setRegMsg(""); busy = true;
    const btn = $("mRegBox").querySelector(".reg-nav .btn-primary");
    const label = btn.textContent; btn.disabled = true; btn.textContent = "提交中…";
    try {
      const birthday = fields.childBirth.input.value;
      const d = new Date(birthday + "T00:00:00Z");
      let ageNum = 0;
      if (Number.isFinite(d.valueOf())) {
        const now = new Date(); ageNum = now.getFullYear() - d.getUTCFullYear();
        if (now.getMonth() + 1 < d.getUTCMonth() + 1) ageNum--;
        ageNum = Math.max(0, Math.min(25, ageNum));
      }
      const band = ageNum <= 3 ? "0-3" : ageNum <= 6 ? "4-6" : ageNum <= 9 ? "7-9" : ageNum <= 12 ? "10-12" : ageNum <= 15 ? "13-15" : ageNum <= 18 ? "16-18" : "18+";
      await rpc("member_save_own", {
        p_parent_name: fields.parentName.input.value.trim(),
        p_parent_contact: fields.phone.input.value.trim(),
        p_source: fields.source.input.value,
        p_children: [{ name: fields.childName.input.value.trim(), birthday, age: ageNum, ageBand: band,
          school: fields.childSchool.input.value.trim(), grade: fields.childGrade.input.value }],
        p_revision: 0
      }, regToken);
      sessionStorage.setItem(MEMBER_KEY.family, regToken);
      location.assign(`${PORTAL_BASE}/member/`);
    } catch (e) {
      setRegMsg(e.message || "注册未能完成，请稍后重试。");
      btn.disabled = false; btn.textContent = label; busy = false;
    }
  }
  function showRegisterForm() {
    const b = $("modalBody");
    if (chosenRole === "volunteer") {
      b.replaceChildren(
        el("button", "back", "‹ 返回选择身份", { onclick: () => showModalView("choose") }),
        el("h2", "", "志愿者注册"),
        el("div", "reg-note", "志愿者账号由工作人员核实后开通并发放用户名与密码。"),
        el("div", "auth-foot", el("button", "linkbtn", "已有志愿者账号，去登录 ›", { type: "button", onclick: () => { action = "login"; showModalView("choose"); } })));
      return;
    }
    fields.phone = mkField("手机号", "tel", { placeholder: "请输入 11 位手机号", maxLength: 11, autocomplete: "tel-national", inputMode: "numeric", required: true });
    fields.otp = mkField("", "text", { placeholder: "6 位验证码", maxLength: 6, autocomplete: "one-time-code", inputMode: "numeric" });
    fields.otp.input.id = "mOtp";
    fields.pass = mkField("", "password", { placeholder: "请自行设置登录密码", autocomplete: "new-password", required: true });
    fields.pass.input.id = "mRegPass";
    fields.parentName = mkField("家长真实姓名", "text", { placeholder: "请输入监护人姓名", maxLength: 40, required: true });
    fields.source = mkSelect("您从哪里了解到我们？", sources);
    fields.childName = mkField("孩子姓名", "text", { placeholder: "请输入孩子姓名", maxLength: 40, required: true });
    fields.childBirth = mkField("出生日期", "date", { required: true });
    fields.childGrade = mkSelect("当前年级", grades);
    fields.childBirth.input.addEventListener("change", () => {
      const grade = gradeFromBirth(fields.childBirth.input.value);
      if (grade) fields.childGrade.input.value = grade;
    });
    fields.childSchool = mkField("就读学校", "text", { placeholder: "尚未上学请填「未入学」", maxLength: 100, required: true });
    fields.childSchool.input.value = "未入学";
    regStep = 0; regToken = ""; regChallenge = null; regNextSendAt = 0;
    const box = el("div", { id: "mRegBox" });
    const msg = el("div", "msg", { id: "mRegMsg", role: "alert", "aria-live": "polite" });
    b.replaceChildren(
      el("button", "back", "‹ 返回选择身份", { onclick: () => showModalView("choose") }),
      el("div", "", box),
      msg);
    renderRegStage();
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    // 导航与汉堡
    const nav = $("nav"), menu = $("menuBtn");
    const setNav = open => { nav.classList.toggle("open", open); menu.setAttribute("aria-expanded", String(open)); };
    menu.onclick = () => setNav(!nav.classList.contains("open"));
    nav.addEventListener("click", e => { if (e.target.closest("a")) setNav(false); });
    document.addEventListener("pointerdown", e => { if (!nav.contains(e.target) && !menu.contains(e.target)) setNav(false); });

    // 弹窗关闭
    $("modalClose").onclick = closeModal;
    modal().onclick = e => { if (e.target === modal()) closeModal(); };
    modal().oncancel = e => { e.preventDefault(); closeModal(); };

    // 导航「登录 / 注册」或「已登录 · 退出」
    $("navAuth").onclick = () => {
      if (session) {
        clearSession(); dataStatus = "idle"; live = gallery = settings = null;
        pendingTarget = ""; goHome(); toast("已退出登录");
      } else {
        pendingTarget = ""; action = "login"; openModal("entry");
      }
    };

    // 所有 data-gate / data-nav 入口
    document.addEventListener("click", e => {
      const gate = e.target.closest("[data-gate]");
      if (gate) {
        e.preventDefault();
        const key = gate.dataset.gate;
        if (!GATED.has(key)) return;
        if (!session) { pendingTarget = key; action = "login"; openModal("entry"); return; }
        location.hash = "#/" + key;
        handleRoute();
        return;
      }
      const nv = e.target.closest("[data-nav]");
      if (nv) { e.preventDefault(); goHome(); }
    });
    window.addEventListener("hashchange", handleRoute);
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bind();
    syncNavAuth();
    await restoreSession();
    handleRoute();
    // 已登录后，首页统计可在后台加载（仅聚合数字，不涉及个人资料明细展示）
    if (session) ensureContentData().then(() => fillStats());
  });
})();
