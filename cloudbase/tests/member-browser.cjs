const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
(async()=>{
 const root=path.resolve('.');const server=http.createServer((req,res)=>{const pathname=new URL(req.url,'http://localhost').pathname;const file=pathname==='/member-preview.html'?path.join(root,'cloudbase/member-preview-build/member-preview.html'):path.join(root,pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',file.endsWith('.html')?'text/html; charset=utf-8':file.endsWith('.jpg')?'image/jpeg':'image/png');fs.createReadStream(file).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/member-preview.html';
 const b=await chromium.launch({headless:true});
 try{
 const page=await b.newPage({viewport:{width:390,height:844}});
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto(url);
 await page.locator('#homeGreeting').waitFor({state:'visible'});assert.equal(await page.locator('.partner-card').count(),2);await page.locator('#demoReset').click();await page.waitForFunction(()=>document.querySelector('#homeCount').textContent==='0');await page.locator('#openEdit').click();
 await page.locator('#parentName').fill('虚构家庭甲');
 await page.locator('#addChild').click();await page.locator('#addChild').click();
 await page.locator('.childName').nth(0).fill('测试小禾');await page.locator('.childAge').nth(0).selectOption('4-6');
 await page.locator('.childName').nth(1).fill('测试小树');await page.locator('.childAge').nth(1).selectOption('10-12');
 await page.locator('#interests input[value=social]').check();await page.locator('#consent').check();await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存'));
 assert.equal(await page.locator('#homeCount').textContent(),'2');assert.equal(await page.locator('.partner-card').count(),2);await page.locator('#openEdit').click();
 await page.locator('#parentName').fill('虚构家庭甲（已修改）');await page.locator('.childAge').nth(0).selectOption('7-9');
 await page.locator('#interests input[value=family]').check();await page.locator('#psych').selectOption('true');await page.locator('#consent').check();await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存'));
 await page.locator('#demoRole').selectOption('parent-b');await page.waitForFunction(()=>document.querySelector('#homeCount').textContent==='0');
 assert.equal(await page.locator('.partner-card').count(),0);
 await page.locator('#demoRole').selectOption('admin');await page.locator('#ageFilter').selectOption('7-9');await page.locator('#interestFilter').selectOption('family');await page.locator('#psychFilter').selectOption('true');
 await page.locator('#filterForm button').first().click();
 await page.waitForFunction(()=>document.querySelector('#resultCount').textContent.includes('1 户'));
 assert.match(await page.locator('#results').textContent(),/虚构家庭甲（已修改）/);await page.locator('.detail-action').first().click();await page.locator('#familyDetail').waitFor({state:'visible'});assert.match(await page.locator('#detailContent').textContent(),/测试小禾/);await page.locator('#closeDetail').click();
 await page.locator('#demoRole').selectOption('volunteer');await page.locator('#denied').waitFor({state:'visible'});assert.equal(await page.locator('#staff').isVisible(),false);
 await page.locator('#demoRole').selectOption('admin');await page.locator('#demoSeed').click();await page.waitForFunction(()=>document.querySelector('#resultCount').textContent.includes('5 户'));assert.equal(await page.locator('#staffTotal').textContent(),'5');
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});for(const role of ['parent-a','admin']){await page.locator('#demoRole').selectOption(role);await page.locator(role==='admin'?'#staff':'#parent').waitFor({state:'visible'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow: '+width+' '+role);assert.ok(await page.locator('.brand img').evaluate(i=>i.complete&&i.naturalWidth>0),'Mascot failed to render');}}
 assert.equal(errs.length,0,errs.join(';'));
 console.log('PASS: real mobile browser demo, create/edit 2 children, switch owner, combined filters, volunteer denied');
 }finally{await b.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
