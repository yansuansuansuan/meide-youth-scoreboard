(() => {
 'use strict';
 const KEY='md-dec25-demo-v1', PHONE='19900000002', CODE='001122', PASS='Meide2026';
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}), now=()=>new Date().toISOString();
 const id=()=>crypto.randomUUID(), memberCode=()=> 'MD-'+id().replaceAll('-','').toUpperCase();
 const old={memberId:'demo-child-a',memberCode:'MD-00000000000000000000000000000001',name:'演示小芽',birthday:'2017-09-01',age:9,ageBand:'7-9',school:'演示小学',grade:'小学三年级'};
 const role={parent:'demo-parent',seed:'demo-seed-parent',volunteer:'demo-volunteer',staff:'demo-admin'};
 const mkEvent=(title,date,venue,role='lead',group='红组')=>({id:id(),title,date,venue,startTime:'10:00',endTime:'11:30',summary:'内部演示活动：社区社会实践、合作与公益记录。',closed:false,role,group,confirmed:false,points:0,assignments:[{username:PHONE,role,group,confirmed:false,points:0,balance:12}],roster:[],sales:[],entries:[]});
 const init=()=>{let e=mkEvent('社会实践体验课',today(),'内部演示场地');let e2=mkEvent('公益市集',today(),'内部演示场地','stall','');e.roster=[{id:old.memberId,memberId:old.memberId,name:old.name,group:'红组',attended:true,consent:false,photos:[],report:null}];e.entries=[{id:id(),memberId:old.memberId,delta:25,reason:'参与社会实践（演示）',at:now(),reversed:false}];return {registered:false,families:[{id:'seed-family',parentName:'演示家长甲',parentContact:'19900000001',source:'activity',registeredDate:today(),registrationComplete:true,revision:1,interests:[],children:[old],activityCount:1,lastActivityDate:today()}],events:[e,e2],requests:[],links:[],temp:[],volunteerRequests:[],volunteerPoints:12,volunteerLedger:[],tags:{},photos:{},challenge:null}};
 function seedIllustration(d){
  const event=(d.events||[]).find(ev=>ev.id==='demo-seeded-history-0');
  const child=event?.roster?.find(c=>c.memberId===old.memberId);
  const photoId='demo-approved-fictional-craft-illustration';
  if(!child||(child.photos||[]).some(p=>p.id===photoId))return;
  d.photos=d.photos||{};child.photos=child.photos||[];
  d.photos[photoId]='data:image/jpeg;base64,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5OVi411tt/NhOValKK4YpLdrzTNMBNMdaK7NRsybbrK4S6cNWTdxTW723fEtkt2+FLpuSxNHliao8mF07YS6PmX2uaS32XWTUkt30a6bmsAaYP8As1jZF6sy8XBrrg3wVY9EVu+7eUmuv1bJb+Z6dP0j9Hzu+TRxE5VuNdqx4wsT8pcKSku5+HcaoBpkR0rJxrcWWDkUxdVVkLJ3VubslOUZOWykurcW+/xPq0m7Ipz6s/Ji/lko7zx4uGySS22bl37GsAaYl2hcGTXdjWTs22nar7pSdsoda0299lxPfp5dxZXp2XKqXNlTXZdlrItcG5cEUkkotpddopb7Lo2a4BpkZGixy767cyGPkONs+J2VqTdTUuGO7Xem195LF0u6tafXbbW6cFzajCO3G+sYN+HSLe/qaoBp5M/Fnk3YU4Silj382W/iuCUenxI9YAUAAAAAAAAAAAAAAAAAAAnV9L3ECdS72FnqwAFbAAAa3WzKZRcWXBpPvCWbUAsdfkz5y36EZ1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9By36A1UAT5b9Aq/Ng1UUm3si2K2WwSSXQ+lak0AAKAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//Z';
  child.photos.push({id:photoId,status:'approved',label:'演示照片 · 手工活动（示例插画）'});
 }
 function seed(d){
  if(d.seedFixtureVersion===4)return d;
  if(d.seedFixtureVersion===2||d.seedFixtureVersion===3){
    for(const ev of d.events||[])if(/^demo-seeded-history-[01]$/.test(ev.id))for(const child of ev.roster||[])if(child.memberId===old.memberId&&child.report?.scores){for(const [key,value] of Object.entries(child.report.scores))if(typeof value==='number'&&value>5)child.report.scores[key]=5;}
    seedIllustration(d);d.seedFixtureVersion=4;write(d);return d;
  }
  const sf=d.families.find(f=>f.id==='seed-family');if(!sf)return d;
  const history=[
    {title:'社区小小志愿者',date:'2026-11-28',venue:'演示社区服务中心',points:15,scores:{participation:5,responsibility:4,cooperation:5,communication:4,empathy:4,reflection:3},comment:'小芽主动加入小组，在整理公益物资时愿意帮助同伴。',advice:'下次可以尝试向大家介绍自己负责的任务。'},
    {title:'冬日暖心公益实践',date:'2026-12-12',venue:'演示社区活动室',points:20,scores:{participation:5,responsibility:5,cooperation:5,communication:5,empathy:5,reflection:4},comment:'遇到困难时能与伙伴商量，主动邀请落单的小朋友参与。',advice:'回家后可以和家长一起分享今天的一件善意小事。'}
  ];
  for(let i=0;i<history.length;i++){const h=history[i],e=mkEvent(h.title,h.date,h.venue);e.id='demo-seeded-history-'+i;e.closed=true;e.confirmed=true;e.roster=[{id:old.memberId,memberId:old.memberId,name:old.name,group:'红组',attended:true,consent:false,photos:[],report:{scores:h.scores,comment:h.comment,advice:h.advice,published:true}}];e.entries=[{id:'fixture-ledger-'+i,memberId:old.memberId,delta:h.points,reason:'参与活动（演示）',at:h.date+'T02:30:00Z',reversed:false}];if(!d.events.some(x=>x.id===e.id))d.events.push(e)}
  sf.activityCount=3;sf.lastActivityDate=today();seedIllustration(d);d.seedFixtureVersion=4;write(d);return d
 }
 // MEIDE_DEMO_ROSTER_V1: fictional demonstration-only roster; no writes to any real account.
 function ensureDemoRoster(d){
   if(d.seedCrowdV1)return d;
   const active=d.events.filter(x=>!x.closed&&(x.title==='社会实践体验课'||x.title==='公益市集'));
   if(!active.length)return d;
   const people=[['演示小禾','红组',11,'主动协助队友完成任务，愿意倾听大家的意见。'],['演示小星','黄组',8,'敢于向市民介绍小组任务，表达清晰。'],['演示阿橙','蓝组',16,'主动整理公益物品，帮助同伴完成分工。'],['演示米粒','绿组',6,'遇到困难时先和伙伴商量，愿意尝试新的办法。'],['演示小树','蓝组',13,'邀请落单的小朋友一起参加，积极分享活动收获。']];
   let f=d.families.find(x=>x.id==='seed-crowd-family');
   if(!f){f={id:'seed-crowd-family',parentName:'虚构演示家长',parentContact:'19900000003',source:'activity',registeredDate:today(),registrationComplete:true,revision:1,interests:[],children:[],activityCount:active.length,lastActivityDate:today()};d.families.push(f)}
   for(let i=0;i<people.length;i++){
     const [name,group,points,comment]=people[i],mid='demo-crowd-'+i;
     let c=f.children.find(x=>x.memberId===mid);
     if(!c){c={memberId:mid,memberCode:'MD-'+(100+i).toString(16).padStart(32,'0').toUpperCase(),name,birthday:'2017-09-01',age:9,ageBand:'7-9',school:'演示小学',grade:'小学三年级'};f.children.push(c)}
     for(let j=0;j<active.length;j++){
       const e=active[j];if(j>0&&i>2)continue;
       if(!e.roster.some(x=>x.memberId===mid)){
         e.roster.push({id:mid,memberId:mid,name,group,attended:true,consent:true,photos:[],report:{scores:{participation:4+i%2,responsibility:3+i%3,cooperation:4+i%2,communication:4,empathy:4+i%2,reflection:3+i%3},comment,advice:'与家长分享今天的一次合作和一个新收获。',published:i===2||i===4}});
         e.entries.push({id:'demo-crowd-ledger-'+j+'-'+i,memberId:mid,delta:points,reason:'本场公益实践（演示）',at:now(),reversed:false});
       }
       const existing=e.roster.find(x=>x.memberId===old.memberId);
       if(existing&&!existing.report)existing.report={scores:{participation:5,responsibility:4,cooperation:5,communication:4,empathy:5,reflection:4},comment:'主动参与团队活动，与伙伴商量任务安排。',advice:'回家后分享今天的一件善意小事。',published:false};
     }
   }
   d.seedCrowdV1=true;write(d);return d;
 }
 // MEIDE_VOLUNTEER_DEMO_V2: two demo activities, volunteer directory, and existing role-specific service formula.
 function seedVolunteerDemo(d){
  if(d.volunteerDemoV2)return d;
  const ongoing=d.events.find(e=>e.title==='社会实践体验课'&&!e.closed),past=d.events.find(e=>e.id==='demo-seeded-history-1');
  if(!ongoing||!past)return d;
  const names=['演示志愿者','小林','小周','小陈','小许','小姚','小孟','小吴','小何','小郑','小李','小宋','小蔡','小唐','小方'];
  const gr=['红组','红组','黄组','黄组','蓝组','蓝组','绿组','绿组','紫组','紫组'];
  const people=names.map((name,i)=>({name,username:i===0?PHONE:'volunteer_'+String(i+1).padStart(2,'0'),role:i<10?'lead':i<12?'sign':'stall',group:gr[i]||''}));
  d.volunteerDirectory=people.map(v=>({name:v.name,username:v.username}));
  for(const e of [ongoing,past]){
   if(e===past){
    const crowd=d.families.find(f=>f.id==='seed-crowd-family');
    for(const [i,c] of (crowd?.children||[]).entries()){
     if(!e.roster.some(x=>x.memberId===c.memberId)){
      e.roster.push({id:c.memberId,memberId:c.memberId,name:c.name,group:gr[i*2]||'红组',attended:true,consent:true,photos:[],report:{scores:{participation:5,responsibility:4,cooperation:5,communication:4,empathy:5,reflection:4},comment:'主动参与小组公益实践，与伙伴共同完成任务。',advice:'分享今天的一次善意行动。',published:true,author:people[Math.min(i*2,8)].username}});
      e.entries.push({id:'past-demo-ledger-'+i,memberId:c.memberId,delta:12+i,reason:'冬日暖心公益实践（演示）',at:e.date+'T03:00:00Z',reversed:false});
     }
    }
    const own=e.roster.find(x=>x.memberId===old.memberId);if(own?.report)own.report.author=PHONE;
    // Assign completed volunteer roles from the demonstration roster; not real attendees.
    e.summary='小导游礼仪与双语表达培训、关爱自闭症儿童公益义卖、分组协作与成长复盘。';
   }
   e.assignments=people.map(v=>({...v,confirmed:e===past,points:0,balance:0}));
   for(const v of e.assignments){
    if(!v.confirmed)continue;
    if(v.role==='lead'){const assigned=e.roster.filter(c=>c.group===v.group);v.points=5+assigned.length+2*assigned.filter(c=>c.report?.published&&c.report.author===v.username).length}
    else if(v.role==='sign'){v.points=Math.round((10+e.roster.length/20)*100)/100}
    else v.points=15;
    v.balance=v.points;
   }
   const own=e.assignments.find(v=>v.username===PHONE);e.role=own.role;e.group=own.group;e.confirmed=own.confirmed;e.points=own.points;
  }
  const earned=past.assignments.find(v=>v.username===PHONE).points;
  if(!d.volunteerLedger.some(x=>x.id==='demo-winter-vol-service'))d.volunteerLedger.push({id:'demo-winter-vol-service',eventId:past.id,delta:earned,reason:'志愿服务 · '+past.title,at:past.date+'T09:00:00Z'});
  d.volunteerPoints=d.volunteerLedger.reduce((n,x)=>n+Number(x.delta||0),0);
  // Keep previous local test events and family histories; hide them from the initial staff/volunteer activity selectors.
  d.demoHiddenEvents=d.events.filter(e=>e.id!==ongoing.id&&e.id!==past.id).map(e=>e.id);
  d.volunteerDemoV2=true;write(d);return d;
 }
 // MEIDE_REPORT_TEMPLATES_V1: two shared templates per fictional demo event.
 function reportTemplatesFor(e){
  const winter=e.title==='冬日暖心公益实践';
  return winter?[
   {id:'warm-1',label:'活动叙事版',body:'在本次活动中，{name}参加了“红领巾双语小先生”培训，学习小导游的礼仪与表达技巧，随后走进关爱自闭症儿童的公益市集，为星星的孩子献出一份爱心。本次活动着重培养同理心与沟通表达能力，引导孩子在合作中主动关照他人、勇于尝试、承担责任，并学会反思和分享。'},
   {id:'warm-2',label:'简洁成长版',body:'这次冬日暖心公益实践，{name}体验了小导游礼仪、双语表达和关爱自闭症儿童的公益市集。活动围绕沟通表达、同理心与团队合作展开，让孩子在真实公益场景中理解善意与责任。'}
  ]:[
   {id:'practice-1',label:'活动叙事版',body:'在本次活动中，{name}参加了“{title}”。活动通过小组任务、沟通互动和公益实践，引导孩子认识自己的能力，在伙伴协作中学习主动参与、表达、承担责任，以及关照他人。'},
   {id:'practice-2',label:'简洁成长版',body:'这次“{title}”，{name}和小伙伴一起体验社会实践。课程围绕团队合作、表达与同理心展开，鼓励孩子勇于尝试、发现善意并分享自己的收获。'}
  ];
 }
 function ensureReportTemplates(d){let changed=false;for(const e of d.events||[]){if(!Array.isArray(e.reportTemplates)||e.reportTemplates.length<2){e.reportTemplates=reportTemplatesFor(e);changed=true}}if(changed)write(d);return d}
 function read(){try{return ensureReportTemplates(seedVolunteerDemo(ensureDemoRoster(seed(JSON.parse(localStorage.getItem(KEY))||init()))))}catch{return ensureReportTemplates(seedVolunteerDemo(ensureDemoRoster(seed(init()))))}}
 function write(d){localStorage.setItem(KEY,JSON.stringify(d))}
 if(!localStorage.getItem(KEY))write(ensureReportTemplates(seedVolunteerDemo(ensureDemoRoster(seed(init())))));else read();
 function fail(m){throw new Error(m)}
 const copy=o=>JSON.parse(JSON.stringify(o));
 const phoneOf=x=>String(x||'').replace(/^\+86\s*/,'');
 const validPhone=x=>/^\d{11}$/.test(x);
 const parentToken=phone=>phone===PHONE?role.parent:'demo-parent:'+phone;
 const tokenPhone=t=>t===role.seed?'19900000001':t===role.parent?PHONE:String(t).startsWith('demo-parent:')?String(t).slice(12):PHONE;
 const familyId=t=>t===role.seed?'seed-family':t===role.parent?'registered-family':'registered-family:'+tokenPhone(t);
 const isParent=t=>t===role.parent||t===role.seed||(/^demo-parent:\d{11}$/.test(t));
 const context=t=>({parent:isParent(t),volunteer:t===role.volunteer,staff:t===role.staff});
 function registry(d){if(!d.demoAccounts){d.demoAccounts={};if(d.registered){d.demoAccounts[PHONE]={legacy:true};d.lastDemoPhone=PHONE}write(d)}return d.demoAccounts}
 async function passwordDigest(phone,password){const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('local-demo:'+phone+':'+password));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
 async function accountPassword(phone,account,password){if(!account)return false;if(account.legacy)return password===PASS;return account.digest===await passwordDigest(phone,password)}

 function family(d,token=role.parent){return d.families.find(f=>f.id===familyId(token))||{parentName:'',parentContact:tokenPhone(token),children:[],registrationComplete:false,revision:0,contactLocked:true}}
 function children(d,token){
  return d.families.filter(f=>token===role.staff||f.id===familyId(token)).flatMap(f=>f.children.map(c=>{
   const events=d.events.filter(e=>e.roster.some(x=>x.memberId===c.memberId));
   const ledger=events.flatMap(e=>e.entries.filter(x=>x.memberId===c.memberId&&!x.reversed));
   const req=d.requests.filter(x=>x.memberId===c.memberId), balance=ledger.reduce((a,x)=>a+x.delta,0)-req.filter(r=>r.status!=='cancelled').reduce((a,r)=>a+r.cost,0);
   return {...c,balance,lifetime:ledger.filter(x=>x.delta>0).reduce((a,x)=>a+x.delta,0),ledger,tags:d.tags[c.memberId]||[],requests:req,activities:events.map(e=>{let x=e.roster.find(x=>x.memberId===c.memberId);return {...e,eventId:e.id,group:x.group,consent:x.consent,captureRevoked:!!x.captureRevoked,photos:context(token).parent?(x.photos||[]).filter(p=>['approved','normal','select'].includes(p.status)):x.photos}}),reports:events.flatMap(e=>{let x=e.roster.find(x=>x.memberId===c.memberId);return x.report&& (token===role.staff||x.report.published)?[{...x.report,eventId:e.id,date:e.date,title:e.title}]:[]})}
  }))
 }
