const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const code=fs.readFileSync(process.argv[2]||'checkin.js','utf8');
let jobs=new Map(),seq=0,events=[],status,modal='',vis={},listeners={},fresh={},reads=0;
const own=(activities)=>({children:[{memberId:'test-child',activities},{memberId:'other',activities:[{eventId:'unrelated',title:'Other child'}]}]});
const elem=(t)=>({textContent:t,isConnected:true,setAttribute(){}});
const ctx={data:own([{eventId:'already',title:'Earlier'}]),token:'family-session',dialog:{open:false},
 document:{hidden:false,addEventListener:(k,f)=>vis[k]=f,removeEventListener:k=>delete vis[k]},
 window:{addEventListener:(k,f)=>listeners[k]=f,removeEventListener:k=>delete listeners[k]},
 hint:t=>status=elem(t),sub:t=>elem(t),text:t=>elem(t),node:(tag,cl,...args)=>({...elem(tag),args}),
 button:(t,fn)=>({t,fn}),codeCard:c=>({c}),$:(k)=>({textContent:modal}),
 sheet:(name,...contents)=>{ctx.stopMedia();ctx.stopMedia=()=>{};modal=name;ctx.dialog.open=true;events.push({name,contents})},
 stopMedia:()=>{},dismiss:()=>{ctx.dialog.open=false;ctx.stopMedia()},home:()=>{},work:async(action)=>{assert.equal(action,'dashboard');reads++;return fresh},
 setTimeout:f=>{const id=++seq;jobs.set(id,f);return id},clearTimeout:id=>jobs.delete(id)};
vm.createContext(ctx);vm.runInContext(code,ctx);
const tick=async()=>{const [id,f]=jobs.entries().next().value;jobs.delete(id);await f()};
(async()=>{
 fresh=own([{eventId:'already',title:'Earlier'}]);ctx.openMemberCodeWithFeedback({memberId:'test-child',memberCode:'test-code'});await tick();
 assert.equal(modal,'会员码','existing or other-child attendance is not success');assert.equal(reads,1);
 fresh=own([{eventId:'new',title:'公益实践',group:'红组',date:'2026-12-28'},{eventId:'already'}]);await tick();
 assert.equal(modal,'签到成功');assert.equal(events.at(-1).contents[0].args[1].textContent,'公益实践');assert.equal(jobs.size,0,'no background polling after success');
 ctx.openMemberCodeWithFeedback({memberId:'test-child',memberCode:'test-code'});ctx.dismiss();assert.equal(jobs.size,0);
 console.log('PASS: existing attendance ignored, other child ignored, new acknowledged record displays event and closes poll, dismiss stops timers');
})().catch(e=>{console.error(e);process.exitCode=1});