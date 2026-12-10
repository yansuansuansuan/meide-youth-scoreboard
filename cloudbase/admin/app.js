/* 美德少年积分录入 —— 网关版前端
   登录：CloudBase 用户名+密码（access_token 仅存 sessionStorage 会话级）
   所有业务读写：HTTPS 网关 → PG 数据库函数（服务端校验权限/幂等/事务） */
"use strict";

const $ = (id) => document.getElementById(id);
const show = (id) => ["screen-login", "screen-pending", "screen-main"].forEach(s => $(s).hidden = (s !== id));
const escapeHtml = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"})[c]);

let token = sessionStorage.getItem("md_token") || null;
let me = null;
let activities = [];
let selectedChild = null, selectedActivity = null, delta = 0, saving = false, currentIdemKey = null, searchTimer = null;

/* ---------- 服务不可用兜底 ---------- */
let svcDown = false;
function markServiceDown(text) {
  svcDown = true;
  const b = $("svcBanner");
  if (!b) return;
  if (text) $("svcBannerMsg").textContent = text;
  b.hidden = false;
}
function markServiceUp() {
  if (!svcDown) return;
  svcDown = false;
  const b = $("svcBanner");
  if (b) b.hidden = true;
}
/* 判断是否属于“云端整体不可用”（额度耗尽 / 实例隔离 / 函数欠费） */
function isServiceDown(status, text) {
  if (status >= 500) return true;
  const s = String(text || "");
  return /InsufficientBalance|Isolated|FUNCTIONS_INVOCATION_FAILED|instance status must be Running|tenant.*isolat/i.test(s);
}

