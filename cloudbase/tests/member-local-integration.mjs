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
const unauth=await visit('/member-admin/','virtual-guardian');
await unauth.getByText('账号未开通此入口权限',{exact:false}).waitFor({timeout:15000});
const family=await visit('/member/','virtual-guardian');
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
await family.getByRole('button',{name:'切换孩子',exact:true}).click();
await family.getByRole('button',{name:/虚构联调孩子2/}).click({timeout:3000});
await family.getByRole('heading',{name:'虚构联调孩子2',exact:true}).waitFor();
const data=await call('virtual-guardian','member_get_own');
assert.equal(data.children.length,2);assert.equal((await db.query("select psychology_interest from public.md_families where owner_uid='virtual-guardian'")).rows[0].psychology_interest,null);
const other=await call('virtual-second','member_get_own');assert.equal(other.children.length,0);
const staff=await visit('/member-admin/','virtual-staff',1280,'reduce');await staff.getByText('会员管理',{exact:true}).first().waitFor();
for(const width of [320,390,768,1280]){await family.setViewportSize({width,height:844});assert(await family.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),String(width));}
assert.deepEqual(harness,[]);
if(process.env.SHOTDIR){await family.setViewportSize({width:390,height:844});await family.screenshot({path:process.env.SHOTDIR+'/family.png'});await staff.screenshot({path:process.env.SHOTDIR+'/staff.png'});}
console.log('PASS browser → actual isolated SQL: prereq auth adapter, 3-step create, optional skip, two children, same-family refresh, another family empty, admin admitted, parent admin denied, four viewport widths');
} finally {await browser.close();server.close();await db.close();}
