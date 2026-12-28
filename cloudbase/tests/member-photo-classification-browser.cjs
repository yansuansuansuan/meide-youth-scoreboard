const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
(async()=>{
 const root=path.resolve(process.argv[2]),server=http.createServer((req,res)=>{const file=path.join(root,new URL(req.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript; charset=utf-8':'application/octet-stream');fs.createReadStream(file).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,b=await chromium.launch({headless:true});
 try{
  const ctx=await b.newContext({viewport:{width:390,height:844}});await ctx.addInitScript(()=>{const r=location.pathname.includes('member-admin')?'staff':location.pathname.includes('volunteer')?'volunteer':'family';sessionStorage.setItem('md-demo-member:'+r,r==='staff'?'demo-admin':r==='volunteer'?'demo-volunteer':'demo-seed-parent')});
  const v=await ctx.newPage(),a=await ctx.newPage(),f=await ctx.newPage(),errs=[];for(const p of [v,a,f])p.on('pageerror',e=>errs.push(e.message));
  await v.goto(base+'/demo/volunteer/start.html');await v.getByRole('button',{name:'现场工作',exact:true}).click();
  await v.getByRole('button',{name:'分类批量上传照片',exact:true}).click();await v.getByLabel('照片类型',{exact:true}).selectOption('group');
  const checks=v.locator('#sheetContent input[type=checkbox]:visible');assert.ok(await checks.count()>=2);await checks.nth(0).check();await checks.nth(1).check();
  const data=await v.evaluate(()=>{const c=document.createElement('canvas');c.width=320;c.height=240;const x=c.getContext('2d');x.fillStyle='#f6dd55';x.fillRect(0,0,320,240);x.fillStyle='#24815e';x.fillRect(20,20,180,90);return c.toDataURL('image/png')});
  await v.getByLabel('相册批量选择').setInputFiles({name:'fictional-group.png',mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});
  await v.getByRole('button',{name:'上传审核',exact:true}).click();await v.waitForFunction(()=>!!document.querySelector('#message')?.textContent||!!document.querySelector('#warning')?.textContent,{}, {timeout:12000});assert.equal(await v.locator('#warning').textContent(),'');assert.match(await v.locator('#message').textContent(),/已提交 1 张照片/);
  await a.goto(base+'/demo/member-admin/start.html');await a.getByRole('button',{name:'活动管理',exact:true}).click();await a.getByRole('button',{name:'活动照片',exact:true}).click();
  await a.getByRole('button',{name:'上传 / 查看照片',exact:true}).first().click();await a.getByRole('button',{name:/待审核/}).first().click();a.once('dialog',d=>d.accept());await a.getByRole('button',{name:'精选',exact:true}).click();await a.getByText('已保存',{exact:true}).waitFor();
  await a.getByRole('button',{name:'达标进度',exact:true}).click();assert.ok(await a.getByText(/集体 1\/2/).count()>=2);await a.locator('#close').click();
  await a.getByRole('button',{name:'上传 / 查看照片',exact:true}).first().click();await a.getByRole('button',{name:/精选/}).first().click();a.once('dialog',d=>d.accept());await a.getByRole('button',{name:'移入照片回收站',exact:true}).click();await a.getByText('已保存',{exact:true}).waitFor();
  await a.getByRole('button',{name:'上传 / 查看照片',exact:true}).first().click();await a.getByText(/照片回收站（/).click();await a.getByRole('button',{name:'待复核照片 1',exact:true}).click();a.once('dialog',d=>d.accept());await a.getByRole('button',{name:'恢复至待审核',exact:true}).click();await a.getByText('已保存',{exact:true}).waitFor();
  await f.goto(base+'/demo/member/start.html');await f.locator('#app').getByText('演示小芽',{exact:false}).first().waitFor();
  // Mobile width checks on actual published layout plus the new upload dialog.
  await v.getByRole('button',{name:'分类批量上传照片',exact:true}).click();
  for(const width of [320,390,540,768,1116,1440])for(const p of [v,a,f]){await p.setViewportSize({width,height:844});await p.waitForTimeout(70);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width+' '+p.url())}
  assert.equal(errs.length,0,errs.join(';'));console.log('PASS photo category group upload, moderation and group counts, reversible recovery, family/admin/volunteer widths');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
