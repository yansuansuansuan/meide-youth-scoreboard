// Isolated, synthetic CloudBase Auth v3 contract + real Postgres functions in PGlite.
// No external network: browser intercepts the entire gateway and blocks all other sites.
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
const api={
  member_request_activation:['select public.member_request_activation() as v',[]],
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

await db.exec(`
 ALTER TABLE auth.users ADD COLUMN phone_number varchar, ADD COLUMN user_metadata jsonb;
 ALTER TABLE auth.users ALTER COLUMN username DROP NOT NULL;
 INSERT INTO auth.users(sub,username,phone_number,user_metadata)
   VALUES('metadata-only','metadata-only',null,'{"phone_number":"19900000001","phone_verified":true,"role":"admin"}'),
   ('no-phone','no-phone','',null),('preapproved','old-user',null,null),
   ('staff','staff','+86 19900000003',null),('vol','vol','+86 19900000004',null),('assigned','assigned','+86 19900000005',null),
   ('revoked','revoked','+86 19900000006',null);
 INSERT INTO public.md_profiles(uid,name,role) VALUES('staff','甲','admin'),('vol','乙','volunteer'),('revoked','丙','pending');
 INSERT INTO public.md_children(id,name) VALUES('legacy-same-name','虚构联调孩子1');
 INSERT INTO public.md_activities(id,name,date) VALUES('legacy-event','历史活动','2026-12-01');
 INSERT INTO public.md_records(id,child_id,activity_id,delta) VALUES('legacy-record','legacy-same-name','legacy-event',65);
`);
const event=(await call('staff','member_work',{p_action:'create_event',p_data:{title:'测试活动',date:'2027-01-02'}})).id;
await call('staff','member_work',{p_action:'assign',p_data:{username:'assigned',eventId:event,role:'sign'}});
await call('staff','member_enable_parent',{p_username:'old-user'});
const deny=e=>e.code==='42501';
for(const uid of ['','absent','metadata-only','no-phone','virtual-guardian','staff','vol','assigned','revoked']){
 await assert.rejects(call(uid,'member_request_activation'),deny);
}
await call('staff','member_work',{p_action:'assign',p_data:{username:'assigned',eventId:event,role:'remove'}});
await assert.rejects(call('assigned','member_request_activation'),deny);
await db.exec('SET ROLE anon');await assert.rejects(db.query('select public.member_request_activation()'),deny);await db.exec('RESET ROLE');
assert.equal((await db.query('select count(*)::int n from public.md_member_access')).rows[0].n,1);
console.log('PASS anonymous, missing, metadata-only, existing roles, former staff and revoked accounts cannot even request activation');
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

let created=false,challenge=0,authEvents=[];
async function open(route,width){
 const c=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
 const page=await c.newPage();
 page.setDefaultTimeout(6500);
 page.on('pageerror',e=>harness.push(e.message));
 await c.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===base)return route.continue();
  if(!u.host.endsWith('.api.tcloudbasegateway.com'))return route.abort();
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'POST','access-control-allow-headers':'content-type,authorization'};
  const reply=(json,status=200)=>route.fulfill({status,headers,json});
  if(req.method()==='OPTIONS')return reply({});
  try {
   const data=req.postDataJSON(),path=u.pathname;
   const username='+86 19900000002';
   if(path.startsWith('/auth/')){
    authEvents.push(path);
    if(path==='/auth/v2/signin/username'){assert.equal(data.username,'old-user');return reply({access_token:'preapproved'})}
    if(path==='/auth/v1/verification'){
      assert.deepEqual(data,{phone_number:username});
      return reply({verification_id:'test-'+(++challenge),is_user:created});
    }
    if(path==='/auth/v1/verification/verify'){
      assert.equal(data.verification_id,'test-'+challenge);
      return data.verification_code==='001122'?reply({verification_token:'proof-token'}):reply({error_code:'INVALID_CODE'},400);
    }
    if(created){
      assert.equal(path,'/auth/v1/signin');assert.deepEqual(data,{username,verification_token:'proof-token'});
    }else{
      assert.equal(path,'/auth/v1/signup');assert.deepEqual(data,{phone_number:username,verification_token:'proof-token',verification_code:'001122'});
      await db.query("insert into auth.users(sub,username,phone_number,user_metadata) values ('virtual-guardian',null,$1,$2::jsonb)",[username,JSON.stringify({role:"admin"})]);
      created=true;
    }
    return reply({access_token:'virtual-guardian'});
   }
   const uid=req.headers()['authorization'].slice(7),name=path.split('/').at(-1);
   assert(['virtual-guardian','preapproved'].includes(uid));
   assert(api[name]);
   if(name==='member_request_activation')assert.deepEqual(data,{});
   return reply(await call(uid,name,data));
  }catch(e){harness.push(e.message);return reply({message:'操作未完成'},400)}
 });
 await page.goto(base+route);
 return page;
}
async function verify(p,wrong=false){
 await p.getByLabel('手机号').fill('19900000002');
 await p.getByRole('button',{name:'获取验证码'}).click();
 const code=p.getByLabel('短信验证码');
 await code.waitFor();
 assert(await p.getByRole('button',{name:'重新发送'}).isDisabled());
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 if(wrong){
  await code.fill('999999');await p.getByRole('button',{name:'验证并继续'}).click();
  await p.getByText('验证码有误或已过期',{exact:false}).waitFor();
  assert.equal(created,false);
 }
 await code.fill('001122');await p.getByRole('button',{name:'验证并继续'}).click();
}
try{
 const family=await open('/member/?join=1',320);
 await verify(family,true);
 await family.getByRole('heading',{name:'等待开通家庭',exact:true}).waitFor();
 assert.deepEqual(await call('virtual-guardian','member_context'),{staff:false,parent:false,volunteer:false});
 const pending=await call('virtual-guardian','member_request_activation');
 assert.match(pending.code,/^P-[0-9A-F]{32}$/);
 assert.equal(await family.getByText(pending.code,{exact:true}).isVisible(),true);
 assert.equal((await call('virtual-guardian','member_request_activation')).code,pending.code);
 await assert.rejects(call('virtual-guardian','member_get_own'),deny);
 await assert.rejects(call('virtual-guardian','member_enable_parent',{p_username:pending.code}),deny);
 await family.getByRole('button',{name:'核对开通状态'}).click();
 await family.getByText('家庭暂未开通，请联系活动工作人员。',{exact:true}).waitFor();
 await db.query("UPDATE auth.users SET phone_number=null WHERE sub='virtual-guardian'");
 await assert.rejects(call('staff','member_enable_parent',{p_username:pending.code}),/无效/);
 await db.query("UPDATE auth.users SET phone_number='+86 19900000002' WHERE sub='virtual-guardian'");
 await call('staff','member_enable_parent',{p_username:pending.code});
 await assert.rejects(call('staff','member_enable_parent',{p_username:pending.code}),/无效/);
 await family.getByRole('button',{name:'核对开通状态'}).click();

await family.getByRole('heading',{name:'家长信息',exact:true}).waitFor();
await family.getByLabel('家长真实姓名').fill('虚构联调监护人');
const contact=family.getByLabel('联系电话');
assert.equal(await contact.inputValue(),'19900000002');
assert.equal(await contact.isEditable(),false);
assert.equal((await call('virtual-guardian','member_get_own')).contactLocked,true);
assert.equal((await call('preapproved','member_get_own')).contactLocked,false);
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
assert.equal(data.parentContact,'19900000002');
await assert.rejects(db.query("UPDATE public.md_families SET parent_contact='19900000005' WHERE owner_uid='virtual-guardian'"),/联系电话须与开通手机号一致/);
assert.equal((await call('virtual-guardian','member_get_own')).parentContact,'19900000002');
assert.equal(data.children.length,2);assert.equal((await db.query("select psychology_interest from public.md_families where owner_uid='virtual-guardian'")).rows[0].psychology_interest,null);

 assert.deepEqual(await call('virtual-guardian','member_context'),{staff:false,parent:true,volunteer:false});
 await assert.rejects(call('virtual-guardian','member_work',{p_action:'directory'}),deny);
 await assert.rejects(call('virtual-guardian','member_enable_parent',{p_username:'preapproved'}),deny);
 await assert.rejects(call('staff','member_work',{p_action:'assign',p_data:{username:'old-user',eventId:event,role:'sign'}}),/独立/);
 assert.deepEqual((await call('preapproved','member_get_own')).children,[]);
 const card=await call('virtual-guardian','member_work',{p_action:'dashboard'});
 assert.equal(card.children.length,2);
 assert.equal(card.children[0].balance,10);
 assert.equal((await db.query("select delta::int n from public.md_records where id='legacy-record'")).rows[0].n,65);
 assert.equal(await family.evaluate(()=>Object.values(sessionStorage).join('').includes('proof-token')),false);
 await family.getByRole('button',{name:'退出'}).click();
 assert.equal(await family.evaluate(()=>sessionStorage.length),0);
 await family.context().close();
 console.log('PASS 320px wrong-then-right verification, new sign-up, required staff activation, two children, no automatic legacy claim, family-only access and logout');
 const returning=await open('/member/?join=1',1366);
 await verify(returning);
 await returning.getByRole('heading',{name:'虚构联调孩子1',exact:true}).waitFor();
 assert.equal((await db.query("select count(*)::int n from public.md_member_access where uid='virtual-guardian' and granted_by='staff'")).rows[0].n,1);
 assert.equal((await db.query("select count(*)::int n from public.md_parent_activation")).rows[0].n,0);
 assert.equal(authEvents.filter(p=>p.endsWith('/signup')).length,1);
 assert.equal(authEvents.filter(p=>p.endsWith('/signin')).length,1);
 const old=await open('/member/?join=1',390);
 await old.getByRole('link',{name:/使用密码登录/}).click();
 await old.locator('#username').fill('old-user');await old.locator('#password').fill('synthetic-only');
 await old.getByRole('button',{name:'登录',exact:true}).click();
 await old.getByRole('heading',{name:'家长信息',exact:true}).waitFor();
 assert.deepEqual(harness,[]);
 console.log('PASS 1366px returning phone signs in without duplicate registration; 390px manually activated username still works');
} finally {
 if(harness.length)console.error(harness);
 await browser.close();server.close();await db.close();
}