async function api(path, { method = "GET", auth = true, body = null } = {}) {
  const headers = { "Content-Type": "application/json" };
  const bearer = auth ? token : PUBLISHABLE_KEY;
  if (bearer) headers["Authorization"] = "Bearer " + bearer;
  let res;
  try {
    res = await fetch(GW + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    markServiceDown("网络无法连接云端，请检查网络后刷新重试。");
    throw new Error("网络无法连接云端服务");
  }
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch (e) { json = { raw: text }; }
  if (isServiceDown(res.status, text)) {
    markServiceDown("云端服务暂时不可用，请稍后重试或联系管理员。");
  } else if (res.status === 200) {
    markServiceUp();
  }
  return { status: res.status, json };
}
const rpc = (fn, params) => api(`/v1/rdb/rest/rpc/${fn}`, { method: "POST", body: params })
  .then(r => {
    if (r.status === 401) { logout(); throw new Error("登录已过期，请重新登录"); }
    if (r.status < 200 || r.status >= 300) {
      throw new Error((r.json && (r.json.message || r.json.error_description)) || `云端请求失败（${r.status}）`);
    }
    return r.json;
  });

/* ---------- 启动 ---------- */
async function boot() {
  if (!token) { show("screen-login"); return; }
  try {
    const r = await api("/auth/v2/user/me", { auth: true });
    const u = r.json && (r.json.user || (r.json.data && r.json.data.user));
    if (r.status !== 200 || !u) { logout(); return; }
    const prof = await rpc("register_profile", { p_name: u.username || "志愿者" });
    me = prof;
    enterMain();
  } catch (e) {
    // 服务不可用 / 会话过期：不要卡在加载页
    show("screen-login");
    if (!svcDown) $("loginMsg").textContent = "自动登录失败：" + (e.message || e) + "，请重新登录";
  }
}

function logout() {
  token = null; sessionStorage.removeItem("md_token"); me = null;
  clearTimeout(searchTimer);
  $("userbox").hidden = true;
  $("adminCard").hidden = true; $("btnNewActivity").hidden = true;
  $("newActivityBox").hidden = true;
  $("pendingUsers").textContent = "";
  $("loginPwd").value = "";
  $("userName").textContent = ""; $("userRole").textContent = "";
  $("historyList").textContent = "";
  $("childSearch").value = ""; $("suggest").textContent = "";
  $("newChildBox").hidden = true; $("childCard").hidden = true; $("pointCard").hidden = true;
  $("noteInput").value = ""; $("customDelta").value = "";
  selectedChild = null; selectedActivity = null; activities = []; delta = 0; currentIdemKey = null;
  updateDelta();
  show("screen-login");
}

/* ---------- 登录 / 注册 ---------- */
$("btnLogin").onclick = async () => {
  const username = $("loginName").value.trim(), password = $("loginPwd").value;
  if (!username || !password) { $("loginMsg").textContent = "请填写用户名和密码"; return; }
  $("loginMsg").textContent = "登录中…";
  try {
    const r = await api("/auth/v2/signin/username", { auth: false, body: { username, password } });
    const j = r.json;
    const at = j && (j.access_token || (j.data && j.data.session && j.data.session.access_token));
    if (svcDown) { $("loginMsg").textContent = "云端服务暂停中，暂时无法登录（数据未丢失）。"; return; }
    if (r.status !== 200 || !at) { $("loginMsg").textContent = "登录失败：" + ((j && (j.error_description || j.message)) || "用户名或密码错误"); return; }
    token = at; sessionStorage.setItem("md_token", token);
    const prof = await rpc("register_profile", { p_name: username });
    me = prof;
    $("loginMsg").textContent = "";
    enterMain();
  } catch (e) {
    $("loginMsg").textContent = "登录失败：" + (e.message || e);
  }
};
$("loginPwd").addEventListener("keydown", e => { if (e.key === "Enter") $("btnLogin").click(); });
$("btnLogout").onclick = () => { if (!saving) logout(); };

/* ---------- 待激活 ---------- */
$("btnRefreshPending").onclick = async () => {
  const prof = await rpc("register_profile", { p_name: (me && me.name) || "志愿者" });
  me = prof; enterMain();
};

/* ---------- 主界面 ---------- */
function enterMain() {
  $("userName").textContent = me.name || me.uid;
  $("userRole").textContent = me.role === "admin" ? "管理员" : me.role === "pending" ? "待激活" : "志愿者";
  $("userbox").hidden = false;
  const isAdmin = me.role === "admin";
  $("btnNewActivity").hidden = !isAdmin; $("adminCard").hidden = !isAdmin;
  $("newActivityBox").hidden = true;
  if (me.role === "pending") { show("screen-pending"); return; }
  show("screen-main");
  if (isAdmin) loadUsers();
  loadActivities();
}

/* ---------- 活动 ---------- */
async function loadActivities() {
  const r = await api("/v1/rdb/rest/md_public_activities?select=activityId,name,date,status&order=date.desc", { auth: true });
  if (r.status !== 200) { alert("活动加载失败"); return; }
  activities = (r.json || []).map(a => ({ id: a.activityId, name: a.name, date: a.date, status: a.status }));
  const sel = $("activitySelect"); sel.innerHTML = "";
  if (!activities.length) sel.innerHTML = "<option value=''>暂无活动，请先新建</option>";
  else activities.forEach(a => { const o = document.createElement("option"); o.value = a.id; o.textContent = `${a.name}（${a.date}）`; sel.appendChild(o); });
  onActivityChange();
}
function onActivityChange() { selectedActivity = activities.find(a => a.id === $("activitySelect").value) || null; }
$("activitySelect").onchange = onActivityChange;
$("btnNewActivity").onclick = () => { $("newActivityBox").hidden = !$("newActivityBox").hidden; };
$("btnCreateActivity").onclick = async () => {
  const name = $("naName").value.trim(), date = $("naDate").value;
  if (!name || !date) { alert("请填写活动名称和日期"); return; }
  const r = await rpc("create_activity", { p_name: name, p_date: date, p_location: $("naLoc").value.trim() });
  $("newActivityBox").hidden = true; $("naName").value = ""; $("naLoc").value = "";
  await loadActivities();
  $("activitySelect").value = r.activity.id; onActivityChange();
};

/* ---------- 儿童搜索 / 新增 ---------- */
$("childSearch").oninput = () => {
  clearTimeout(searchTimer);
  const kw = $("childSearch").value.trim();
  if (!kw) { $("suggest").innerHTML = ""; $("newChildBox").hidden = true; return; }
  searchTimer = setTimeout(() => doSearch(kw), 250);
};
async function doSearch(kw) {
  const r = await rpc("search_children", { p_keyword: kw });
  const list = r.children || [];
  const ul = $("suggest"); ul.innerHTML = "";
  list.forEach(c => {
    const li = document.createElement("li");
    li.innerHTML = `<span>${escapeHtml(c.name)}${c.isTest ? " <i style='color:#bbb'>[测试]</i>" : ""}</span><span class="pts">${Number(c.totalPoints).toFixed(2)} 分</span>`;
    li.onclick = () => selectChild(c);
    ul.appendChild(li);
  });
  $("newChildBox").hidden = list.some(c => c.name === kw);
  $("ncKeyword").textContent = kw;
  if (!$("newChildBox").hidden) $("ncName").value = kw;
}
function selectChild(c) {
  selectedChild = c;
  $("suggest").innerHTML = ""; $("childSearch").value = c.name; $("newChildBox").hidden = true;
  $("childCard").hidden = false;
  $("ccName").textContent = c.name + (c.isTest ? "（测试）" : "");
  $("ccTotal").textContent = Number(c.totalPoints).toFixed(2) + " 分";
  $("ccId").textContent = "唯一ID: " + c.id;
  $("pointCard").hidden = false;
}
$("btnNotThis").onclick = () => {
  selectedChild = null; delta = 0; updateDelta();
  $("childCard").hidden = true; $("pointCard").hidden = true; $("childSearch").value = ""; $("childSearch").focus();
};
$("btnAddChild").onclick = async () => {
  const name = $("ncName").value.trim();
  if (!name) { alert("请填写儿童姓名"); return; }
  const r = await rpc("add_child", { p_name: name, p_is_test: $("ncTest").checked });
  if (r.existed) alert("该姓名已有档案，直接复用（唯一ID不变）");
  selectChild(r.child);
};

/* ---------- 加扣分 ---------- */
document.querySelectorAll(".qbtn").forEach(b => {
  b.onclick = () => { delta = +(+b.dataset.d).toFixed(2); $("customDelta").value = ""; updateDelta(b); };
});
$("btnUseCustom").onclick = () => {
  const v = Math.round(parseFloat($("customDelta").value) * 100) / 100;
  if (!isFinite(v) || v === 0) { alert("请输入非 0 积分，最多两位小数"); return; }
  delta = v; updateDelta();
};
$("btnClearDelta").onclick = () => { delta = 0; updateDelta(); };
function updateDelta(activeBtn) {
  document.querySelectorAll(".qbtn").forEach(b => b.classList.toggle("active", b === activeBtn));
  $("deltaRow").hidden = delta === 0;
  $("deltaVal").textContent = (delta > 0 ? "+" : "") + delta.toFixed(2) + " 分";
}
$("btnSave").onclick = async () => {
  if (saving) return;
  if (!selectedActivity) { showSave("请先选择活动", false); return; }
  if (!selectedChild) { showSave("请先选择儿童", false); return; }
  if (delta === 0) { showSave("请选择或填入本次积分变化", false); return; }
  saving = true; $("btnSave").disabled = true;
  if (!currentIdemKey) currentIdemKey = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
  try {
    const r = await rpc("record_points", { p_child_id: selectedChild.id, p_activity_id: selectedActivity.id, p_delta: delta, p_note: $("noteInput").value.trim(), p_idem_key: currentIdemKey });
    selectedChild.totalPoints = r.totalPoints;
    $("ccTotal").textContent = Number(r.totalPoints).toFixed(2) + " 分";
    showSave(`✅ 已保存到云数据库：${selectedChild.name} ${delta > 0 ? "+" : ""}${delta.toFixed(2)} 分，累计 ${Number(r.totalPoints).toFixed(2)} 分`, true);
    addHistory(selectedChild.name, delta, r.totalPoints);
    delta = 0; updateDelta(); $("noteInput").value = ""; currentIdemKey = null;
  } catch (e) {
    showSave("❌ 保存失败：" + (e.message || e) + "。可点击重试（不会重复计分）。", false);
  } finally { saving = false; $("btnSave").disabled = false; }
};
function showSave(msg, okFlag) {
  const p = $("saveMsg");
  p.textContent = msg; p.className = "save-msg " + (okFlag ? "ok" : "bad");
  if (okFlag) setTimeout(() => { if (p.textContent === msg) p.textContent = ""; }, 6000);
}
function addHistory(name, d, total) {
  const div = document.createElement("div"); div.className = "h-item";
  const t = new Date().toLocaleTimeString("zh-CN");
  div.innerHTML = `<span>${t} · ${escapeHtml(name)}</span><span>${escapeHtml(selectedActivity.name)}</span><b class="${d > 0 ? "up" : "down"}">${d > 0 ? "+" : ""}${d.toFixed(2)}</b><span>累计 ${Number(total).toFixed(2)}</span>`;
  $("historyList").prepend(div);
}

/* ---------- 管理员 ---------- */
async function loadUsers() {
  const box = $("pendingUsers");
  try {
    const r = await rpc("admin_list_users", {});
    box.innerHTML = "";
    (r.users || []).forEach(u => {
      const div = document.createElement("div"); div.className = "u-item";
      div.innerHTML = `<span>${escapeHtml(u.name || u.username)}${u.isStudent ? "（大学生志愿者）" : ""} · ${u.role === "pending" ? "待激活" : u.role === "admin" ? "管理员" : "志愿者"}</span>`;
      if (u.role === "pending") {
        const b = document.createElement("button");
        b.className = "ghost-btn small"; b.textContent = "激活为志愿者";
        b.onclick = async () => { await rpc("admin_set_role", { p_target_uid: u.uid, p_role: "volunteer" }); loadUsers(); };
        div.appendChild(b);
      }
      box.appendChild(div);
    });
  } catch (e) { box.textContent = "加载失败：" + e.message; }
}

boot();
