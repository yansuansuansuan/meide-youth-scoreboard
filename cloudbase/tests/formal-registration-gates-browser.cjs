const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=process.argv[2];const s=fs.readFileSync(path.join(root,'portal-parent-20261225.js'),'utf8');
const start=s.indexOf('  async function showParentActivation() {'),end=s.indexOf('  async function submitChildProfile()',start);
assert(start>0&&end>start);const pending=s.slice(start,end);
assert(s.includes('if(ctx.parent===true){onAuthed(regToken,ctx,number);return;}'));
assert(s.indexOf('const currentContext=await rpc("member_context"')<s.indexOf('p_revision: regRevision'));
assert(s.includes('send.disabled=!SMS_ON;')&&s.includes('next.disabled=!SMS_ON;'));
const html=fs.readFileSync(path.join(root,'volunteer/register.html'),'utf8');
(async()=>{let browser=await chromium.launch({headless:true});try{
 for(const width of [320,390,768,1440]){
  const p=await browser.newPage({viewport:{width,height:844}});let outgoing=0;await p.route('**/*',r=>{outgoing++;return r.abort()});await p.setContent(html);assert(await p.getByText('短信验证码暂未开放',{exact:true}).isVisible());assert(await p.locator('#phone').isDisabled());assert(await p.getByRole('button',{name:'暂不开放提交申请',exact:true}).isDisabled());assert(await p.getByRole('link',{name:'已有志愿者账号，去登录'}).isVisible());assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(outgoing,0);await p.close();
 }
 const page=await browser.newPage({viewport:{width:390,height:844}});
 await page.setContent('<div id="mRegBox"></div><div id="mRegMsg"></div>');
 await page.evaluate(pending=>{
  const $=id=>document.getElementById(id);const el=(tag,cl,...args)=>{const n=document.createElement(tag);n.className=cl;for(let x of args){if(x&&typeof x==='object'&&!x.nodeType)Object.assign(n,x);else if(x!=null)n.append(x)}return n};
  let regToken='synthetic-token',regFromLogin=false,busy=false,regRevision=0,regStep=0;const fields={phone:{input:{value:'19900000088'}}};window.testState={approved:false,calls:[],rendered:0,authed:false};
  async function rpc(n){window.testState.calls.push(n);if(n==='member_context')return {parent:window.testState.approved,staff:false,volunteer:false};if(n==='member_request_activation')return {code:'P-00000000000000000000000000000001'};if(n==='member_get_own')return {registrationComplete:false,children:[],revision:4};throw Error('unexpected');}
  const setRegMsg=t=>{$('mRegMsg').textContent=t};const resetAuthScroll=()=>{};const renderRegStage=()=>{window.testState.rendered=regStep;window.testState.revision=regRevision};const onAuthed=()=>{window.testState.authed=true};eval(pending+';window.startPending=showParentActivation;');
 },pending);
 await page.evaluate(()=>window.startPending());assert(await page.getByText('等待工作人员开通',{exact:true}).isVisible());assert(await page.getByText('P-00000000000000000000000000000001',{exact:true}).isVisible());
 await page.getByRole('button',{name:'我已开通，继续填写'}).click();await page.getByText('尚未开通，请先由工作人员核验。',{exact:true}).waitFor();let d=await page.evaluate(()=>window.testState);assert.equal(d.rendered,0);assert(!d.calls.includes('member_get_own'));
 await page.evaluate(()=>window.testState.approved=true);await page.getByRole('button',{name:'我已开通，继续填写'}).click();await page.waitForFunction(()=>window.testState.rendered===1);d=await page.evaluate(()=>window.testState);assert.equal(d.revision,4);
 console.log('PASS real Chromium disabled formal volunteer page (4 widths, no outgoing calls), synthetic real parent waiting UI -> actual context permission -> resume preserved revision');
 }finally{await browser.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
