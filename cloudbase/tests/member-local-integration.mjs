import {readdir,readFile,stat} from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const root=process.cwd(),require=createRequire(path.join(root,'test-loader.cjs'));
const {chromium}=require('playwright'), {PGlite}=await import(path.join(root,'node_modules/@electric-sql/pglite/dist/index.js'));
const db=new PGlite();const build=path.resolve(process.env.MEMBER_BUILD||path.join(root,'cloudbase/.site-build'));
const mig='cloudbase/migrations';
for(const f of ['cloudbase/tests/member-auth-stub.sql',...(await readdir(mig)).sort().filter(f=>f.endsWith('.sql')&&!f.includes('seed')).map(f=>mig+'/'+f)])await db.exec(await readFile(f,'utf8'));
const users=['virtual-staff','virtual-guardian','virtual-second','virtual-vol','virtual-community'];
for(const uid of users)await db.query('INSERT INTO auth.users(sub,username) VALUES ($1,$1)',[uid]);
await db.query("INSERT INTO public.md_profiles(uid,name,role) VALUES ('virtual-staff','合成管理员','admin'),('virtual-vol','合成志愿者','volunteer')");
const api={
  member_context:['select public.member_context() as v',[]],
  member_get_own:['select public.member_get_own() as v',[]],
  member_enable_parent:['select public.member_enable_parent($1) as v',['p_username']],
  member_search:['select public.member_search($1,$2,$3,coalesce($4,0)) as v',['p_age_band','p_interest','p_psychology','p_offset']],
  member_work:['select public.member_work($1,$2::jsonb) as v',['p_action','p_data']],
  member_save_own:['select public.member_save_own($1,$2,$3,$4,$5,$6::jsonb,$7::text[],$8,$9) as v',['p_parent_name','p_parent_contact','p_source','p_support_topic','p_support_format','p_children','p_interests','p_psychology_interest','p_revision']],
};
async function call(uid,name,data={}){
 const [sql,args]=api[name];return db.transaction(async tx=>{
   await tx.exec('set local role authenticated');
   await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[uid]);
   const values=args.map(k=>['p_children','p_data'].includes(k)?JSON.stringify(data[k]??(k==='p_children'?[]:{})):data[k]??null);
   return (await tx.query(sql,values)).rows[0].v;
 });
}
await call('virtual-staff','member_enable_parent',{p_username:'virtual-guardian'});
await call('virtual-staff','member_enable_parent',{p_username:'virtual-second'});
const server=http.createServer(async (req,res)=>{
 const pp=new URL(req.url,'http://localhost').pathname;const target=path.join(build,decodeURIComponent(pp),pp.endsWith('/')?'index.html':'');
 try {
  if(!target.startsWith(build+path.sep)||!(await stat(target)).isFile())throw Error();
  const kind={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'}[path.extname(target)];
  res.writeHead(200,{'content-type':kind??'application/octet-stream'});res.end(await readFile(target));
 } catch {res.writeHead(404);res.end()}
});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
const harness=[];
async function visit(route,user,width=390,reducedMotion='no-preference'){
 const c=await browser.newContext({viewport:{width,height:844},reducedMotion});
 const page=await c.newPage();
 page.on('pageerror',e=>{harness.push(e.message);console.log('pageerror',e.message)});
 await c.route('https://*.api.tcloudbasegateway.com/**',async route=>{
   const req=route.request(),u=new URL(req.url());let data={};
   try{data=req.postDataJSON()||{}}catch{}
   if(req.method()==='OPTIONS')return route.fulfill({status:200,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'POST','access-control-allow-headers':'content-type,authorization'}});
   const headers={'access-control-allow-origin':'*'};
   if(u.pathname==='/auth/v2/signin/username'){
     assert(users.includes(data.username));return route.fulfill({status:200,headers,json:{access_token:data.username}});
   }
   const name=u.pathname.split('/').at(-1),uid=req.headers()['authorization']?.slice(7);
   assert(users.includes(uid));assert(api[name],name);await (async()=>{
     try{const json=await call(uid,name,data);await route.fulfill({status:200,headers,json});}
     catch(e){console.log('RPC',name,e.code,e.message);await route.fulfill({status:e.code==='42501'?403:400,headers,json:{message:e.message}});}
   })();
 });
 await page.goto(base+route);await page.locator('#username').fill(user);await page.locator('#password').fill('synthetic-only');await page.getByRole('button',{name:'登录',exact:true}).click();
 return page;
}
// Synthetic login is routed entirely inside Playwright. All membership operations use isolated PostgreSQL.
try {
const guide=await browser.newPage({reducedMotion:'reduce'});
guide.on('pageerror',e=>harness.push(e.message));
await guide.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
await guide.goto(base+'/member/');
await guide.getByRole('link',{name:'第一次参加？查看开通指南'}).click({timeout:3500});
await guide.getByRole('heading',{name:'如何开通家庭会员'}).waitFor({timeout:3500});
assert.equal(await guide.locator('input, form, #phone').count(),0);
assert.equal(await guide.locator('.join-steps li').count(),3);
for(const width of [320,390,768,1280]){
  await guide.setViewportSize({width,height:844});
  assert(await guide.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(process.env.SHOTDIR)await guide.screenshot({path:process.env.SHOTDIR+'/guide'+width+'.png',fullPage:true});
}
await guide.getByRole('link',{name:'已有账号，去登录'}).click();
assert(await guide.locator('#username').isVisible());
assert.equal(await guide.locator('#phone').count(),0);
await guide.close();
console.log('PASS real staff enrollment guidance without a fake SMS button, return to existing login');
const unauth=await visit('/member-admin/','virtual-guardian');
await unauth.getByText('账号未开通此入口权限',{exact:false}).waitFor({timeout:15000});
const family=await visit('/member/?method=password','virtual-guardian');
await family.getByRole('heading',{name:'家长信息',exact:true}).waitFor();
await family.getByLabel('家长真实姓名').fill('虚构联调监护人');
await family.getByLabel('联系电话').fill('00000000000');
await family.getByLabel('您从哪里了解到我们？').selectOption('community');
await family.getByRole('button',{name:'下一步',exact:true}).click();
await family.getByRole('heading',{name:'孩子资料',exact:true}).waitFor();
await family.getByRole('button',{name:'上一步'}).click();
assert.equal(await family.getByLabel('家长真实姓名').inputValue(),'虚构联调监护人');
await family.getByRole('button',{name:'下一步',exact:true}).click();
await family.getByRole('button',{name:'＋ 添加孩子',exact:true}).click();
for(let i=0;i<2;i++){
  await family.getByLabel('孩子姓名',{exact:true}).nth(i).fill('虚构联调孩子'+(i+1));
  await family.getByLabel('出生日期',{exact:true}).nth(i).fill('2018-04-01');
  await family.getByLabel('就读学校',{exact:true}).nth(i).fill('虚构联调小学');
  await family.locator('select.childGrade').nth(i).selectOption('小学2年级');
}
await family.getByRole('button',{name:'下一步',exact:true}).click();
await family.getByRole('button',{name:'跳过选填',exact:true}).click();
await family.locator('input[type=checkbox][required]').check();
await family.getByRole('button',{name:'完成注册',exact:true}).click();
await family.getByRole('heading',{name:'虚构联调孩子1',exact:true}).waitFor({timeout:15000});
assert(await family.getByRole('button',{name:'会员码',exact:true}).isVisible());
const childChoice=family.getByRole('combobox',{name:'切换孩子',exact:true});
assert.equal(await childChoice.evaluate(e=>e.getBoundingClientRect().top<innerHeight),true);
await childChoice.selectOption('1');
await family.getByRole('heading',{name:'虚构联调孩子2',exact:true}).waitFor();
const data=await call('virtual-guardian','member_get_own');
assert.equal(data.children.length,2);assert.equal((await db.query("select psychology_interest from public.md_families where owner_uid='virtual-guardian'")).rows[0].psychology_interest,null);
const other=await call('virtual-second','member_get_own');assert.equal(other.children.length,0);
const staff=await visit('/member-admin/','virtual-staff',1280,'reduce');await staff.getByText('会员管理',{exact:true}).first().waitFor();
await db.query("UPDATE public.md_families SET registered_at=$1::timestamptz WHERE owner_uid='virtual-guardian'",['2026-12-14T16:05:00Z']);
const thisDay=await call('virtual-staff','member_work',{p_action:'directory',p_data:{registeredFrom:'2026-12-15',registeredTo:'2026-12-15',grade:'小学2年级',source:'community'}});
assert.equal(thisDay.total,1);assert.equal(thisDay.families[0].registeredDate,'2026-12-15');
const priorDay=await call('virtual-staff','member_work',{p_action:'directory',p_data:{registeredFrom:'2026-12-14',registeredTo:'2026-12-14'}});
assert.equal(priorDay.total,0);
await staff.getByRole('combobox',{name:'注册日期',exact:true}).selectOption('custom');
await staff.getByLabel('注册开始日期',{exact:true}).fill('2026-12-14');
await staff.getByLabel('注册截止日期',{exact:true}).fill('2026-12-14');
await staff.getByRole('button',{name:'查找家庭',exact:true}).click();
await staff.getByText('没有符合条件的家庭。',{exact:true}).waitFor();
await staff.getByLabel('注册开始日期',{exact:true}).fill('2026-12-15');
await staff.getByLabel('注册截止日期',{exact:true}).fill('2026-12-15');
await staff.getByRole('button',{name:'查找家庭',exact:true}).click();
await staff.getByText('注册 2026-12-15',{exact:false}).waitFor();

const dir=(uid,p_data)=>call(uid,'member_work',{p_action:'directory',p_data});
await assert.rejects(dir('virtual-guardian',{school:'联调小学'}),/权限/);
await assert.rejects(dir('virtual-vol',{school:'联调小学'}),/权限/);
const target=(await call('virtual-staff','member_work',{p_action:'create_event',p_data:{title:'联调已到场活动',date:'2026-12-13'}})).id;
await db.query("INSERT INTO public.mdx_attendance(event_id,child,grp,actor) SELECT $1,id,'红组','virtual-staff' FROM public.md_member_children WHERE owner_uid='virtual-guardian'",[target]);
assert.equal((await dir('virtual-staff',{activityId:target,school:'联调小学',participation:'once',activeSince:'2026-12-13'})).families[0].activityCount,1);
assert.equal((await dir('virtual-staff',{activityId:target,school:'联调小学',participation:'repeat'})).total,0);
assert.equal((await dir('virtual-staff',{activityId:target,school:'联调小学',activeSince:'2026-12-14'})).total,0);
assert.equal((await dir('virtual-staff',{school:'不相干学校',activityId:target})).total,0);
assert.equal((await dir('virtual-staff',{school:'联调小学',psychologyUnset:true})).total,1);
assert.equal((await dir('virtual-staff',{school:'联调小学',supportFormat:'private'})).total,0);
await staff.getByText('更多筛选',{exact:true}).click();
await staff.getByLabel('学校',{exact:true}).fill('不相干学校');
await staff.getByRole('button',{name:'查找家庭',exact:true}).click();
await staff.getByText('没有符合条件的家庭。',{exact:true}).waitFor();
await staff.getByLabel('学校',{exact:true}).fill('联调小学');
await staff.getByLabel('家庭到场次数',{exact:true}).selectOption('once');
await staff.getByRole('button',{name:'查找家庭',exact:true}).click();
await staff.getByText('到场 1 场 · 最近 2026-12-13',{exact:false}).waitFor();

await call('virtual-staff','member_work',{p_action:'create_event',p_data:{title:'实际应选错的另一场',date:'2026-12-22'}});
await staff.getByRole('button',{name:'活动管理',exact:true}).click();
await staff.getByRole('button',{name:'新建活动',exact:true}).click();
const form=staff.getByRole('dialog');
await form.getByRole('textbox',{name:'活动名称',exact:true}).fill('同日另一场');
await form.getByLabel('活动日期',{exact:true}).fill('2026-12-20');
await form.getByLabel('开始时间（选填）',{exact:true}).fill('10:00');
await form.getByLabel('结束时间（选填）',{exact:true}).fill('11:00');
await form.getByLabel('活动地点（选填）',{exact:true}).fill('测试会堂');
await form.getByRole('button',{name:'创建活动',exact:true}).click();
await staff.getByRole('heading',{name:'同日另一场',exact:true}).waitFor();
assert(await staff.getByRole('textbox',{name:'志愿者用户名'}).isVisible());
const fixtures=(await call('virtual-staff','member_work',{p_action:'dashboard'})).events.find(e=>e.title==='同日另一场');
assert.equal(fixtures.venue,'测试会堂');
await staff.getByRole('textbox',{name:'志愿者用户名'}).fill('virtual-vol');
await staff.getByRole('combobox',{name:'岗位',exact:true}).selectOption('sign');
await staff.getByRole('button',{name:'保存安排',exact:true}).click();
await staff.getByText('virtual-vol',{exact:true}).waitFor();
const vol=await visit('/volunteer/','virtual-vol',390,'reduce');
await vol.getByRole('heading',{name:'我参加的活动',exact:true}).waitFor(); await vol.getByRole('button',{name:'现场工作',exact:true}).click(); await vol.getByRole('heading',{name:'同日另一场',exact:true}).waitFor();
assert(await vol.getByRole('combobox',{name:'选择活动'}).isVisible());
assert(await vol.getByRole('combobox',{name:'选择岗位'}).isVisible());
assert.equal(await vol.locator('.event-pass #current-event').count(),1);
assert.equal(await vol.locator('.job-panel #assigned-role').count(),1);
assert.equal(await vol.locator('.event-pass #assigned-role').count(),0);
for(const width of [320,390,768,1280]){
  await vol.setViewportSize({width,height:844});
  const delta=await vol.evaluate(()=>{
    const cy=s=>{const b=document.querySelector(s).getBoundingClientRect();return b.top+b.height/2};
    return Math.abs(cy('.event-pass .eyebrow')-cy('.event-pass .event-choose'));
  });
  assert(delta<1,'activity picker not vertically centered at '+width+': '+delta);
  if(process.env.SHOTDIR)await vol.screenshot({path:process.env.SHOTDIR+'/volunteer'+width+'.png',fullPage:true});
}
await vol.setViewportSize({width:390,height:844});
await vol.getByRole('button',{name:/没有会员码.*临时登记/}).click();
const tempForm=vol.getByRole('dialog');
await tempForm.getByRole('textbox',{name:'孩子称呼',exact:true}).fill('临时登记测试儿童');
await tempForm.getByRole('combobox',{name:'小组',exact:true}).selectOption('蓝组');
await tempForm.getByRole('button',{name:'生成临时编号',exact:true}).click();
const codeText=tempForm.getByText(/^T-[0-9A-F]{32}$/, {exact:true});
await codeText.waitFor();
const temp={code:(await codeText.innerText()).trim()};
assert.match(temp.code,/^T-[0-9A-F]{32}$/);
await family.getByRole('button',{name:'关联临时登记',exact:true}).click();
await family.getByRole('textbox',{name:'临时编号',exact:true}).fill(temp.code);
await family.getByRole('button',{name:'提交给工作人员',exact:true}).click();
await family.getByText('已提交，核对后会补上这场活动记录',{exact:true}).waitFor();
const inbox=await call('virtual-staff','member_work',{p_action:'dashboard'});
const claim=inbox.links.find(x=>x.temporaryName==='临时登记测试儿童');assert.equal(claim.status,'pending');
staff.on('dialog', d=>d.accept());
await staff.getByRole('button',{name:'申请审核',exact:true}).click();
await staff.getByRole('button',{name:'已核验，确认关联',exact:true}).click();
await staff.getByText('已通过',{exact:true}).waitFor();
const parentDash=await call('virtual-guardian','member_work',{p_action:'dashboard'});
assert(parentDash.children.some(c=>c.activities.some(a=>a.title==='同日另一场'&&a.venue==='测试会堂'&&a.startTime==='10:00')));
for(const [which,pg] of [['family',family],['staff',staff],['volunteer',vol]]) for(const width of [320,390,768,1280]){
  await pg.setViewportSize({width,height:844});
  assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),which+':'+width);
}
assert.deepEqual(harness,[]);
if(process.env.SHOTDIR){await family.setViewportSize({width:390,height:844});await family.screenshot({path:process.env.SHOTDIR+'/family.png'});await staff.screenshot({path:process.env.SHOTDIR+'/staff.png'});}
console.log('PASS browser → isolated PostgreSQL: parent enrollment, child switch, separate families, role isolation, temporary-code submission and admin approval, venue/time, all 3 portals at 4 widths');
} finally {await browser.close();server.close();await db.close();}
