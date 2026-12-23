/* 美德少年 · 登录 / 注册门户逻辑
   - 真实 CloudBase Auth v3 用户名密码登录（/auth/v2/signin/username）
   - 登录后由服务端 member_context 返回真实权限，再分发到对应工作台
   - 不按用户选择的身份授予权限；短信验证码待审核时保留现有登录与现场开通，不做假登录/假注册 */
(function () {
  "use strict";
  const PORTAL_BASE = "/v2";
  const $ = id => document.getElementById(id);
  const targetOf = key => `${PORTAL_BASE}/${key}/`;
  const portals = {
    family:   { key: "member",       name: "家长成长空间", desc: "查看孩子的参与记录、公益积分与成长报告" },
    volunteer:{ key: "volunteer",    name: "志愿者工作台", desc: "按本场分工记录孩子的参与和表现" },
    staff:    { key: "member-admin", name: "工作人员后台", desc: "查找家庭、统筹活动、审核成长记录" }
  };
  const sessionKey = role => "md-member:" + ({ parent: "family", volunteer: "volunteer", staff: "staff" }[role]);
  let mode = "parent", view = "login", busy = false;

  function el(tag, cls, ...children) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.append(...children.flat().filter(c => c != null && c !== false));
    return n;
  }
  const icon = (d, cls = "") => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.9");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    s.setAttribute("aria-hidden", "true"); if (cls) s.setAttribute("class", cls);
    const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", d); s.append(p);
    return s;
  };
  const ICONS = {
    eye: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z",
    eyeOff: "M3 3l18 18M10.6 5.7A10.8 10.8 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a18 18 0 0 1-3.2 3.9M6.6 6.8A17.7 17.7 0 0 0 2 12s3.6 6.5 10 6.5a10.6 10.6 0 0 0 4-.8M9.9 9.9a3 3 0 0 0 4.2 4.2",
    arrow: "M4 12h16m-7-7 7 7-7 7",
    info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5m0-8h.1",
    seed: "M12 21v-7Q2 14 2 4Q12 4 12 14Q12 4 22 4Q22 14 12 14Z",
    heart: "M12 20.5S3.5 15 3.5 9.2a4.6 4.6 0 0 1 8.5-2.4 4.6 4.6 0 0 1 8.5 2.4c0 5.8-8.5 11.3-8.5 11.3Z",
    users: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 20v-1.5a3.5 3.5 0 0 0-2.6-3.4M15.5 4.6a3.5 3.5 0 0 1 0 6.8"
  };

  function setMsg(text, ok = false) {
    const box = $("msg");
    box.textContent = text || "";
    box.className = text ? ("msg" + (ok ? " ok" : "")) : "";
  }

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
        if (signin) throw new Error("登录失败，请检查用户名和密码。");
        if (r.status === 401) throw new Error("登录已过期，请重新登录。");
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
  const rpc = (name, p = {}, token) => request("/v1/rdb/rest/rpc/" + name, p, false, token);

  function switchMode(next) {
    mode = next;
    $("seg").dataset.mode = mode;
    for (const b of $("seg").querySelectorAll("button"))
      b.setAttribute("aria-selected", String(b.dataset.mode === mode));
    setMsg("");
    $("user").placeholder = mode === "volunteer" ? "请输入志愿者用户名" : "请输入用户名";
  }

  function switchView(next) {
    view = next;
    $("topseg").dataset.view = view;
    for (const b of $("topseg").querySelectorAll("button"))
      b.setAttribute("aria-selected", String(b.dataset.view === view));
    setMsg("");
    $("viewLogin").hidden = view !== "login";
    $("viewRegister").hidden = view !== "register";
    if (view === "register") renderRegister($("regSeg").dataset.mode || "parent");
  }

  function renderRegister(role) {
    $("regSeg").dataset.mode = role;
    for (const b of $("regSeg").querySelectorAll("button"))
      b.setAttribute("aria-selected", String(b.dataset.mode === role));
    const data = role === "volunteer" ? {
      title: "注册志愿者账号",
      desc: "志愿者账号用于活动现场记录孩子的参与与表现。",
      steps: [
        ["登记", "联系所在活动负责人，登记姓名与联系电话。"],
        ["开通", "由工作人员核实后发放志愿者用户名与初始密码。"],
        ["开始", "使用发放的账号密码登录，进入志愿者工作台。"]
      ]
    } : {
      title: "注册家长账号",
      desc: "家长账号用于查看孩子的参与记录、公益积分与成长报告。",
      steps: [
        ["现场核对", "在活动签到处找工作人员，核对监护人身份和联系电话。"],
        ["领取账号", "领取工作人员发放的用户名与初始密码。"],
        ["关联孩子", "一个家庭账号可以添加多个孩子，各自记录积分与成长。"]
      ]
    };
    const box = $("regBox");
    box.replaceChildren(
      el("div", "reg-card",
        el("h3", "", data.title),
        el("p", "", data.desc),
        el("ol", "reg-steps", data.steps.map(([b, s], i) =>
          el("li", "", el("span", "n", String(i + 1)), el("span", "", el("b", "", b), el("small", "", s))))),
        el("div", "reg-status", icon(ICONS.info),
          el("span", "", "线上自助注册（短信验证码）尚待审核开通，当前账号由工作人员现场核实发放；暂不提供无法提交的注册表单。"))
      )
    );
  }

  function goByContext(ctx, token, chosen) {
    const allowed = [];
    if (ctx.parent === true) allowed.push("family");
    if (ctx.volunteer === true) allowed.push("volunteer");
    if (ctx.staff === true) allowed.push("staff");
    if (!allowed.length) {
      setMsg("该账号尚未开通对应入口权限，请联系管理员核实。");
      return;
    }
    const needed = ({ parent: "family", volunteer: "volunteer" })[chosen];
    if (!allowed.includes(needed)) {
      setMsg(chosen === "volunteer" ? "此账号不是志愿者账号，请切换为「家长」登录或联系管理员。"
                                     : "此账号不是家长账号，请切换为「志愿者」登录或联系管理员。");
      return;
    }
    if (allowed.length === 1) {
      sessionStorage.setItem(sessionKey(allowed[0]), token);
      location.assign(targetOf(portals[allowed[0]].key));
      return;
    }
    const list = el("div", "role-list");
    for (const role of allowed) {
      const p = portals[role];
      const b = el("button", "role-btn",
        el("span", "ri", icon(role === "family" ? ICONS.seed : role === "volunteer" ? ICONS.heart : ICONS.users)),
        el("span", "", el("b", "", p.name), el("small", "", p.desc))
      );
      b.type = "button";
      b.onclick = () => {
        sessionStorage.setItem(sessionKey(role), token);
        location.assign(targetOf(p.key));
      };
      list.append(b);
    }
    $("viewLogin").hidden = true;
    let roles = $("viewRoles");
    if (!roles) {
      roles = el("div", "view", { id: "viewRoles" });
      $("viewRegister").after(roles);
    }
    roles.hidden = false;
    roles.replaceChildren(
      el("p", "kicker", "ACCOUNT ACCESS"),
      el("h2", "", "选择进入的工作台"),
      el("p", "sub", "以下入口由账号的真实权限开放。"),
      list,
      el("div", "auth-foot", el("button", "linkbtn", "返回", () => {
        roles.hidden = true; $("viewLogin").hidden = false;
      }))
    );
  }

  function setLoading(on) {
    busy = on;
    const b = $("submit");
    b.disabled = on;
    b.replaceChildren(on ? el("span", "spinner") : el("span", "", "登录"),
      on ? null : icon(ICONS.arrow, "arrow"));
  }

  function bind() {
    $("topseg").querySelectorAll("button").forEach(b => b.onclick = () => { if (!busy) switchView(b.dataset.view); });
    $("seg").querySelectorAll("button").forEach(b => b.onclick = () => { if (!busy) switchMode(b.dataset.mode); });
    $("regSeg").querySelectorAll("button").forEach(b => b.onclick = () => renderRegister(b.dataset.mode));
    $("toLogin").onclick = () => switchView("login");
    $("pwToggle").onclick = () => {
      const i = $("pass"), show = i.type === "password";
      i.type = show ? "text" : "password";
      $("pwToggle").replaceChildren(icon(show ? ICONS.eyeOff : ICONS.eye));
      $("pwToggle").setAttribute("aria-label", show ? "隐藏密码" : "显示密码");
    };
    $("form").onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      const username = $("user").value.trim(), password = $("pass").value;
      if (!username || !password) { setMsg("请填写用户名和密码。"); return; }
      setMsg(""); setLoading(true);
      try {
        const j = await request("/auth/v2/signin/username", { username, password }, true);
        const token = j.access_token || j.data?.session?.access_token;
        if (!token) throw new Error("登录失败，请检查用户名和密码。");
        $("pass").value = "";
        const ctx = await rpc("member_context", {}, token);
        goByContext(ctx, token, mode);
      } catch (err) {
        setMsg(err.message || "暂时无法完成登录，请稍后重试。");
        $("pass").focus();
      } finally { setLoading(false); }
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("pwToggle").replaceChildren(icon(ICONS.eye));
    switchMode("parent");
    renderRegister("parent");
    bind();
  });
})();
