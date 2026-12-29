from pathlib import Path
import sys, re

root=Path(sys.argv[1])
api=root/'demo-api-single-v3.js'
vol=root/'volunteer/start.html'
staff=root/'member-admin/start.html'

def once(s,old,new):
    assert s.count(old)==1, f'unexpected occurrence ({s.count(old)}): {old[:95]}'
    return s.replace(old,new,1)

s=api.read_text()
assert 'MEIDE_DEMO_VOLUNTEER_REG_V1' not in s
assert "const KEY='md-dec25-demo-v1'" in s and "const role={parent:'demo-parent',seed:'demo-seed-parent',volunteer:'demo-volunteer',staff:'demo-admin'};" in s
old=" const context=t=>({parent:isParent(t),volunteer:t===role.volunteer,staff:t===role.staff});"
new=r''' // MEIDE_DEMO_VOLUNTEER_REG_V1 — browser-local fictional data only, never production SMS/auth/database.
 function volunteerAccounts(d){return d.demoVolunteerAccounts||=[]}
 function volunteerIdentity(d,t){if(t===role.volunteer)return PHONE;return volunteerAccounts(d).find(v=>v.status==='approved'&&v.token===t)?.username||null}
 const context=(t,d=null)=>({parent:isParent(t),volunteer:t===role.volunteer||!!(d&&volunteerIdentity(d,t)),staff:t===role.staff,...(d&&volunteerIdentity(d,t)?{actor:volunteerIdentity(d,t)}:{})});
 const fakeVolunteerPhone=p=>/^199000\d{5}$/.test(String(p||''));
 const volunteerPublic=v=>({id:v.id,username:v.username,name:v.name,phone:v.phone,qq:v.qq,wechat:v.wechat,status:v.status,created:v.created,reviewed:v.reviewed||null});
 async function volunteerRegistration(path,p,d){
  if(!location.pathname.startsWith('/demo/'))fail('此功能仅用于内部演示');
  const ph=String(p.phone||'').trim(),username=String(p.username||'').trim().toLowerCase();
  if(path==='/demo-local/volunteer/verification'){
   if(!fakeVolunteerPhone(ph)||[PHONE,'19900000001'].includes(ph))fail('演示请使用199000开头且非预设账号的11位虚构测试号码。');
   if(volunteerAccounts(d).some(v=>v.phone===ph))fail('该演示号码已提交，请登录查看状态。');
   d.volunteerChallenges=(d.volunteerChallenges||[]).filter(x=>x.expires>Date.now()).slice(-19);
   const c={id:id(),phone:ph,expires:Date.now()+300000,verified:false};d.volunteerChallenges.push(c);write(d);return {id:c.id};
  }
  if(path==='/demo-local/volunteer/verify'){
   const c=(d.volunteerChallenges||[]).find(x=>x.id===p.id&&x.phone===ph&&x.expires>Date.now());
   if(!c||!['0012',CODE].includes(String(p.code)))fail('演示验证码不正确或已过期，请输入0012。');
   c.verified=true;c.proof=id();write(d);return {proof:c.proof};
  }
  if(path==='/demo-local/volunteer/signup'){
   const c=(d.volunteerChallenges||[]).find(x=>x.id===p.id&&x.phone===ph&&x.verified&&x.proof===p.proof&&x.expires>Date.now());
   if(!c||!fakeVolunteerPhone(ph))fail('请先完成本次演示手机号验证。');
   const name=String(p.name||'').trim(),password=String(p.password||''),qq=String(p.qq||'').trim(),wechat=String(p.wechat||'').trim();
   if(!/^[a-z][a-z0-9_-]{3,23}$/.test(username)||/^(admin|staff|demo|volunteer_\d+$|root)/.test(username))fail('用户名使用4–24位英文字母、数字、下划线或短横线；勿使用系统名称。');
   if(!name||name.length>40||qq.length>30||wechat.length>40||password.length<8||password.length>32||p.agreed!==true)fail('请完整核对演示资料、8–32位演示密码及联系授权。');
   if(volunteerAccounts(d).some(v=>v.username===username||v.phone===ph)||(d.volunteerDirectory||[]).some(v=>String(v.username).toLowerCase()===username))fail('该演示手机号或用户名已存在。');
   const digest=await passwordDigest('demo-volunteer:'+username,password);let latest=read();const verified=(latest.volunteerChallenges||[]).find(x=>x.id===p.id&&x.phone===ph&&x.verified&&x.proof===p.proof&&x.expires>Date.now());
   if(!verified||volunteerAccounts(latest).some(v=>v.username===username||v.phone===ph)||(latest.volunteerDirectory||[]).some(v=>String(v.username).toLowerCase()===username))fail('资料状态已变化，请重新核对。');
   const v={id:id(),username,name,phone:ph,qq,wechat,digest,status:'pending',created:now(),token:'demo-volunteer-reg:'+id()};volunteerAccounts(latest).push(v);
   latest.volunteerChallenges=latest.volunteerChallenges.filter(x=>x.id!==p.id);write(latest);return {status:v.status,username:v.username};
  }
  fail('不支持此演示注册操作。');
 }
 async function volunteerSignIn(d,username,password){
  const key=String(username||'').trim().toLowerCase();const v=volunteerAccounts(d).find(x=>x.username===key||x.phone===key);
  if(!v||v.digest!==await passwordDigest('demo-volunteer:'+v.username,String(password||'')))fail('演示志愿者用户名或密码不正确。');
  if(v.status==='pending')fail('资料已提交，等待工作人员审核；通过后再登录。');
  if(v.status!=='approved')fail('审核未通过，请联系演示工作人员。');
  return {access_token:v.token};
 }'''
