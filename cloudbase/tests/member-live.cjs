// Synthetic browser regressions. All requests are intercepted before any data can leave this process.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require('playwright');
const out=process.env.MEMBER_BUILD || '/tmp/member-real';
const paths={family:'member',staff:'member-admin',volunteer:'volunteer'};
const sampleId='cccccccc-cccc-4ccc-8ccc-cccccccccccc', code='MD-'+'D'.repeat(32);
const reports=[{title:'合成活动',date:'2026-12-10',scores:{participation:4,cooperation:3},comment:'主动帮助伙伴。',published:true}];
const event={title:'合成活动',date:'2026-12-10',id:'dddddddd-dddd-4ddd-8ddd-000000000000',role:'lead',group:'红组',points:0,
  assignments:[],roster:[{id:sampleId,name:'合成儿童',group:'红组',consent:false,photos:[]}],sales:[],entries:[]};
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}: {})});
  const errors=[];const saved=[],actions=[];
  try{
    for(const portal of ['family','staff','volunteer','denied']){
      const role=portal==='denied'?'family':portal;
      const html=fs.readFileSync(path.join(out,paths[role],'index.html'),'utf8');
      assert(!html.includes('demoRole'));assert(html.includes('const DEMO = false;'));
      const p=await browser.newPage({viewport:{width:390,height:844}});
      p.setDefaultTimeout(3500);p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')console.log('Browser:',m.text())});
      let family={children:[],revision:0,registrationComplete:false};
      const b=t=>p.getByRole('button',{name:t,exact:true}),field=t=>p.getByLabel(t,{exact:true});
      const tap=t=>b(t).click();
      const check=async stage=>{
        for(const width of [320,390,768,1440]){
          await p.setViewportSize({width,height:880});assert(!/null|undefined/.test(await p.locator('body').innerText()));
          const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
          assert(overflow<=1,portal+' '+stage+' width '+width+' overflow '+overflow);
          if(process.env.SNAP_DIR&&(width===390||width===1440)){
            await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
            await p.screenshot({path:path.join(process.env.SNAP_DIR,portal+'-'+stage+'-'+width+'.png'),fullPage:true});
          }
        }
        await p.setViewportSize({width:390,height:844});
      };
      await p.route('**/*',async r=>{
        const req=r.request(),url=new URL(req.url());
        if(url.origin!=='https://fixture.invalid')return r.abort();
        if(url.pathname==='/' )return r.fulfill({contentType:'text/html',body:html});
        if(url.pathname==='/admin/config.js')return r.fulfill({contentType:'application/javascript',body:'const GW=location.origin,PUBLISHABLE_KEY="synthetic-test-only";'});
        const method=url.pathname.split('/').pop(),body=req.postDataJSON()||{};
        let result;
        if(method==='username')result={access_token:'synthetic-test-only'};
        else if(method==='member_context')result={[portal==='family'?'parent':portal]:true};
        else if(method==='member_get_own')result=family;
        else if(method==='member_save_own'){
          saved.push(body);family={registrationComplete:true,revision:1,parentName:body.p_parent_name,parentContact:body.p_parent_contact,children:body.p_children.map((c,i)=>({...c,memberCode:code,memberId:i?'second':sampleId}))};result=family;
        }else if(method==='member_search')result={total:1,families:[{parentName:'合成家长',parentContact:'00000000000',children:[{memberId:sampleId,name:'合成儿童',grade:'小学3年级'}]}]};
        else if(method==='member_work'){
          actions.push(body);
          result=body.p_action==='dashboard'?{children:[{memberId:sampleId,name:"合成儿童",balance:20,lifetime:20,tags:[],ledger:[],reports,requests:[],activities:[]}],events:[{...event,role:portal==='staff'?'admin':'lead'}],links:[],requests:[],volunteerRequests:[],volunteerPoints:0}:
            body.p_action==='lookup'?{name:'合成儿童',memberId:sampleId,attended:true,group:'红组'}:{ok:true};
        }else return r.abort();
        return r.fulfill({json:result});
      });
      try {
        await p.goto('https://fixture.invalid/');
        await b('登录').waitFor();if(portal==='family')await check('login');
        await p.locator('#username').fill('synthetic');await p.locator('#password').fill('synthetic-test-only');await tap('登录');
        if(portal==='family'){
          await b('下一步').waitFor();await check('first');await tap('下一步');assert(await p.locator('#parentName').isVisible());
          await p.locator('#parentName').fill('合成家长');await p.locator('#parentContact').fill('00000000000');
          await p.locator('select:visible').first().selectOption('skip');await tap('下一步');
          await tap('＋ 添加孩子');await check('second');
          for(const [i,name] of ['合成儿童','合成儿童二'].entries()){
            await p.locator('.childName').nth(i).fill(name);await p.locator('.childAge').nth(i).fill('2017-06-22');
            await p.locator('.childSchool').nth(i).fill('合成学校');await p.locator('.childGrade').nth(i).selectOption('小学3年级')
          }
          await tap('上一步');assert.equal(await p.locator('#parentName').inputValue(),'合成家长');await tap('下一步');
          assert.equal(await p.locator('.childName').nth(1).inputValue(),'合成儿童二');
          await tap('下一步');await check('third');await p.getByLabel('亲子志愿服务').check();await tap('跳过选填');
          await p.getByRole('checkbox',{name:/我是孩子/}).check();await tap('完成注册');await b('会员码').waitFor();await check('home');
          assert.equal(saved.length,1);assert.equal(saved[0].p_children.length,2);assert.deepEqual(saved[0].p_interests,[]);assert.equal(saved[0].p_psychology_interest,null);
          await p.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
          const codeRect=await b('会员码').boundingBox(),linkRect=await b('关联活动记录').boundingBox(),childRect=await p.getByRole('heading',{name:'合成儿童',exact:true}).boundingBox();
          assert(codeRect.y<linkRect.y&&codeRect.x>childRect.x);
          assert((await b('切换孩子').boundingBox()).y>(await p.getByRole('button',{name:/历次报告/}).boundingBox()).y);
          await tap('会员码');await p.locator('dialog img').waitFor();await p.keyboard.press('Escape');await p.emulateMedia({reducedMotion:'reduce'});
          await tap('切换孩子');await p.getByRole('button',{name:/合成儿童二/}).click();await p.waitForFunction(()=>window.scrollY===0);
          assert.equal(await p.evaluate(()=>document.getAnimations().length),0);
          await tap('家庭档案');await tap('保存修改');await b('会员码').waitFor();assert.equal(saved[1].p_children[0].memberId,sampleId);
        }else if(portal==='staff'){
          await p.getByText('合成家长').waitFor();await check('directory');
          await p.getByText('合成家长').click();await tap('管理标签');await p.getByRole('checkbox',{name:'新会员'}).check();await tap('保存标签');
          await tap('活动管理');await b('新建活动').waitFor();await check('events');
          await tap('新建活动');await field('活动名称').fill('合成活动二');await tap('创建活动');
          await tap('人员分工');await field('志愿者用户名').fill('synthetic-lead');
          await field('岗位').selectOption('lead');await field('带队组别').selectOption('红组');await tap('保存安排');
          await tap('账号权限');await b('开通权限').waitFor();
        }else if(portal==='volunteer'){
          await b('扫码或输入编号').waitFor();await check('lead');await tap('扫码或输入编号');await field('会员编号').fill(code);await tap('查询会员');
          await p.getByText('已在红组签到。').waitFor();await p.keyboard.press('Escape');
          await tap('成长报告');await field('具体表现').fill('合成测试记录');await tap('提交审核');await tap('我的积分');await b('申请兑换').waitFor();
        }else{
          await p.getByText(/账号未开通/).waitFor();assert.equal(await b('会员码').count(),0);
        }
      }catch(e){console.error('Failed',portal,errors,await p.locator('body').innerText());throw e}
      finally{await p.close()}
    }
    assert.deepEqual(errors,[]);for(const action of ['tags','create_event','assign','lookup','report'])assert(actions.some(a=>a.p_action===action),action);
    console.log('PASS: production portal synthetic browser flow; 320,390,768,1440; login and denied role; multi-child enrollment, skip and retained identity; admin and volunteer actions.');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
