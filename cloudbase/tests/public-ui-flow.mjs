import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const assets=new Set(['home_head.jpg','mascot.png','card_total.jpg','card_activity.jpg','card_signup.jpg','card_intro.jpg','card_gallery.jpg','card_profile.jpg','signup_head.jpg']);
const styles=new Set(['styles.css','home-card-fix.css','responsive-media.css','public-ui.css']);
const fixture={announcement:'合成公告：报名入口独立于积分服务。',registrationUrl:'https://example.com/registration',photoLiveUrl:'https://example.com/unused-live'};
const server=http.createServer(async(req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname.slice(1);
  try{
    const reply=(type,body)=>{res.writeHead(200,{'Content-Type':type});res.end(body)};
    if(route==='cloud-data.js')return reply('application/javascript','window.MeideCloud={configured:()=>true,liveUpdatesEnabled:false,loadPublic:async()=>{throw Error("synthetic outage")}};');
    if(route==='data/settings.json')return reply('application/json',JSON.stringify(fixture));
    if(route==='data/gallery.json')return reply('application/json','[]');
    if(!route||route==='index.html')return reply('text/html; charset=utf-8',await readFile('index.html'));
    if(route==='app.js')return reply('application/javascript; charset=utf-8',await readFile(route));
    if(styles.has(route))return reply('text/css; charset=utf-8',await readFile(route));
    if(route.startsWith('assets/')&&assets.has(path.basename(route)))return reply(route.endsWith('.png')?'image/png':'image/jpeg',await readFile(route));
  }catch{}
  res.writeHead(404);res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})});
try{
 const page=await browser.newPage({reducedMotion:'reduce',viewport:{width:390,height:844}});
 const failures=[];page.on('pageerror',e=>failures.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.getByRole('heading',{name:'让每一次参与，都有迹可循。'}).waitFor();
 assert.equal(await page.locator('a[href="#/profile"]').count(),0);
 assert.match(await page.getByRole('link',{name:'开通指南',exact:true}).getAttribute('href'),/\/member\/\?join=1$/);

 assert.equal(await page.getByText('注册家庭',{exact:true}).count(),0);
 for(const width of [320,390,844,1280]){
   await page.setViewportSize({width,height:844});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'public width '+width);
 }
 await page.getByRole('link',{name:'查看成长积分',exact:true}).click();
 await page.getByRole('heading',{name:'暂时无法加载此页',exact:true}).waitFor();
 await page.getByRole('link',{name:'返回首页',exact:true}).click();
 await page.getByRole('link',{name:'查看活动与报名',exact:true}).click();
 await page.getByText(fixture.announcement,{exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:'打开报名推文'}).getAttribute('href'),fixture.registrationUrl);
 assert.equal(await page.getByRole('heading',{name:'喔图直播',exact:true}).count(),0);
 assert.equal(await page.locator('a[href="https://example.com/unused-live"]').count(),0);
 await page.goto('http://127.0.0.1:'+server.address().port+'/#/profile');
 await page.getByRole('heading',{name:'到家庭会员查看成长记录',exact:true}).waitFor();
 assert.equal(await page.locator('#profileSearchForm').count(),0);
 assert.match(await page.getByRole('link',{name:'进入家庭会员',exact:true}).getAttribute('href'),/\/member\/$/);
 assert.deepEqual(failures,[]);
 console.log('PASS public navigation, four viewport widths, scoring outage isolated from homepage and registration');
}finally{await browser.close();server.close();}