s=once(s,old,new)
# Same-origin authorization and authentication. Existing seed token and family routes remain intact.
s=once(s,"  let d=read();\n  if(path.startsWith('/auth/')){", "  let d=read();\n  if(path.startsWith('/demo-local/volunteer/'))return volunteerRegistration(path,p,d);\n  if(path==='/auth/demo/signin/username')path='/auth/v2/signin/username';\n  if(path.startsWith('/auth/')){")
old="    if(which==='staff'||which==='volunteer'){if(phone!==PHONE||p.password!==PASS)fail('请使用统一演示工作人员账号 '+PHONE+' 和演示密码 '+PASS);return {access_token:which==='staff'?role.staff:role.volunteer}}"
new="    if(which==='volunteer'&&phone!==PHONE)return volunteerSignIn(d,p.username,p.password);\n"+old
s=once(s,old,new)
s=once(s,"  if(!Object.values(role).includes(token)&&!(isParent(token)&&registry(d)[tokenPhone(token)]))fail('请先使用演示账号登录。');\n  const name=path.split('/').pop(),ctx=context(token);", "  if(!Object.values(role).includes(token)&&!(isParent(token)&&registry(d)[tokenPhone(token)])&&!volunteerIdentity(d,token))fail('请先使用演示账号登录。');\n  const name=path.split('/').pop(),ctx=context(token,d);")
# Actor-specific data (all operations remain browser-local), do not conflate approved account with seed person's roles, records or wallet.
a=s.index(' function workView(d,ctx,e){');b=s.index('\n function children(',a)
part=s[a:b];assert part.count('PHONE')==2
part=part.replace('   const own=', '   const user=ctx.actor||PHONE;\n   const own=',1).replace('v.username===PHONE','v.username===user').replace('x.actor===PHONE','x.actor===user');s=s[:a]+part+s[b:]
a=s.index("  const a=p.p_action,q=p.p_data||{},e=d.events.find");b=s.index('\n function leaderboard()',a)
part=s[a:b];assert part.count('PHONE')>=20
part=part.replace('PHONE','actor')
part=part.replace('  const all=d.families.flatMap(f=>f.children);','  const actor=ctx.actor||PHONE;\n  const all=d.families.flatMap(f=>f.children);',1)
part=part.replace("  const own=e?.assignments?.find(v=>v.username===actor);",r'''  if(a==='volunteer_registration_list'){
   admin();const query=String(q.query||'').trim().toLowerCase();const status=String(q.status||'all');
   return {rows:volunteerAccounts(d).filter(v=>(status==='all'||v.status===status)&&(!query||[v.name,v.username,v.phone].some(x=>String(x).toLowerCase().includes(query)))).map(volunteerPublic)};
  }
  if(a==='volunteer_registration_review'){
   admin();const v=volunteerAccounts(d).find(x=>x.id===q.id);if(!v||v.status!=='pending'||!['approved','rejected'].includes(q.status))fail('该申请已处理，请刷新。');
   v.status=q.status;v.reviewed=now();d.volunteerDirectory||=[];if(v.status==='approved'&&!d.volunteerDirectory.some(x=>x.username===v.username))d.volunteerDirectory.push({name:v.name,username:v.username});write(d);return volunteerPublic(v);
  }
  const own=e?.assignments?.find(v=>v.username===actor);''',1)
