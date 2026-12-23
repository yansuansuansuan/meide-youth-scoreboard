/* 工作人员独立登录：真实 CloudBase Auth v3 + 服务端 staff 权限校验 */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  let busy = false;
  const svg = d => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none");
    s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.9");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
    const p = document.createElementNS(s.namespaceURI, "path"); p.setAttribute("d", d); s.append(p);
    return s;
  };
  const ICONS = {
    eye: "M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z",
    eyeOff: "M3 3l18 18M10.6 5.7A10.8 10.8 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a18 18 0 0 1-3.2 3.9M6.6 6.8A17.7 17.7 0 0 0 2 12s3.6 6.5 10 6.5a10.6 10.6 0 0 0 4-.8M9.9 9.9a3 3 0 0 0 4.2 4.2",
    arrow: "M4 12h16m-7-7 7 7-7 7"
  };
  function setMsg(t) { const b = $("msg"); b.textContent = t || ""; b.className = t ? "msg" : ""; }
  async function request(path, params, signin = false, token = "") {
    if (typeof GW !== "string" || typeof PUBLISHABLE_KEY !== "string" || PUBLISHABLE_KEY.startsWith("__"))
      throw new Error("登录服务暂不可用，请联系管理员。");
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
        const m = String(result?.message || "");
        if (/^[\u4e00-\u9fff，。、；：！【】（）/＋\-0-9\s]{2,85}$/.test(m)) throw new Error(m);
        throw new Error(r.status === 403 ? "此账号暂无该入口权限。" : "操作未能确认，请刷新核对后再试。");
      }
      return result;
    } catch (e) {
      if (e.name === "AbortError") throw new Error("连接超时，请检查网络后重试。");
      if (e instanceof TypeError) throw new Error("暂时无法连接登录服务，请检查网络。");
      throw e;
    } finally { clearTimeout(timeout); }
  }
  function setLoading(on) {
    busy = on; const b = $("submit"); b.disabled = on;
    b.replaceChildren(on ? Object.assign(document.createElement("span"), { className: "spinner" })
      : Object.assign(document.createElement("span"), { textContent: "登录" }), on ? null : svg(ICONS.arrow));
    const a = b.querySelector("svg"); if (a) a.setAttribute("class", "arrow");
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("pwToggle").append(svg(ICONS.eye));
    $("pwToggle").onclick = () => {
      const i = $("pass"), show = i.type === "password";
      i.type = show ? "text" : "password";
      $("pwToggle").replaceChildren(svg(show ? ICONS.eyeOff : ICONS.eye));
    };
    $("form").onsubmit = async e => {
      e.preventDefault(); if (busy) return;
      const username = $("user").value.trim(), password = $("pass").value;
      if (!username || !password) { setMsg("请填写用户名和密码。"); return; }
      setMsg(""); setLoading(true);
      try {
        const j = await request("/auth/v2/signin/username", { username, password }, true);
        const token = j.access_token || j.data?.session?.access_token;
        if (!token) throw new Error("登录失败，请检查用户名和密码。");
        const ctx = await request("/v1/rdb/rest/rpc/member_context", {}, false, token);
        if (ctx.staff !== true) throw new Error("此账号不是工作人员账号，无法进入后台。");
        $("pass").value = "";
        sessionStorage.setItem("md-member:staff", token);
        location.assign("/v2/member-admin/");
      } catch (err) {
        setMsg(err.message || "暂时无法完成登录，请稍后重试。");
        $("pass").focus();
      } finally { setLoading(false); }
    };
  });
})();
