/* 美德少年 · 成长积分系统门户逻辑
   - 左：芽芽沿成长路径行走；公开内容入口可直接点击查看
   - 右：登录 / 注册入口 → 点击后才弹出「我是家长 / 我是志愿者」身份选择
   - 真实 CloudBase Auth v3 用户名密码登录 + 服务端 member_context 按真实权限分发
   - 家长注册复用真实三步建档表单（member_save_own），不做假注册 */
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
  let action = "", chosenRole = "", busy = false, regStep = 0;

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
    arrow: "M4 12h16m-7-7 7 7-7 7"
  };

  function setMsg(id, text, ok = false) {
    const b = $(id); if (!b) return;
    b.textContent = text || "";
    b.className = text ? ("msg" + (ok ? " ok" : "")) : "";
  }
  function show(name) {
    for (const v of ["viewEntry", "viewChoose", "viewLogin", "viewRegister"])
      $(v).hidden = v !== name;
  }

  /* ---------- 芽芽沿成长路径行走 ---------- */
  function startWalk() {
    const road = $("roadLine"), walker = $("walker"), scene = $("pathScene");
    if (!road || !walker || !scene) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const p = road.getPointAtLength(road.getTotalLength() * .5);
      walker.style.transform = `translate(${p.x}px, ${p.y - 64}px)`;
      return;
    }
    const total = road.getTotalLength();
    const align = () => {
      const r = scene.getBoundingClientRect(), box = walker.getBoundingClientRect();
      return { sx: r.width / 600, sy: r.height / 300, ox: box.width / 2, oy: box.height * .86 };
    };
    let scale = align();
    addEventListener("resize", () => { scale = align(); }, { passive: true });
    const duration = 11000;
    let start = null;
    function frame(t) {
      if (start == null) start = t;
      const u = ((t - start) % duration) / duration;
      const p = road.getPointAtLength(total * u);
      walker.style.transform = `translate(${p.x * scale.sx - scale.ox}px, ${p.y * scale.sy - scale.oy}px)`;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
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

  /* ---------- 视图流程 ---------- */
  function openChoose(kind) {
    action = kind;
    $("chooseTitle").textContent = kind === "login" ? "登录" : "注册";
    $("chooseSub").textContent = "请选择你的身份";
    show("viewChoose");
  }
  function openLogin(role) {
    chosenRole = role;
    $("loginTitle").textContent = role === "volunteer" ? "志愿者登录" : "家长登录";
    $("loginSub").textContent = role === "volunteer" ? "使用志愿者账号登录工作台" : "使用家庭账号查看孩子的成长记录";
    setMsg("msg", "");
    show("viewLogin");
    setTimeout(() => $("user").focus(), 120);
  }

  function setLoading(on) {
    busy = on;
    const b = $("submit");
    b.disabled = on;
    b.replaceChildren(on ? el("span", "spinner") : el("span", "", "登录"),
      on ? null : icon(ICONS.arrow, "arrow"));
  }

  function goByContext(ctx, token, chosen) {
    const allowed = [];
    if (ctx.parent === true) allowed.push("family");
    if (ctx.volunteer === true) allowed.push("volunteer");
    if (ctx.staff === true) allowed.push("staff");
    if (!allowed.length) { setMsg("msg", "该账号尚未开通对应入口权限，请联系管理员核实。"); return; }
    const needed = chosen === "volunteer" ? "volunteer" : "family";
    if (!allowed.includes(needed)) {
      setMsg("msg", chosen === "volunteer"
        ? "此账号不是志愿者账号，请返回选择「我是家长」或联系管理员。"
        : "此账号不是家长账号，请返回选择「我是志愿者」或联系管理员。");
      return;
    }
    if (allowed.length === 1) {
      sessionStorage.setItem(sessionKey(allowed[0]), token);
      location.assign(targetOf(portals[allowed[0]].key));
      return;
    }
    const origCards = $("viewChoose").querySelectorAll(".role-card[data-role]");
    origCards.forEach(c => c.remove());
    const list = el("div", "role-cards");
    for (const role of allowed) {
      const p = portals[role];
      const b = el("button", "role-card",
        el("span", "rc-icon", icon(role === "family" ? "M12 21v-7Q2 14 2 4Q12 4 12 14Q12 4 22 4Q22 14 12 14Z"
          : role === "volunteer" ? "M12 20.5S3.5 15 3.5 9.2a4.6 4.6 0 0 1 8.5-2.4 4.6 4.6 0 0 1 8.5 2.4c0 5.8-8.5 11.3-8.5 11.3Z"
          : "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20")),
        el("span", "", el("b", "", p.name), el("small", "", p.desc)),
        el("span", "rc-arrow", "›"));
      b.type = "button";
      b.onclick = () => { sessionStorage.setItem(sessionKey(role), token); location.assign(targetOf(p.key)); };
      list.append(b);
    }
    $("chooseTitle").textContent = "选择进入的工作台";
    $("chooseSub").textContent = "以下入口由账号的真实权限开放";
    show("viewChoose");
    $("viewChoose").querySelector(".role-cards").replaceWith(list);
  }

  /* ---------- 家长注册：真实三步建档表单 ---------- */
  const grades = ["未入学","幼儿园小班","幼儿园中班","幼儿园大班","小学1年级","小学2年级","小学3年级","小学4年级","小学5年级","小学6年级","初一","初二","初三","高一","高二","高三","其他"];
  const sources = ["微信公众号/朋友圈","学校或老师推荐","社区活动","商场/线下公益活动","亲友推荐","其他"];
  const fields = {};
  function mkField(label, type, opts = {}) {
    const input = el("input", "", null);
    input.type = type;
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.maxLength) input.maxLength = opts.maxLength;
    if (opts.required) input.required = true;
    const wrap = el("div", "field", el("label", "", label), el("div", "input-wrap", input));
    return { wrap, input };
  }
  function mkSelect(label, options) {
    const s = el("select", "reg-select");
    for (const o of options) { const op = el("option", "", o); op.value = o; s.append(op); }
    const wrap = el("div", "field", el("label", "", label), s);
    return { wrap, input: s };
  }

  function renderRegStage() {
    const box = $("regBox");
    const steps = el("div", "reg-steps", [0,1,2].map(i => el("span", i <= regStep ? "on" : "")));
    const stage = el("div", "reg-stage");
    const nav = el("div", "reg-nav");
    if (regStep === 0) {
      stage.append(
        el("h3", "", "家长信息"),
        el("p", "hint", "留下能联系到你的方式，用于家庭建档与活动核验。"),
        fields.parentName.wrap, fields.parentContact.wrap, fields.source.wrap
      );
      const next = el("button", "btn-primary", "下一步 · 孩子资料");
      next.type = "button";
      next.onclick = () => {
        if (!fields.parentName.input.value.trim()) return setMsg("regMsg", "请填写家长真实姓名。");
        if (fields.parentContact.input.value.trim().replace(/\D/g, "").length < 7) return setMsg("regMsg", "请填写有效的联系电话。");
        setMsg("regMsg", ""); regStep = 1; renderRegStage();
      };
      nav.append(next);
    } else if (regStep === 1) {
      stage.append(
        el("h3", "", "孩子资料"),
        el("p", "hint", "一个家庭账号可添加多个孩子，各自记录积分与成长。"),
        fields.childName.wrap,
        el("div", "two", fields.childBirth.wrap, fields.childGrade.wrap),
        fields.childSchool.wrap
      );
      const prev = el("button", "btn-outline", "上一步"), next = el("button", "btn-primary", "下一步 · 完成注册");
      prev.type = "button"; next.type = "button";
      prev.onclick = () => { setMsg("regMsg", ""); regStep = 0; renderRegStage(); };
      next.onclick = () => {
        if (!fields.childName.input.value.trim()) return setMsg("regMsg", "请填写孩子姓名。");
        if (!fields.childBirth.input.value) return setMsg("regMsg", "请填写孩子出生日期。");
        if (!fields.childSchool.input.value.trim()) return setMsg("regMsg", "请填写就读学校，未上学可填「未入学」。");
        setMsg("regMsg", ""); regStep = 2; renderRegStage();
      };
      nav.append(prev, next);
    } else {
      stage.append(
        el("h3", "", "确认并开通"),
        el("p", "hint", "核对资料后，用工作人员发放的家庭账号完成建档。短信自助开通尚在审核，账号由工作人员发放。"),
        el("div", "reg-note", "注册资料将真实保存到孩子的成长档案，仅本人与授权工作人员可按职责查看。"),
        fields.regUser.wrap, fields.regPass.wrap
      );
      const prev = el("button", "btn-outline", "上一步"), next = el("button", "btn-primary", "完成注册");
      prev.type = "button"; next.type = "button";
      prev.onclick = () => { setMsg("regMsg", ""); regStep = 1; renderRegStage(); };
      next.onclick = submitRegistration;
      nav.append(prev, next);
    }
    box.replaceChildren(el("div", "reg-head", el("h2", "", "注册家长账号")), steps, stage, nav);
  }

  async function submitRegistration() {
    if (busy) return;
    const username = fields.regUser.input.value.trim(), password = fields.regPass.input.value;
    if (!username || !password) return setMsg("regMsg", "请填写工作人员发放的用户名和密码。");
    setMsg("regMsg", ""); busy = true;
    const nextBtn = $("regBox").querySelector(".reg-nav .btn-primary");
    const label = nextBtn.textContent; nextBtn.disabled = true; nextBtn.textContent = "提交中…";
    try {
      const j = await request("/auth/v2/signin/username", { username, password }, true);
      const token = j.access_token || j.data?.session?.access_token;
      if (!token) throw new Error("账号验证失败，请检查用户名和密码。");
      const ctx = await rpc("member_context", {}, token);
      if (ctx.parent !== true) throw new Error("此账号未开通家庭权限，请联系工作人员核实。");
      const birthday = fields.childBirth.input.value;
      const d = new Date(birthday + "T00:00:00Z");
      let ageNum = 0;
      if (Number.isFinite(d.valueOf())) {
        const now = new Date();
        ageNum = now.getFullYear() - d.getUTCFullYear();
        if (now.getMonth() + 1 < d.getUTCMonth() + 1) ageNum--;
        ageNum = Math.max(0, Math.min(25, ageNum));
      }
      const band = ageNum <= 3 ? "0-3" : ageNum <= 6 ? "4-6" : ageNum <= 9 ? "7-9" : ageNum <= 12 ? "10-12" : ageNum <= 15 ? "13-15" : ageNum <= 18 ? "16-18" : "18+";
      await rpc("member_save_own", {
        p_parent_name: fields.parentName.input.value.trim(),
        p_parent_contact: fields.parentContact.input.value.trim(),
        p_source: fields.source.input.value,
        p_children: [{ name: fields.childName.input.value.trim(), birthday, age: ageNum, ageBand: band,
          school: fields.childSchool.input.value.trim(), grade: fields.childGrade.input.value }],
        p_revision: 0
      }, token);
      sessionStorage.setItem(sessionKey("family"), token);
      location.assign(targetOf("member"));
    } catch (e) {
      setMsg("regMsg", e.message || "注册未能完成，请稍后重试。");
      nextBtn.disabled = false; nextBtn.textContent = label; busy = false;
    }
  }

  function openRegister(role) {
    chosenRole = role;
    setMsg("regMsg", "");
    if (role === "volunteer") {
      $("regBox").replaceChildren(
        el("div", "reg-head", el("h2", "", "志愿者注册"),
          el("p", "sub", "加入现场志愿团队，记录孩子的参与与表现。")),
        el("div", "reg-note", "志愿者账号由活动工作人员核实后开通并发放用户名与密码。领取后可直接用「登录 → 我是志愿者」进入工作台。"),
        el("div", "auth-foot", el("button", "linkbtn", "已有志愿者账号，去登录 ›", () => openLogin("volunteer")))
      );
      show("viewRegister");
      return;
    }
    fields.parentName = mkField("家长真实姓名", "text", { placeholder: "请输入监护人姓名", maxLength: 40, required: true });
    fields.parentContact = mkField("联系电话", "tel", { placeholder: "请输入手机号", maxLength: 25, required: true });
    fields.source = mkSelect("您从哪里了解到我们？", sources);
    fields.childName = mkField("孩子姓名", "text", { placeholder: "请输入孩子姓名", maxLength: 40, required: true });
    fields.childBirth = mkField("出生日期", "date", { required: true });
    fields.childGrade = mkSelect("当前年级", grades);
    fields.childSchool = mkField("就读学校", "text", { placeholder: "尚未上学请填「未入学」", maxLength: 100, required: true });
    fields.regUser = mkField("家庭用户名", "text", { placeholder: "工作人员发放的用户名", maxLength: 100, required: true });
    fields.regPass = mkField("密码", "password", { placeholder: "工作人员发放的密码", required: true });
    fields.childSchool.input.value = "未入学";
    regStep = 0;
    renderRegStage();
    show("viewRegister");
  }

  function setLoginLoading(on) {
    busy = on; const b = $("submit"); b.disabled = on;
    b.replaceChildren(on ? el("span", "spinner") : el("span", "", "登录"),
      on ? null : icon(ICONS.arrow, "arrow"));
  }

  function bind() {
    $("entryLogin").onclick = () => openChoose("login");
    $("entryRegister").onclick = () => openChoose("register");
    $("entryArchive").onclick = () => openChoose("login");
    $("chooseBack").onclick = () => show("viewEntry");
    $("loginBack").onclick = () => openChoose(action || "login");
    $("regBack").onclick = () => openChoose(action || "register");
    $("toRegister").onclick = () => openChoose("register");
    document.querySelectorAll("#viewChoose .role-card[data-role]").forEach(b => {
      b.onclick = () => {
        if (action === "register") openRegister(b.dataset.role);
        else openLogin(b.dataset.role);
      };
    });
    $("pwToggle").onclick = () => {
      const i = $("pass"), showPw = i.type === "password";
      i.type = showPw ? "text" : "password";
      $("pwToggle").replaceChildren(icon(showPw ? ICONS.eyeOff : ICONS.eye));
      $("pwToggle").setAttribute("aria-label", showPw ? "隐藏密码" : "显示密码");
    };
    $("loginForm").onsubmit = async e => {
      e.preventDefault(); if (busy) return;
      const username = $("user").value.trim(), password = $("pass").value;
      if (!username || !password) { setMsg("msg", "请填写用户名和密码。"); return; }
      setMsg("msg", ""); setLoginLoading(true);
      try {
        const j = await request("/auth/v2/signin/username", { username, password }, true);
        const token = j.access_token || j.data?.session?.access_token;
        if (!token) throw new Error("登录失败，请检查用户名和密码。");
        $("pass").value = "";
        const ctx = await rpc("member_context", {}, token);
        goByContext(ctx, token, chosenRole);
      } catch (err) {
        setMsg("msg", err.message || "暂时无法完成登录，请稍后重试。");
        $("pass").focus();
      } finally { setLoginLoading(false); }
    };
  }

  document.addEventListener("DOMContentLoaded", () => {
    $("pwToggle").replaceChildren(icon(ICONS.eye));
    bind();
    startWalk();
    const style = document.createElement("style");
    style.textContent = ".reg-select{width:100%;min-height:50px;border:1.5px solid #d6e1d8;border-radius:14px;background:#fbfdfa;padding:0 16px;font-size:15px;appearance:none}";
    document.head.append(style);
  });
})();
