(() => {
 'use strict';
 const KEY='md-dec25-demo-v1', PHONE='19900000002', CODE='001122', PASS='Meide2026';
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}), now=()=>new Date().toISOString();
 const id=()=>crypto.randomUUID(), memberCode=()=> 'MD-'+id().replaceAll('-','').toUpperCase();
 const old={memberId:'demo-child-a',memberCode:'MD-00000000000000000000000000000001',name:'演示小芽',birthday:'2017-09-01',age:9,ageBand:'7-9',school:'演示小学',grade:'小学三年级'};
 const role={parent:'demo-parent',seed:'demo-seed-parent',volunteer:'demo-volunteer',staff:'demo-admin'};
 const mkEvent=(title,date,venue,role='lead',group='红组')=>({id:id(),title,date,venue,startTime:'10:00',endTime:'11:30',summary:'内部演示活动：社区社会实践、合作与公益记录。',closed:false,role,group,confirmed:false,points:0,assignments:[{username:PHONE,role,group,confirmed:false,points:0,balance:12}],roster:[],sales:[],entries:[]});
 const init=()=>{let e=mkEvent('社会实践体验课',today(),'内部演示场地');let e2=mkEvent('公益市集',today(),'内部演示场地','stall','');e.roster=[{id:old.memberId,memberId:old.memberId,name:old.name,group:'红组',attended:true,consent:false,photos:[],report:null}];e.entries=[{id:id(),memberId:old.memberId,delta:25,reason:'参与社会实践（演示）',at:now(),reversed:false}];return {registered:false,families:[{id:'seed-family',parentName:'演示家长甲',parentContact:'19900000001',source:'activity',registeredDate:today(),registrationComplete:true,revision:1,interests:[],children:[old],activityCount:1,lastActivityDate:today()}],events:[e,e2],requests:[],links:[],temp:[],volunteerRequests:[],volunteerPoints:12,volunteerLedger:[],tags:{},photos:{},challenge:null}};
 function seed(d){
  if(d.seedFixtureVersion===3)return d;
  if(d.seedFixtureVersion===2){
    for(const ev of d.events||[])if(/^demo-seeded-history-[01]$/.test(ev.id))for(const child of ev.roster||[])if(child.memberId===old.memberId&&child.report?.scores){for(const [key,value] of Object.entries(child.report.scores))if(typeof value==='number'&&value>5)child.report.scores[key]=5;}
    d.seedFixtureVersion=3;write(d);return d;
  }
  const sf=d.families.find(f=>f.id==='seed-family');if(!sf)return d;
  const history=[
    {title:'社区小小志愿者',date:'2026-11-28',venue:'演示社区服务中心',points:15,scores:{participation:5,responsibility:4,cooperation:5,communication:4,empathy:4,reflection:3},comment:'小芽主动加入小组，在整理公益物资时愿意帮助同伴。',advice:'下次可以尝试向大家介绍自己负责的任务。'},
    {title:'冬日暖心公益实践',date:'2026-12-12',venue:'演示社区活动室',points:20,scores:{participation:5,responsibility:5,cooperation:5,communication:5,empathy:5,reflection:4},comment:'遇到困难时能与伙伴商量，主动邀请落单的小朋友参与。',advice:'回家后可以和家长一起分享今天的一件善意小事。'}
  ];
  for(let i=0;i<history.length;i++){const h=history[i],e=mkEvent(h.title,h.date,h.venue);e.id='demo-seeded-history-'+i;e.closed=true;e.confirmed=true;e.roster=[{id:old.memberId,memberId:old.memberId,name:old.name,group:'红组',attended:true,consent:false,photos:[],report:{scores:h.scores,comment:h.comment,advice:h.advice,published:true}}];e.entries=[{id:'fixture-ledger-'+i,memberId:old.memberId,delta:h.points,reason:'参与活动（演示）',at:h.date+'T02:30:00Z',reversed:false}];if(!d.events.some(x=>x.id===e.id))d.events.push(e)}
  sf.activityCount=3;sf.lastActivityDate=today();d.seedFixtureVersion=3;write(d);return d
 }
 function read(){try{return seed(JSON.parse(localStorage.getItem(KEY))||init())}catch{return seed(init())}}
 function write(d){localStorage.setItem(KEY,JSON.stringify(d))}
 if(!localStorage.getItem(KEY))write(seed(init()));else read();
 function fail(m){throw new Error(m)}
 const copy=o=>JSON.parse(JSON.stringify(o)), context=t=>({parent:t===role.parent||t===role.seed,volunteer:t===role.volunteer,staff:t===role.staff});
 function family(d,token=role.parent){return d.families.find(f=>f.id===(token===role.seed?'seed-family':'registered-family'))||{parentName:'',parentContact:PHONE,children:[],registrationComplete:false,revision:0,contactLocked:true}}
 function children(d,token){
  return d.families.filter(f=>token===role.staff||f.id===(token===role.seed?'seed-family':'registered-family')).flatMap(f=>f.children.map(c=>{
   const events=d.events.filter(e=>e.roster.some(x=>x.memberId===c.memberId));
   const ledger=events.flatMap(e=>e.entries.filter(x=>x.memberId===c.memberId&&!x.reversed));
   const req=d.requests.filter(x=>x.memberId===c.memberId), balance=ledger.reduce((a,x)=>a+x.delta,0)-req.filter(r=>r.status!=='cancelled').reduce((a,r)=>a+r.cost,0);
   return {...c,balance,lifetime:ledger.filter(x=>x.delta>0).reduce((a,x)=>a+x.delta,0),ledger,tags:d.tags[c.memberId]||[],requests:req,activities:events.map(e=>{let x=e.roster.find(x=>x.memberId===c.memberId);return {...e,eventId:e.id,group:x.group,consent:x.consent,captureRevoked:!!x.captureRevoked,photos:context(token).parent?(!x.captureRevoked?(x.photos||[]):[]).filter(p=>['approved','normal','select'].includes(p.status)):x.photos}}),reports:events.flatMap(e=>{let x=e.roster.find(x=>x.memberId===c.memberId);return x.report&& (token===role.staff||x.report.published)?[{...x.report,eventId:e.id,date:e.date,title:e.title}]:[]})}
  }))
 }
 async function request(path,p={},signin=false,token='') {
  let d=read();
  if(path.startsWith('/auth/')){
   if(path==='/auth/v1/verification'){if(p.phone_number!=='+86 '+PHONE)fail('内部演示请使用手机号 '+PHONE+'，不会发送真实短信。');d.challenge=id();write(d);return {verification_id:d.challenge,is_user:d.registered}}
   if(path==='/auth/v1/verification/verify'){if(p.verification_id!==d.challenge||p.verification_code!==CODE)fail('演示验证码不正确，请输入 '+CODE);return {verification_token:'demo-proof'}}
   if(path==='/auth/v1/signup'||path==='/auth/v1/signin'){if(p.verification_token!=='demo-proof'||(p.phone_number||p.username)!=='+86 '+PHONE)fail('演示验证未完成');if(p.password&&p.password!==PASS)fail('演示密码请输入 '+PASS);d.registered=true;write(d);return {access_token:role.parent}}
   if(path==='/auth/v2/signin/username'){
    if(p.password!==PASS)fail('请使用提供的演示密码 '+PASS);
    if(![PHONE,'+86 '+PHONE].includes(p.username))fail('请使用统一演示账号 '+PHONE);
    const route=location.pathname;
    const which=p.demoRole || (route.includes('/member-admin')||route.includes('/staff')?'staff':route.includes('/volunteer')?'volunteer':'family');
    const t=which==='staff'?role.staff:which==='volunteer'?role.volunteer:role.parent;
    if(t===role.parent&&!d.registered)fail('请先使用统一演示手机号注册家庭档案。');return {access_token:t};
   }fail('演示不支持此认证操作。')
  }
  if(!Object.values(role).includes(token))fail('请先使用演示账号登录。');
  const name=path.split('/').pop(),ctx=context(token);
  if(name==='member_context')return ctx;
  if(name==='member_get_own'){if(!ctx.parent)fail('仅演示家长可访问自己的档案。');return copy(family(d,token))}
  if(name==='member_save_own'){
   if(!ctx.parent)fail('无权修改家庭档案');if(token!==role.seed&&!d.registered)fail('请先注册演示账号');
   let f=family(d,token);
   // Only fictitious test information is retained locally. No network calls.
   f={...f,id:token===role.seed?'seed-family':'registered-family',parentName:p.p_parent_name||'演示家长',parentContact:token===role.seed?'19900000001':PHONE,contactLocked:true,source:p.p_source||f.source||'activity',registeredDate:today(),registrationComplete:true,revision:(f.revision||0)+1,interests:p.p_interests||[],psychologyInterest:p.p_psychology_interest,supportTopic:p.p_support_topic,supportFormat:p.p_support_format,children:(p.p_children||[]).map(c=>({...c,memberId:c.memberId||id(),memberCode:c.memberId?f.children?.find(x=>x.memberId===c.memberId)?.memberCode||memberCode():memberCode()}))};
   if(!f.children.length)fail('请填写一个演示孩子');d.families=d.families.filter(x=>x.id!==f.id);d.families.push(f);write(d);return copy(f)
  }
  if(name==='member_enable_parent'){if(!ctx.staff)fail('无管理权限');if(p.p_username!==PHONE)fail('只可使用演示手机号');d.registered=true;write(d);return {}}
  if(name==='member_request_activation')return {code:'P-00000000000000000000000000000001'};
  if(name!=='member_work')fail('演示暂不支持此操作');
  const a=p.p_action,q=p.p_data||{},e=d.events.find(x=>x.id===q.eventId),c=e?.roster.find(r=>r.memberId===q.memberId);
  const all=d.families.flatMap(f=>f.children);
  const admin=()=>{if(!ctx.staff)fail('需要演示管理员权限')}, staff=()=>{if(!(ctx.staff||ctx.volunteer))fail('需要工作人员权限')}, parent=()=>{if(!ctx.parent)fail('需要家长账号')};
  if(a==='dashboard'){return {children:children(d,token),events:ctx.parent?[]:d.events.map(e=>({...e,role:ctx.staff?'admin':e.role})),requests:d.requests,links:d.links,volunteerRequests:d.volunteerRequests,volunteerPoints:d.volunteerPoints,volunteerLedger:d.volunteerLedger,volunteerHistory:d.events.filter(x=>x.confirmed),volunteerName:'演示志愿者'}}
  if(a==='directory'){admin();let fs=d.families.filter(f=>{let t=(f.parentName+f.parentContact+JSON.stringify(f.children)).toLowerCase();return !q.query||t.includes(q.query.toLowerCase())}).filter(f=>!q.grade||f.children.some(c=>c.grade===q.grade)).filter(f=>!q.school||f.children.some(c=>c.school?.includes(q.school))).filter(f=>!q.ageBand||f.children.some(c=>c.ageBand===q.ageBand));return {families:fs.map(f=>({...f,activityCount:d.events.filter(e=>e.roster.some(c=>f.children.some(k=>k.memberId===c.memberId))).length,lastActivityDate:today()})).slice(q.offset||0,(q.offset||0)+50),total:fs.length}}
  if(a==='create_event'){admin();let newObj={...mkEvent(q.title,q.date,q.venue),...q};d.events.unshift(newObj);write(d);return {id:newObj.id}}
  if(a==='lookup'){staff();let x=all.find(c=>c.memberCode===q.code);if(!x)fail('未找到该演示会员编号');let r=e?.roster.find(r=>r.memberId===x.memberId);return {name:x.name,attended:!!r,group:r?.group||''}}
  if(a==='attend'){staff();let x=all.find(c=>c.memberCode===q.code);if(!x||!e)fail('未找到演示活动或会员');if(e.roster.some(r=>r.memberId===x.memberId))fail('已经签到');e.roster.push({id:x.memberId,memberId:x.memberId,name:x.name,group:q.group||'红组',attended:true,consent:false,photos:[],report:null})}
  else if(a==='temporary'){staff();let x={id:id(),code:'T-'+id().replaceAll('-','').toUpperCase().slice(0,32),name:q.name,group:q.group,eventId:q.eventId};d.temp.push(x);write(d);return {code:x.code}}
  else if(a==='link'){parent();let t=d.temp.find(x=>x.code===q.code);if(!t)fail('没有此演示临时编号');d.links.push({id:id(),memberId:q.memberId,name:all.find(x=>x.memberId===q.memberId)?.name,temporaryName:t.name,group:t.group,title:d.events.find(e=>e.id===t.eventId)?.title,date:today(),eventId:t.eventId,status:'pending'})}
  else if(a==='link_status'){admin();let l=d.links.find(x=>x.id===q.linkId);if(l){l.status=q.status;if(q.status==='approved'){let ev=d.events.find(e=>e.id===l.eventId);if(ev&&!ev.roster.some(x=>x.memberId===l.memberId))ev.roster.push({id:l.memberId,memberId:l.memberId,name:l.name,group:l.group,attended:true,consent:false,photos:[],report:null})}}}
  else if(a==='assign'){admin();if(!e)fail('找不到活动');e.assignments=e.assignments.filter(x=>x.username!==q.username);if(q.role!=='remove'){e.assignments.push({username:q.username,role:q.role,group:q.group||'',confirmed:false,points:0,balance:d.volunteerPoints});e.role=q.role;e.group=q.group||''}}
  else if(a==='confirm_service'){admin();e.confirmed=true;e.points=5;let v=e.assignments.find(x=>x.username===q.username);if(v)v.confirmed=true;d.volunteerPoints+=5;d.volunteerLedger.push({delta:5,reason:'确认演示服务',at:now()})}
  else if(a==='points'||a==='game'){staff();if(!e||!c)fail('请先签到');e.entries.push({id:id(),memberId:q.memberId,delta:a==='game'?-q.cost:q.delta,reason:q.reason||q.item,at:now(),reversed:false})}
  else if(a==='reverse'){admin();let r=e.entries.find(x=>x.id===q.entryId);if(r)r.reversed=true}
  else if(a==='report'){staff();if(!c)fail('请先签到');if(q.published&&!ctx.staff)fail('需管理员审核发布');c.report={scores:q.scores,comment:q.comment,advice:q.advice||'',published:!!q.published,eventId:e.id,title:e.title,date:e.date}}
  else if(a==='consent'){parent();if(!c||!family(d,token).children.some(x=>x.memberId===q.memberId))fail('没有该演示活动');c.consent=!!q.consent;c.captureRevoked=!q.consent}
  else if(a==='photo'){staff();if(!c||!c.consent)fail('需先同意演示照片使用');let i=id();d.photos[i]=q.data;c.photos.push({id:i,status:'pending'})}
  else if(a==='image'){const image=d.photos[q.photoId];if(!image)fail('暂无演示照片');if(ctx.staff||ctx.volunteer){const authorized=d.events.some(ev=>ev.roster.some(rr=>rr.consent&&!rr.captureRevoked&&(rr.photos||[]).some(ph=>ph.id===q.photoId&&ph.status!=='rejected')));if(!authorized)fail('没有有效拍摄授权，不能查看该照片')}if(ctx.parent){const own=new Set(family(d,token).children.map(x=>x.memberId));const visible=d.events.some(ev=>ev.roster.some(rr=>own.has(rr.memberId)&&!rr.captureRevoked&&(rr.photos||[]).some(ph=>ph.id===q.photoId&&['approved','normal','select'].includes(ph.status))));if(!visible)fail('没有可查看的演示照片')}return {data:image}}
  else if(a==='photo_status'||a==='moderate'){admin();if(!['approved','normal','select','rejected'].includes(q.status))fail('无效审核状态');let found=false;for(let ev of d.events)for(let rr of ev.roster)for(let ph of rr.photos)if(ph.id===q.photoId){if(q.status!=='rejected'&&(!rr.consent||rr.captureRevoked))fail('需先取得有效拍摄授权');ph.status=q.status;found=true;if(q.status==='rejected')delete d.photos[ph.id]}if(!found)fail('找不到照片')}
  else if(a==='tags'){admin();d.tags[q.memberId]=q.tags||[]}
  else if(a==='redeem'){parent();let child=all.find(x=>x.memberId===q.memberId);let balance=children(d,token).find(x=>x.memberId===q.memberId)?.balance||0;if(balance<20)fail('演示积分不足');d.requests.push({id:id(),memberId:q.memberId,name:child?.name,item:'首次一对一咨询（演示）',status:'pending',cost:20,at:now()})}
  else if(a==='resolve'||a==='vol_resolve'){if(a==='vol_resolve'||q.status==='completed')admin();let r=(a==='resolve'?d.requests:d.volunteerRequests).find(x=>x.id===q.requestId);if(r)r.status=q.status}
  else if(a==='vol_adjust'){admin();d.volunteerPoints+=q.delta;d.volunteerLedger.push({delta:q.delta,reason:q.reason,at:now()})}
  else if(a==='vol_redeem'){staff();if(d.volunteerPoints<q.cost)fail('演示积分不足');d.volunteerPoints-=q.cost;d.volunteerRequests.push({id:id(),username:PHONE,item:q.item,cost:q.cost,status:'pending',at:now()})}
  else if(a==='close_event'){admin();e.closed=true}
  else if(a==='sale'){staff();e.sales.push({id:id(),memberId:q.memberId,item:q.item,qty:q.qty,cents:q.cents,pay:q.pay,status:'confirmed',at:now()})}
  else if(a==='refund'){admin();let r=e.sales.find(x=>x.id===q.saleId);if(r)r.status='refunded'}
  else fail('该细分操作暂未加入内部演示，正式系统不受影响：'+a);
  write(d);return {ok:true};
 }
 function leaderboard(){let d=read();return {children:d.families.flatMap(f=>f.children.map(c=>({id:c.memberId,name:c.name}))),activities:d.events.map(e=>({id:e.id,title:e.title,date:e.date,summary:e.summary})),ledger:d.events.flatMap(e=>e.entries.filter(x=>!x.reversed).map(x=>({childId:x.memberId,activityId:e.id,points:x.delta}))) }}
 function clearDemoSession(){for(let i=sessionStorage.length-1;i>=0;i--){let k=sessionStorage.key(i);if(k?.startsWith('md-demo-'))sessionStorage.removeItem(k)}}
 function switchAccount(which){
  if(which==='reset'){if(!confirm('清除此浏览器的全部演示数据，包括刚注册的家庭及演示签到记录？'))return;localStorage.removeItem(KEY);clearDemoSession();location.href='/demo/start.html';return}
  clearDemoSession();
  if(which==='home'){location.href='/demo/start.html';return}
  if(which==='register'){location.href='/demo/start.html?register=1#/home';return}
  const mapping={newparent:[role.parent,'family','/demo/member/start.html'],seed:[role.seed,'family','/demo/member/start.html'],volunteer:[role.volunteer,'volunteer','/demo/volunteer/start.html'],staff:[role.staff,'staff','/demo/member-admin/start.html']};
  const item=mapping[which];if(!item)return;
  if(which==='newparent'&&!read().registered){location.href='/demo/start.html?register=1#/home';return}
  const [token,key,path]=item;
  sessionStorage.setItem('md-demo-session',JSON.stringify({token,ctx:context(token),username:which==='seed'?'19900000001':PHONE}));
  sessionStorage.setItem('md-demo-member:'+key,token);
  location.href=path
 }
 window.MeideDemo={request,leaderboard,reset(){switchAccount('reset')},switchAccount};
 window.MeideCloud={configured:()=>true,loadPublic:async()=>leaderboard()};
 document.addEventListener('DOMContentLoaded',()=>{
  const div=document.createElement('section');div.setAttribute('aria-label','演示账号切换');div.id='demo-account-switcher';
  div.style.cssText='position:sticky;top:0;z-index:1000;background:#fff6db;color:#5d481a;padding:8px 12px;font:13px system-ui;box-shadow:0 1px 0 #e1cc92';
  const inner=document.createElement('div');inner.style.cssText='display:flex;align-items:center;justify-content:center;gap:8px 14px;flex-wrap:wrap;max-width:1200px;margin:auto';
  const title=document.createElement('strong');title.textContent='内部演示 · 仅虚构资料';
  const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:6px;font-weight:600';label.textContent='演示账号';
  const select=document.createElement('select');select.setAttribute('aria-label','选择演示账号');select.style.cssText='border:1px solid #cdbc7f;background:#fff;border-radius:8px;padding:7px;color:#3f412a;font:14px system-ui;max-width:72vw';
  const d=read(),token=sessionStorage.getItem('md-demo-member:family')||sessionStorage.getItem('md-demo-member:volunteer')||sessionStorage.getItem('md-demo-member:staff');
  const which=token===role.seed?'seed':token===role.parent?'newparent':token===role.volunteer?'volunteer':token===role.staff?'staff':new URLSearchParams(location.search).has('register')?'register':'home';
  for(const [value,name] of [['home','首页（未登录）'],['register',d.registered?'注册入口（已注册；可先重置）':'新家庭 · 注册演示'],['newparent',d.registered?'刚注册的家庭 · 继续演示':'刚注册的家庭 · 尚未注册'],['seed','已有档案的家庭 · 演示小芽'],['volunteer','志愿者 · 现场签到'],['staff','工作人员 · 管理后台']]){const op=document.createElement('option');op.value=value;op.textContent=name;if(value==='newparent'&&!d.registered)op.disabled=true;select.append(op)}
  select.value=which;select.onchange=()=>switchAccount(select.value);label.append(select);
  const reset=document.createElement('button');reset.type='button';reset.textContent='重置演示数据';reset.style.cssText='font:inherit;border:0;background:none;text-decoration:underline;color:inherit;cursor:pointer;padding:6px';reset.onclick=()=>switchAccount('reset');
  const note=document.createElement('span');note.textContent='不发送真实短信 · 不连接正式库';note.style.cssText='font-size:12px;opacity:.8;white-space:nowrap';
  inner.append(title,label,note,reset);div.append(inner);document.body.prepend(div);
  // Keep the website navigation beneath the demo selector at every viewport width.
  const header=document.querySelector('body > header');const syncHeight=()=>{if(header)header.style.top=div.getBoundingClientRect().height+'px';const sub=document.querySelector('.search-panel');if(sub)sub.style.top=(div.getBoundingClientRect().height+80)+'px'};syncHeight();if(window.ResizeObserver)new ResizeObserver(syncHeight).observe(div);else window.addEventListener('resize',syncHeight);
  if(!token&&which==='register'){setTimeout(()=>{const b=document.getElementById('navAuth');if(b)b.click()},200)}
 });
})();