part=once(part,"children:children(d,token),events:ctx.parent?[]:vis.map(e=>workView(d,ctx,e)),requests:d.requests,links:d.links", "children:ctx.volunteer?[]:children(d,token),events:ctx.parent?[]:vis.map(e=>workView(d,ctx,e)),requests:ctx.volunteer?[]:d.requests,links:ctx.volunteer?[]:d.links")
part=once(part,"workView(d,{volunteer:true},e)),volunteerName:'演示志愿者'", "workView(d,{volunteer:true,actor},e)),volunteerName:volunteerAccounts(d).find(v=>v.username===actor)?.name||'演示志愿者'")
part=once(part,"else if(a==='assign'){admin();if(!e||e.closed)fail('只能修改未结束活动');", "else if(a==='assign'){admin();if(!e||e.closed)fail('只能修改未结束活动');if(volunteerAccounts(d).some(v=>v.username===String(q.username||'').toLowerCase()&&v.status!=='approved'))fail('该志愿者尚未审核通过');")
s=s[:a]+part+s[b:]
# Legacy seed account switcher must continue working; registered identity shown in dropdown status, cannot be impersonated via quick switch.
s=once(s,"const which=token===role.seed?'seed':isParent(token)?", "const which=volunteerIdentity(d,token)&&token!==role.volunteer?'registered-volunteer':token===role.seed?'seed':isParent(token)?")
s=once(s,"select.value=which;select.onchange=()=>switchAccount(select.value);label.append(select);", "if(which==='registered-volunteer'){const op=document.createElement('option');op.value=which;op.textContent='已登录的自注册志愿者';select.append(op)}select.value=which;select.onchange=()=>{if(select.value!=='registered-volunteer')switchAccount(select.value)};label.append(select);")
api.write_text(s)

# Add voluntary signup path in login view; keep seed password login and all portal links.
s=vol.read_text();assert 'MEIDE_DEMO_VOLUNTEER_LOGIN_V1' not in s and '../demo-api-single-v3.js' in s
needle="  app.replaceChildren(box('login enter',box('welcome',img,title(joining?'注册家庭':info[0]),hint(joining?'一个家庭账号，可以关联多个孩子。':info[1])),panel(h(useSms?'手机号登录 / 注册':portals[PORTAL][0]+'登录'),useSms?phoneRegistration():f,registerLink,nav)));"
repl="  // MEIDE_DEMO_VOLUNTEER_LOGIN_V1\n  const volunteerRegister=PORTAL==='volunteer'?Object.assign(node('a','family-register-link','新志愿者注册 / 审核'),{href:'/demo/volunteer/register.html'}):null;\n"+needle.replace('registerLink,nav','registerLink,volunteerRegister,nav')
s=once(s,needle,repl)
s=once(s,"async function request(path,params,signin=false){return window.MeideDemo.request(path,params,signin,token);}","async function request(path,params,signin=false){try{return await window.MeideDemo.request(path,params,signin,token)}catch(e){const m=String(e?.message||'');if(PORTAL==='volunteer'&&signin&&/^(资料已提交，等待工作人员审核|审核未通过|演示志愿者用户名或密码不正确)/.test(m))throw new UserError(m);throw e}}")
vol.write_text(s)

