const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
(async()=>{
 const root=path.resolve(process.argv[2]);
 const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=path.join(root,pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.js')?'text/javascript; charset=utf-8':'application/octet-stream');fs.createReadStream(file).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});
 try {
  const ctx=await browser.newContext({viewport:{width:390,height:844}});await ctx.addInitScript(()=>{const role=location.pathname.includes('member-admin')?'staff':location.pathname.includes('volunteer')?'volunteer':'family';sessionStorage.setItem('md-demo-member:'+role,role==='staff'?'demo-admin':role==='volunteer'?'demo-volunteer':'demo-seed-parent')});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(base+'/demo/member-admin/start.html');await p.getByRole('button',{name:'活动管理',exact:true}).click();await p.getByRole('button',{name:'人员分工',exact:true}).click();
  await p.getByRole('button',{name:'设置负责人及群码',exact:true}).click();await p.getByLabel('本场负责人',{exact:true}).fill('虚构回归测试负责人');
  const qr=await p.evaluate(()=>{const q=qrcode(0,'M');q.addData('MEIDE DEMO TEST ONLY');q.make();return q.createDataURL(14,30)});
  
  // qrcode-generator exports a GIF; provide browser-converted PNG to match supported image MIME.
  const pngData=await p.evaluate(async src=>{const im=new Image();im.src=src;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);return c.toDataURL('image/png')},qr);
  await p.getByLabel('群二维码（替换时上传）').setInputFiles({name:'fictional-test-group.png',mimeType:'image/png',buffer:Buffer.from(pngData.split(',')[1],'base64')});
  await p.getByRole('button',{name:'保存负责人及群码',exact:true}).click();await p.waitForFunction(()=>!!document.querySelector('#message')?.textContent||!!document.querySelector('#warning')?.textContent,{},{timeout:12000});assert.equal(await p.locator('#warning').textContent(),'');assert.match(await p.locator('#message').textContent(),/负责人及群码已保存/);
  const v=await ctx.newPage();v.on('pageerror',e=>errs.push(e.message));await v.goto(base+'/demo/volunteer/start.html');await v.getByRole('button',{name:'现场工作',exact:true}).click();
  await v.getByText('本场负责人：虚构回归测试负责人',{exact:true}).waitFor();assert.ok(await v.getByAltText('本场活动群二维码').isVisible());await v.locator('#close').click();
  await v.getByRole('button',{name:'查看负责人及活动群',exact:true}).click();await v.getByText('本场负责人：虚构回归测试负责人',{exact:true}).waitFor();await v.locator('#close').click();
  const result=await v.evaluate(async()=>{const rpc=(action,p)=>MeideDemo.request('/v1/rdb/rest/rpc/member_work',{p_action:action,p_data:p},false,'demo-volunteer');const d=await rpc('dashboard',{});const e=d.events.find(e=>!e.closed);let denySave=false,denyParent=false;try{await rpc('event_group_save',{eventId:e.id,leader:'非法'})}catch{denySave=true}try{await MeideDemo.request('/v1/rdb/rest/rpc/member_work',{p_action:'event_group_get',p_data:{eventId:e.id}},false,'demo-seed-parent')}catch{denyParent=true}return {denySave,denyParent}});
  assert.deepEqual(result,{denySave:true,denyParent:true}); 
  const f=await ctx.newPage();f.on('pageerror',e=>errs.push(e.message));await f.goto(base+'/demo/member/start.html');await f.locator('#app').getByText('演示小芽',{exact:false}).first().waitFor();
  assert.equal(await f.locator('.family-dimension').count(),6);await f.getByRole('button',{name:'查看六维详情'}).click();
  await f.getByText('历次成长观察',{exact:true}).waitFor();assert.ok(await f.locator('.growth-trend-row').count()>=2);await f.getByLabel('查看成长维度').selectOption('empathy');assert.ok(await f.locator('.growth-trend-row').count()>=2);await f.locator('#close').click();
  for(const width of [320,390,540,768,1116,1440])for(const page of [p,v,f]){
   await page.setViewportSize({width,height:844});await page.waitForTimeout(100);
   const geometry=await page.evaluate(()=>({vw:innerWidth,sw:document.documentElement.scrollWidth,app:document.querySelector('#app')?.getBoundingClientRect().width}));
   assert.ok(geometry.sw<=geometry.vw+1,'Horizontal overflow '+width+' '+page.url()+' '+JSON.stringify(geometry));
  }
  assert.equal(errs.length,0,errs.join(';'));
  console.log('PASS organizer and group QR admin upload -> volunteer first-entry and reopen; permissions; 18 viewport/portal combinations');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