// MEIDE_BATCH_REPORT_V1. Demo-only state operations. No remote AI/API call.
function reportBatchAction(a,q,e,ctx){
 const reject=msg=>{throw Error(msg)};
 if(!ctx.staff)reject('需要管理员权限');
 if(!e)reject('活动不存在');
 const rFor=memberId=>e.roster.find(c=>c.memberId===memberId);
 const version=c=>String(c.report?.reviewVersion||'');
 const templates=e.reportTemplates||[];
 const scrub=(v)=>{let t=String(v||'');for(const member of e.roster)if(member.name)t=t.split(member.name).join('{name}');return t.replace(/\b[0-9]{7,}\b/g,'[已隐去]').replace(/\b\S+@\S+\b/g,'[已隐去]')};
 const batch=e.reportBatch;
 const current=()=>{if(!batch||q.batchId!==batch.id)reject('当前批次已变化，请重新导出');for(const x of batch.members){const c=rFor(x.memberId);if(!c||c.report?.published||version(c)!==x.version)reject('初审记录有变化，请重新导出')};return batch;};
 if(a==='report_first_review'){
  const c=rFor(q.memberId);if(!c?.report||c.report.published||!String(c.report.comment||'').trim())reject('请先提交有效的观察记录');
  if(templates.length<2)reject('请先建立至少两套活动模板');
  const t=templates.find(t=>t.id===q.templateId)||templates[0];
  c.report={...c.report,templateId:t.id,templateText:t.body,stage:'reviewed',reviewVersion:crypto.randomUUID(),reviewedAt:new Date().toISOString()};return {ok:true};
 }
 if(a==='report_batch_export'){
  if(templates.length<2)reject('请先提交至少两套模板');
  const eligible=e.roster.filter(c=>c.report?.stage==='reviewed'&&!c.report.published);if(!eligible.length)reject('没有已初审、尚未发布的报告');
  const b={id:crypto.randomUUID(),members:eligible.map((c,i)=>({key:'R'+String(i+1).padStart(3,'0'),memberId:c.memberId,version:version(c)})),templates:JSON.stringify(templates),createdAt:new Date().toISOString()};e.reportBatch=b;
  const payload={schema:'meide-report-batch-v1',batchId:b.id,event:{title:e.title,date:e.date},instructions:'仅润色实际观察和建议。用{name}作为姓名占位，不编造事实、名次或评价，不改变记录顺序、编号、积分、分数；输出 {schema,batchId,reports:[{key,comment,advice}]}。',reports:b.members.map(m=>{const c=rFor(m.memberId),r=c.report;return {key:m.key,template:scrub(r.templateText),group:scrub(c.group),scores:r.scores,points:(e.entries||[]).filter(x=>x.memberId===m.memberId&&!x.reversed).reduce((t,x)=>t+Number(x.delta),0),observation:scrub(r.comment),advice:scrub(r.advice)}})};
  return {ok:true,payload};
 }
 if(a==='report_batch_import'){
  const b=current();if(b.templates!==JSON.stringify(templates))reject('模板已变化，请重新导出');
  if(!Array.isArray(q.reports)||q.reports.length!==b.members.length)reject('报告数量不匹配');
  const keys=new Set();for(const x of q.reports){if(!b.members.some(m=>m.key===x.key)||keys.has(x.key)||typeof x.comment!=='string'||!x.comment.trim()||x.comment.length>500||typeof x.advice!=='string'||x.advice.length>500)reject('报告编号、观察或建议格式不正确');keys.add(x.key)}
  b.results=q.reports.map(r=>({key:r.key,comment:r.comment.trim(),advice:r.advice.trim()}));b.finalReviewedAt=null;return {ok:true};
 }
 if(a==='report_batch_review'){
  const b=current();if(!b.results||b.templates!==JSON.stringify(templates))reject('尚未导入当前批次');
  return {ok:true,batchId:b.id,reports:b.members.map(m=>{const c=rFor(m.memberId),result=b.results.find(r=>r.key===m.key);return {key:m.key,name:c.name,raw:c.report.comment,comment:result.comment,advice:result.advice,template:c.report.templateText,scores:c.report.scores,group:c.group}})};
 }
 if(a==='report_batch_publish'){
  const b=current();if(!b.results||b.templates!==JSON.stringify(templates))reject('尚未导入当前批次');
  if(q.confirm!==true||!Array.isArray(q.reviewedKeys)||q.reviewedKeys.length!==b.members.length||new Set(q.reviewedKeys).size!==b.members.length||!b.members.every(m=>q.reviewedKeys.includes(m.key)))reject('请逐份复核后再发布');
  for(const m of b.members){const c=rFor(m.memberId),v=b.results.find(r=>r.key===m.key);const name=s=>s.split('{name}').join(c.name||'孩子');c.report={...c.report,rawComment:c.report.comment,comment:name(v.comment),advice:name(v.advice),stage:'published',published:true,polishMode:'external-batch-reviewed',publishedAt:new Date().toISOString()};}
  delete e.reportBatch;return {ok:true,published:b.members.length};
 }
 reject('未知报告操作');
}

 async function request(path,p={},signin=false,token='') {
  let d=read();
  if(path.startsWith('/auth/')){
   const accounts=registry(d);
   if(path==='/auth/v1/verification'){const phone=phoneOf(p.phone_number);if(!validPhone(phone))fail('请输入任意11位演示数字。');d.challenge={id:id(),phone,verified:false};write(d);return {verification_id:d.challenge.id,is_user:!!accounts[phone]}}
   if(path==='/auth/v1/verification/verify'){if(p.verification_id!==d.challenge?.id||p.verification_code!==CODE)fail('演示验证码不正确，请输入 '+CODE);d.challenge.verified=true;write(d);return {verification_token:'demo-proof:'+d.challenge.id}}
   if(path==='/auth/v1/signup'||path==='/auth/v1/signin'){const phone=phoneOf(p.phone_number||p.username);if(!validPhone(phone)||!d.challenge?.verified||phone!==d.challenge.phone||p.verification_token!=='demo-proof:'+d.challenge.id)fail('演示验证未完成');if(path.endsWith('/signup')&&!accounts[phone]){const password=String(p.password||PASS);if(password.length<8||password.length>32)fail('演示密码请输入8–32位字符');accounts[phone]={digest:await passwordDigest(phone,password)}}else if(!accounts[phone])fail('请先注册演示家庭。');d.registered=true;d.lastDemoPhone=phone;d.challenge=null;write(d);return {access_token:parentToken(phone)}}
   if(path==='/auth/v2/signin/username'){
    const phone=phoneOf(p.username),route=location.pathname;
    const which=p.demoRole || (route.includes('/member-admin')||route.includes('/staff')?'staff':route.includes('/volunteer')?'volunteer':'family');
    if(which==='staff'||which==='volunteer'){if(phone!==PHONE||p.password!==PASS)fail('请使用统一演示工作人员账号 '+PHONE+' 和演示密码 '+PASS);return {access_token:which==='staff'?role.staff:role.volunteer}}
    if(!validPhone(phone)||!await accountPassword(phone,accounts[phone],String(p.password||'')))fail('演示账号或密码不正确，请先注册该演示手机号。');d.lastDemoPhone=phone;write(d);return {access_token:parentToken(phone)};
   }fail('演示不支持此认证操作。')
  }
  if(!Object.values(role).includes(token)&&!(isParent(token)&&registry(d)[tokenPhone(token)]))fail('请先使用演示账号登录。');
  const name=path.split('/').pop(),ctx=context(token);
  if(name==='member_context')return ctx;
  if(name==='member_get_own'){if(!ctx.parent)fail('仅演示家长可访问自己的档案。');return copy(family(d,token))}
  if(name==='member_save_own'){
   if(!ctx.parent)fail('无权修改家庭档案');if(token!==role.seed&&!registry(d)[tokenPhone(token)])fail('请先注册演示账号');
   let f=family(d,token);
   // Only fictitious test information is retained locally. No network calls.
   f={...f,id:familyId(token),parentName:p.p_parent_name||'演示家长',parentContact:tokenPhone(token),contactLocked:true,source:p.p_source||f.source||'activity',registeredDate:today(),registrationComplete:true,revision:(f.revision||0)+1,interests:p.p_interests||[],psychologyInterest:p.p_psychology_interest,supportTopic:p.p_support_topic,supportFormat:p.p_support_format,children:(p.p_children||[]).map(c=>({...c,memberId:c.memberId||id(),memberCode:c.memberId?f.children?.find(x=>x.memberId===c.memberId)?.memberCode||memberCode():memberCode()}))};
   if(!f.children.length)fail('请填写一个演示孩子');d.families=d.families.filter(x=>x.id!==f.id);d.families.push(f);write(d);return copy(f)
  }
  if(name==='member_enable_parent'){if(!ctx.staff)fail('无管理权限');const phone=phoneOf(p.p_username);if(!validPhone(phone))fail('请输入11位演示手机号');const accounts=registry(d);if(!accounts[phone])accounts[phone]={legacy:true};d.registered=true;d.lastDemoPhone=phone;write(d);return {}}
  if(name==='member_request_activation')return {code:'P-00000000000000000000000000000001'};
  if(name!=='member_work')fail('演示暂不支持此操作');
  const a=p.p_action,q=p.p_data||{},e=d.events.find(x=>x.id===q.eventId),c=e?.roster.find(r=>r.memberId===q.memberId);
  const all=d.families.flatMap(f=>f.children);
  const admin=()=>{if(!ctx.staff)fail('需要演示管理员权限')}, staff=()=>{if(!(ctx.staff||ctx.volunteer))fail('需要工作人员权限')}, parent=()=>{if(!ctx.parent)fail('需要家长账号')};
  if(a==='dashboard'){return {children:children(d,token),events:ctx.parent?[]:d.events.filter(e=>!(d.demoHiddenEvents||[]).includes(e.id)).map(e=>({...e,role:ctx.staff?'admin':e.role})),requests:d.requests,links:d.links,volunteerRequests:d.volunteerRequests,volunteerPoints:d.volunteerPoints,volunteerLedger:d.volunteerLedger,volunteerHistory:d.events.filter(x=>x.confirmed&&!(d.demoHiddenEvents||[]).includes(x.id)),volunteerName:'演示志愿者',volunteerDirectory:ctx.staff?(d.volunteerDirectory||[]):[]}}
  if(a==='directory'){admin();let fs=d.families.filter(f=>{let t=(f.parentName+f.parentContact+JSON.stringify(f.children)).toLowerCase();return !q.query||t.includes(q.query.toLowerCase())}).filter(f=>!q.grade||f.children.some(c=>c.grade===q.grade)).filter(f=>!q.school||f.children.some(c=>c.school?.includes(q.school))).filter(f=>!q.ageBand||f.children.some(c=>c.ageBand===q.ageBand));return {families:fs.map(f=>({...f,activityCount:d.events.filter(e=>e.roster.some(c=>f.children.some(k=>k.memberId===c.memberId))).length,lastActivityDate:today()})).slice(q.offset||0,(q.offset||0)+50),total:fs.length}}
  if(a==='create_event'){admin();let newObj={...mkEvent(q.title,q.date,q.venue),...q};d.events.unshift(newObj);write(d);return {id:newObj.id}}
  if(a==='lookup'){staff();let x=all.find(c=>c.memberCode===q.code);if(!x)fail('未找到该演示会员编号');let r=e?.roster.find(r=>r.memberId===x.memberId);return {name:x.name,attended:!!r,group:r?.group||''}}
  if(a==='attend'){staff();let x=all.find(c=>c.memberCode===q.code);if(!x||!e)fail('未找到演示活动或会员');if(e.roster.some(r=>r.memberId===x.memberId))fail('已经签到');e.roster.push({id:x.memberId,memberId:x.memberId,name:x.name,group:q.group||'红组',attended:true,consent:false,photos:[],report:null})}
  else if(a==='temporary'){staff();let x={id:id(),code:'T-'+id().replaceAll('-','').toUpperCase().slice(0,32),name:q.name,group:q.group,eventId:q.eventId};d.temp.push(x);write(d);return {code:x.code}}
  else if(a==='link'){parent();let t=d.temp.find(x=>x.code===q.code);if(!t)fail('没有此演示临时编号');d.links.push({id:id(),memberId:q.memberId,name:all.find(x=>x.memberId===q.memberId)?.name,temporaryName:t.name,group:t.group,title:d.events.find(e=>e.id===t.eventId)?.title,date:today(),eventId:t.eventId,status:'pending'})}
  else if(a==='link_status'){admin();let l=d.links.find(x=>x.id===q.linkId);if(l){l.status=q.status;if(q.status==='approved'){let ev=d.events.find(e=>e.id===l.eventId);if(ev&&!ev.roster.some(x=>x.memberId===l.memberId))ev.roster.push({id:l.memberId,memberId:l.memberId,name:l.name,group:l.group,attended:true,consent:false,photos:[],report:null})}}}
  else if(a==='self_assign'){if(!ctx.volunteer||!e||e.closed)fail('只能调整本人未结束的演示活动岗位');const v=e.assignments.find(x=>x.username===PHONE);if(!v||v.confirmed)fail('服务确认后不能自行调整岗位');if(!['lead','sign','stall'].includes(q.role))fail('请选择岗位');if(q.role==='lead'&&!q.group)fail('请选择小组');v.role=q.role;v.group=q.role==='lead'?q.group:'';e.role=v.role;e.group=v.group;}
  else if(a==='assign'){admin();if(!e)fail('找不到活动');e.assignments=e.assignments.filter(x=>x.username!==q.username);if(q.role!=='remove'){e.assignments.push({username:q.username,role:q.role,group:q.group||'',confirmed:false,points:0,balance:d.volunteerPoints});e.role=q.role;e.group=q.group||''}}
  else if(a==='confirm_service'){admin();e.confirmed=true;e.points=5;let v=e.assignments.find(x=>x.username===q.username);if(v)v.confirmed=true;d.volunteerPoints+=5;d.volunteerLedger.push({delta:5,reason:'确认演示服务',at:now()})}
  else if(a==='points'||a==='game'){staff();if(!e||!c)fail('请先签到');e.entries.push({id:id(),memberId:q.memberId,delta:a==='game'?-q.cost:q.delta,reason:q.reason||q.item,at:now(),reversed:false})}
  else if(a==='reverse'){admin();let r=e.entries.find(x=>x.id===q.entryId);if(r)r.reversed=true}
  else if(['report_first_review','report_batch_export','report_batch_import','report_batch_review','report_batch_publish'].includes(a)){const result=reportBatchAction(a,q,e,ctx);write(d);return result}
  else if(a==='save_report_templates'){admin();if(!e)fail('找不到活动');if(!Array.isArray(q.templates)||q.templates.length<2||q.templates.some(t=>!t.label||!t.body||String(t.body).length>1000))fail('请填写两套完整模板');e.reportTemplates=q.templates.map(t=>({id:String(t.id),label:String(t.label),body:String(t.body)}))}
  else if(a==='report'){staff();if(!c)fail('请先签到');if(q.published||c.report?.published)fail('请通过批量复核发布');c.report={stage:'submitted',scores:q.scores,comment:q.comment,advice:q.advice||'',published:!!q.published,eventId:e.id,title:e.title,date:e.date,...(q.templateText?{templateText:String(q.templateText),templateId:q.templateId}:c.report?.templateText?{templateText:c.report.templateText,templateId:c.report.templateId}:{}),...(q.polishMode?{polishMode:q.polishMode}:{})}}
  else if(a==='consent'){parent();if(!c||!family(d,token).children.some(x=>x.memberId===q.memberId))fail('没有该演示活动');c.consent=!!q.consent;c.captureRevoked=!q.consent}
  else if(a==='photo'){staff();if(!c)fail('未找到本场孩子');let i=id();d.photos[i]=q.data;c.photos.push({id:i,status:'pending'})}
  else if(a==='image'){const image=d.photos[q.photoId];if(!image)fail('暂无演示照片');if(ctx.staff||ctx.volunteer){const authorized=d.events.some(ev=>ev.roster.some(rr=>(rr.photos||[]).some(ph=>ph.id===q.photoId&&ph.status!=='rejected')));if(!authorized)fail('没有本场演示照片')}if(ctx.parent){const own=new Set(family(d,token).children.map(x=>x.memberId));const visible=d.events.some(ev=>ev.roster.some(rr=>own.has(rr.memberId)&&(rr.photos||[]).some(ph=>ph.id===q.photoId&&['approved','normal','select'].includes(ph.status))));if(!visible)fail('没有可查看的演示照片')}return {data:image}}
  else if(a==='photo_status'||a==='moderate'){admin();if(!['approved','normal','select','rejected'].includes(q.status))fail('无效审核状态');let found=false;for(let ev of d.events)for(let rr of ev.roster)for(let ph of rr.photos)if(ph.id===q.photoId){ph.status=q.status;found=true;if(q.status==='rejected')delete d.photos[ph.id]}if(!found)fail('找不到照片')}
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
  if(which==='register'){location.href='/demo/ai-start.html?register=1#/home';return}
  const d=read(),accounts=registry(d),lastPhone=d.lastDemoPhone||Object.keys(accounts).at(-1)||PHONE;const requestedPhone=which.startsWith('alias:')?which.slice(6):lastPhone;
  const mapping={newparent:[parentToken(requestedPhone),'family','/demo/member/start.html?revision=3'],seed:[role.seed,'family','/demo/member/start.html?revision=3'],volunteer:[role.volunteer,'volunteer','/demo/volunteer/start.html?revision=3'],staff:[role.staff,'staff','/demo/member-admin/start.html?revision=3']};
  const item=which.startsWith('alias:')&&accounts[requestedPhone]?mapping.newparent:mapping[which];if(!item)return;
  if(which==='newparent'&&!accounts[requestedPhone]){location.href='/demo/ai-start.html?register=1#/home';return}
  const [token,key,path]=item;
  sessionStorage.setItem('md-demo-session',JSON.stringify({token,ctx:context(token),username:isParent(token)?tokenPhone(token):PHONE}));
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
  const d=read(),accounts=registry(d),token=sessionStorage.getItem('md-demo-member:family')||sessionStorage.getItem('md-demo-member:volunteer')||sessionStorage.getItem('md-demo-member:staff');
  const which=token===role.seed?'seed':isParent(token)?(tokenPhone(token)===(d.lastDemoPhone||PHONE)?'newparent':'alias:'+tokenPhone(token)):token===role.volunteer?'volunteer':token===role.staff?'staff':new URLSearchParams(location.search).has('register')?'register':'home';
  for(const [value,name] of [['home','首页（未登录）'],['register','新家庭 · 注册演示'],['newparent',Object.keys(accounts).length?'刚注册的家庭 · 继续演示':'刚注册的家庭 · 尚未注册'],...Object.keys(accounts).filter(phone=>phone!==(d.lastDemoPhone||PHONE)).map(phone=>['alias:'+phone,'其他已注册演示家庭 · 尾号'+phone.slice(-4)]),['seed','已有档案的家庭 · 演示小芽'],['volunteer','志愿者 · 现场签到'],['staff','工作人员 · 管理后台']]){const op=document.createElement('option');op.value=value;op.textContent=name;if(value==='newparent'&&!Object.keys(accounts).length)op.disabled=true;select.append(op)}
  select.value=which;select.onchange=()=>switchAccount(select.value);label.append(select);
  const reset=document.createElement('button');reset.type='button';reset.textContent='重置演示数据';reset.style.cssText='font:inherit;border:0;background:none;text-decoration:underline;color:inherit;cursor:pointer;padding:6px';reset.onclick=()=>switchAccount('reset');
  const note=document.createElement('span');note.textContent='不发送真实短信 · 不连接正式库';note.style.cssText='font-size:12px;opacity:.8;white-space:nowrap';
  inner.append(title,label,note,reset);div.append(inner);document.body.prepend(div);
  // Keep the website navigation beneath the demo selector at every viewport width.
  const header=document.querySelector('body > header');const syncHeight=()=>{if(header)header.style.top=div.getBoundingClientRect().height+'px';const sub=document.querySelector('.search-panel');if(sub)sub.style.top=(div.getBoundingClientRect().height+80)+'px'};syncHeight();if(window.ResizeObserver)new ResizeObserver(syncHeight).observe(div);else window.addEventListener('resize',syncHeight);
  if(!token&&which==='register'){setTimeout(()=>{const b=document.getElementById('navAuth');if(b)b.click()},200)}
 });
})();
