const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({headless:true});
 try{
 const page=await b.newPage({viewport:{width:390,height:844}});
 const errs=[];page.on('pageerror',e=>errs.push(e.message));
 await page.goto('file://'+path.resolve('cloudbase/member-preview-build/member-preview.html'));
 await page.locator('#parentName').fill('虚构家庭甲');
 await page.locator('#addChild').click();await page.locator('#addChild').click();
 await page.locator('.childName').nth(0).fill('测试小禾');await page.locator('.childAge').nth(0).selectOption('4-6');
 await page.locator('.childName').nth(1).fill('测试小树');await page.locator('.childAge').nth(1).selectOption('10-12');
 await page.locator('#interests input[value=social]').check();await page.locator('#consent').check();await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存'));
 assert.equal(await page.locator('#childCount').textContent(),'2 位');
 await page.locator('#parentName').fill('虚构家庭甲（已修改）');await page.locator('.childAge').nth(0).selectOption('7-9');
 await page.locator('#interests input[value=family]').check();await page.locator('#psych').selectOption('true');await page.locator('#consent').check();await page.locator('#save').click();
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('已保存'));
 await page.locator('#demoRole').selectOption('parent-b');await page.waitForFunction(()=>document.querySelector('#parentName').value==='');
 assert.equal(await page.locator('.child').count(),0);
 await page.locator('#demoRole').selectOption('admin');await page.locator('#ageFilter').selectOption('7-9');await page.locator('#interestFilter').selectOption('family');await page.locator('#psychFilter').selectOption('true');
 await page.locator('#filterForm button[type=submit]').click().catch(async()=>page.locator('#filterForm button').first().click());
 await page.waitForFunction(()=>document.querySelector('#resultCount').textContent.includes('1 户'));
 assert.match(await page.locator('#results').textContent(),/虚构家庭甲（已修改）/);
 await page.locator('#demoRole').selectOption('volunteer');await page.locator('#denied').waitFor({state:'visible'});assert.equal(await page.locator('#staff').isVisible(),false);
 assert.equal(errs.length,0,errs.join(';'));
 console.log('PASS: real mobile browser demo, create/edit 2 children, switch owner, combined filters, volunteer denied');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