s=staff.read_text();assert 'MEIDE_DEMO_VOLUNTEER_REVIEW_V1' not in s and '../demo-api-single-v3.js' in s
review=r''' // MEIDE_DEMO_VOLUNTEER_REVIEW_V1
 async function demoVolunteerApplicationPanel(slot){
  if(!admin)return;
  const query=input('search','',{placeholder:'姓名、用户名、演示手机号',maxLength:50}),filter=select({pending:'待审核',approved:'已通过',rejected:'未通过',all:'全部'},'pending'),result=stack();
  async function draw(){
   const r=await work('volunteer_registration_list',{query:query.value.trim(),status:filter.value});
   result.replaceChildren(list((r.rows||[]).map(v=>box('tray stack',line(sub(v.name+' · '+v.username),hint(({pending:'待审核',approved:'已通过',rejected:'未通过'})[v.status])),hint('演示手机号 '+v.phone+' · 提交 '+localTime(v.created)),v.qq?hint('演示QQ '+v.qq):null,v.wechat?hint('演示微信 '+v.wechat):null,v.status==='pending'?actions(button('审核通过',async()=>{if(!confirm('确认开通此演示志愿者的权限？'))return;await work('volunteer_registration_review',{id:v.id,status:'approved'});data=await work('dashboard');await draw();notice('已通过，志愿者可以登录；请按需要安排活动岗位。',true)},''),button('审核不通过',async()=>{if(!confirm('确认此演示申请不通过？'))return;await work('volunteer_registration_review',{id:v.id,status:'rejected'});await draw();notice('已标记为未通过',true)},'danger')):null)),'暂无匹配的志愿者注册申请'));
  }
  slot.prepend(panel(h('志愿者注册审核'),hint('仅本浏览器中的虚构演示资料；审核通过方可登录工作台。不同设备的独立演示库不共享。'),box('two',field('模糊搜索',query),field('审核状态',filter)),button('查询 / 刷新',draw,'sub'),result));
  query.addEventListener('search',()=>draw());filter.onchange=draw;await draw();
 }
'''
s=once(s,'async function workspace(){',review+'\nasync function workspace(){')
s=once(s,"  if(tab==='review')review(slot);", "  if(tab==='review'){review(slot);if(admin)await demoVolunteerApplicationPanel(slot);}")
staff.write_text(s)

register=r'''<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>新志愿者注册 · 美德少年（演示）</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f8f2;color:#244638;font:16px/1.6 system-ui,-apple-system,"Microsoft YaHei",sans-serif}header,main{max-width:600px;margin:auto;padding:16px 20px}header{display:flex;align-items:center;justify-content:space-between;gap:12px}header a,a{color:#216e47}main{margin:12px auto 36px;background:white;border:1px solid #dce8dc;border-radius:20px;box-shadow:0 12px 32px #183c2110}h1{margin:0 0 8px;color:#20553b;font-size:26px}h2{font-size:18px;margin:20px 0 6px}p{margin:4px 0 15px}.note{font-size:14px;color:#566d62;background:#eef4eb;border-radius:9px;padding:10px}label{display:block;font-weight:600;margin-top:13px}input{font:inherit;width:100%;border:1px solid #b9cdbf;border-radius:9px;padding:10px 12px;background:white;min-width:0;color:#214332}input:focus{outline:2px solid #77b48c;outline-offset:1px}button{font:inherit;border:0;border-radius:10px;background:#226c45;color:white;padding:11px 16px;cursor:pointer;font-weight:600}button:disabled{opacity:.45;cursor:not-allowed}.row{display:flex;align-items:center;gap:8px}.row button{white-space:nowrap}.row input{flex:1;min-width:0}.optional{font-weight:400;color:#687c70}.choice{display:flex;align-items:flex-start;gap:8px;font-weight:400}.choice input{width:18px;height:18px;margin-top:4px}#submit{width:100%;margin:15px 0}#status{min-height:24px;font-size:15px;color:#99431c;white-space:pre-wrap}#done{padding:16px 0}#done strong{font-size:20px;color:#216e47}@media(max-width:640px){main{margin:4px 12px 24px;padding:16px}header{padding:10px 14px}button{min-height:44px}.row{gap:5px}.row button{padding:10px;font-size:14px}}
</style></head><body><header><strong>美德少年 · 志愿者</strong><a href="/demo/volunteer/start.html">返回登录</a></header><main><h1>新志愿者注册</h1><p>填写基本资料，工作人员审核通过后即可登录活动工作台。</p><p class="note">内部演示：只使用虚构姓名、账号、联系方式和演示密码。不发送短信，不连接正式数据库。审核与工作记录仅在同一浏览器内共享。</p><form id="registration"><h2>01 验证演示手机号</h2><label for="phone">演示手机号</label><div class="row"><input id="phone" type="tel" required maxlength="11" inputmode="numeric" placeholder="19900000088" pattern="199000[0-9]{5}"><button type="button" id="send">获取演示验证码</button></div><label for="code">验证码</label><div class="row"><input id="code" maxlength="6" inputmode="numeric" placeholder="0012"><button id="verify" type="button" disabled>验证</button></div><p class="note">本次演示验证码：0012（正式注册将以真实短信为准）。</p><h2>02 账号与志愿者资料</h2><label for="username">用户名</label><input id="username" required minlength="4" maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_-]{3,23}" placeholder="如 demo以外的自定英文名"><label for="pw">演示密码</label><input id="pw" type="password" required minlength="8" maxlength="32" autocomplete="new-password" placeholder="8–32位，不使用真实密码"><label for="pw2">确认演示密码</label><input id="pw2" type="password" required minlength="8" maxlength="32" autocomplete="new-password"><label for="name">志愿者姓名（演示）</label><input id="name" required maxlength="40" placeholder="如 演示小乐"><label for="qq">QQ号 <span class="optional">选填</span></label><input id="qq" maxlength="30" placeholder="虚构号码"><label for="wechat">微信号 <span class="optional">选填</span></label><input id="wechat" maxlength="40" placeholder="虚构账号"><label class="choice"><input id="agreed" type="checkbox" required>同意所填虚构联系方式用于本次演示志愿活动联络。</label><button id="submit" disabled>提交注册申请</button></form><div id="status" role="status" aria-live="polite"></div><section id="done" hidden><strong>✓ 已提交，等待工作人员审核</strong><p id="doneName"></p><p>工作人员可从“申请审核”查询你的申请。通过后，用你刚设置的用户名和密码登录。</p><a href="/demo/volunteer/start.html">前往志愿者登录 ›</a></section></main><script src="/demo/demo-api-single-v3.js"></script><script>
(()=>{'use strict';const $=id=>document.getElementById(id),status=$('status'),api=(path,p)=>window.MeideDemo.request('/demo-local/volunteer/'+path,p);let challenge=null,proof=null,verifiedPhone=null,busy=false;
$('done').querySelector('a').addEventListener('click',()=>sessionStorage.removeItem('md-demo-member:volunteer'));
function reset(){challenge=null;proof=null;verifiedPhone=null;$('verify').disabled=true;$('submit').disabled=true}
async function run(btn,fn){if(busy)return;busy=true;btn.disabled=true;status.textContent='';try{await fn()}catch(e){status.textContent=e?.message||'演示操作未完成，请重试。'}finally{busy=false;btn.disabled=false;$('verify').disabled=!challenge||!!proof;$('submit').disabled=!proof}}
$('phone').addEventListener('input',reset);$('send').onclick=()=>run($('send'),async()=>{if(!$('phone').reportValidity())return;reset();const r=await api('verification',{phone:$('phone').value.trim()});challenge=r.id;status.textContent='演示验证码已生成，请输入0012。'});
$('verify').onclick=()=>run($('verify'),async()=>{const r=await api('verify',{id:challenge,phone:$('phone').value.trim(),code:$('code').value.trim()});proof=r.proof;verifiedPhone=$('phone').value.trim();status.textContent='手机号验证通过。'});
$('registration').onsubmit=e=>{e.preventDefault();run($('submit'),async()=>{if(!$('registration').reportValidity()||!proof||verifiedPhone!==$('phone').value.trim())throw Error('请先验证演示手机号。');if($('pw').value!==$('pw2').value)throw Error('两次密码输入不一致。');const r=await api('signup',{id:challenge,proof,phone:verifiedPhone,username:$('username').value,password:$('pw').value,name:$('name').value,qq:$('qq').value,wechat:$('wechat').value,agreed:$('agreed').checked});$('pw').value='';$('pw2').value='';reset();$('registration').hidden=true;status.textContent='';$('doneName').textContent='演示用户名：'+r.username;$('done').hidden=false})};
})();</script></body></html>'''
(root/'volunteer/register.html').write_text(register)
print('Patched demo API, volunteer login, staff review; created demo registration page only.')
