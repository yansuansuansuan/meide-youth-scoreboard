(()=>{
'use strict';
// MEIDE_VOLUNTEER_MODAL_V2: share the existing family dialog; actual identity APIs unchanged.
// The formal entry deliberately never sends OTP or creates identity while the gate is closed.
const demo=document.currentScript?.dataset.meideVolunteer==='demo'&&location.pathname.startsWith('/demo/');
const $=id=>document.getElementById(id),dialog=$('authModal'),body=$('modalBody');
const link=document.querySelector('[data-volunteer-register]');
if(!dialog||!body||!link)return;
const login=demo?'/demo/volunteer/start.html':'/v2/volunteer/';
let active=false,busy=false,runId=0,step=0,challenge=null,proof=null,phoneVerified='',data={};
const api=(route,p)=>{if(!demo||!window.MeideDemo?.request)throw Error('注册服务暂未开放。');return window.MeideDemo.request('/demo-local/volunteer/'+route,p)};
const style=document.createElement('style');style.textContent='#authModal.volunteer-registration #vrStatus:empty{display:none}#authModal.volunteer-registration #vrStatus{margin:12px 0;line-height:1.5;font-size:13px}#authModal.volunteer-registration .vr-check{display:flex;gap:9px;align-items:flex-start;font-size:13px;color:#527260;line-height:1.6;margin:12px 0}#authModal.volunteer-registration .vr-check input{margin-top:4px;width:17px;height:17px;flex:none;accent-color:#276b48}#authModal.volunteer-registration .vr-title{font-size:25px;margin:0 0 15px}#authModal.volunteer-registration .vr-lead{font-size:13px;line-height:1.55;color:#64796a;margin:0 0 14px}#authModal.volunteer-registration .vr-nav-login{display:inline-block;color:#276b48}#authModal.volunteer-registration button:disabled{cursor:not-allowed;opacity:.55}#authModal.volunteer-registration .vr-success{line-height:1.7;color:#42634e}#authModal.volunteer-registration .vr-success .btn-primary{text-decoration:none;display:flex;align-items:center;justify-content:center;margin-top:16px}';
document.head.append(style);
function field(id,label,type='text',attrs=''){return '<div class="field"><label for="vr'+id+'">'+label+'</label><input id="vr'+id+'" type="'+type+'" '+attrs+'></div>'}
function setMsg(t){if($('vrStatus'))$('vrStatus').textContent=t||'';}
function setBusy(on){busy=on;for(const n of body.querySelectorAll('button')){if(n.dataset.control)n.disabled=on||n.dataset.disabled==='1';}}
function save(){for(const n of body.querySelectorAll('input[id^=vr]'))data[n.id.slice(2)]=n.type==='checkbox'?n.checked:n.value;}
function remember(){for(const n of body.querySelectorAll('input[id^=vr]'))if(Object.hasOwn(data,n.id.slice(2))){if(n.type==='checkbox')n.checked=!!data[n.id.slice(2)];else n.value=data[n.id.slice(2)];}}
function validate(...ids){for(const id of ids){const n=$('vr'+id);if(!n||!n.reportValidity())return false}return true}
function btn(id,label,cls='btn-primary',disabled=false){return '<button id="vr'+id+'" data-control="1" data-disabled="'+(disabled?'1':'0')+'" class="'+cls+'" type="button" '+(disabled?'disabled':'')+'>'+label+'</button>'}
function foot(){return '<div class="auth-foot"><span class="foot-note">已有账号？</span><a class="linkbtn under vr-nav-login" href="'+login+'">志愿者登录</a></div>'}
function render(){
 const title='<h2 class="vr-title">志愿者注册</h2>',progress='<div class="reg-steps" role="img" aria-label="第 '+(step+1)+' 步，共 3 步">'+[0,1,2].map(i=>'<span class="'+(i<=step?'on':'')+'"></span>').join('')+'</div>';
 let stage='',nav='';
 if(step===0){
  stage='<h3>手机号注册</h3><p class="hint">第 1 步 / 共 3 步</p>'+field('Phone',demo?'演示手机号':'手机号','tel','required maxlength="11" inputmode="numeric" autocomplete="off" pattern="'+(demo?'199000[0-9]{5}':'1[0-9]{10}')+'" placeholder="'+(demo?'例如 19900000088':'请输入手机号码')+'"')+
   '<div class="field"><label for="vrCode">短信验证码</label><div class="sms-line"><input id="vrCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required placeholder="请输入验证码" '+(!demo?'disabled':'')+'>'+btn('Send','获取验证码','sms-send',!demo)+'</div></div>'+
   '<p class="reg-note">'+(demo?'0012 为演示验证码。请使用虚构资料，不发送真实短信，不进入正式数据库。':'短信验证暂未开放。您可以使用已有志愿者账号登录，或联系工作人员开通。')+'</p>';
  nav=btn('Next','下一步 · 设置账号','btn-primary',!demo);
 }else if(step===1){
  stage='<h3>设置志愿者账号</h3><p class="hint">第 2 步 / 共 3 步</p>'+
   field('Username','用户名','text','required minlength="4" maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_\\-]{3,23}" autocomplete="off" placeholder="4–24 位英文、数字等"')+
   field('Pw',demo?'设置演示密码':'设置密码','password','required minlength="8" maxlength="32" autocomplete="new-password" placeholder="8–32 位密码"')+field('Pw2','确认密码','password','required minlength="8" maxlength="32" autocomplete="new-password" placeholder="再次输入密码"');
  nav=btn('Prev','上一步','btn-outline')+btn('Next','下一步 · 完善资料');
 }else if(step===2){
  stage='<h3>完善志愿者资料</h3><p class="hint">第 3 步 / 共 3 步</p>'+field('Name','志愿者姓名','text','required maxlength="40" placeholder="'+(demo?'请输入虚构姓名':'请输入姓名')+'"')+
   '<div class="two">'+field('QQ','QQ号（选填）','text','maxlength="30" autocomplete="off" placeholder="'+(demo?'虚构号码':'QQ号码')+'"')+field('Wechat','微信号（选填）','text','maxlength="40" autocomplete="off" placeholder="'+(demo?'虚构账号':'微信号')+'"')+'</div><label class="vr-check"><input id="vrAgreed" type="checkbox" required>同意所填联系方式用于志愿活动联络。</label><p class="hint">提交后，工作人员会审核资料，审核通过即可登录工作台。</p>';
  nav=btn('Prev','上一步','btn-outline')+btn('Next','提交注册申请');
 }
 body.innerHTML=title+'<div id="vrBox">'+progress+'<form id="vrForm" class="reg-stage" novalidate>'+stage+'<div class="msg" id="vrStatus" role="status" aria-live="polite"></div><div class="reg-nav">'+nav+'</div></form>'+foot()+'</div>';
 remember();
 $('vrForm').onsubmit=e=>{e.preventDefault();$('vrNext')?.click()};
 $('vrPrev')?.addEventListener('click',()=>{if(busy)return;save();step--;render()});
 $('vrPhone')?.addEventListener('input',()=>{if($('vrPhone').value.trim()!==phoneVerified){challenge=null;proof=null;phoneVerified='';data.Code='';$('vrCode').value='';setMsg('')}});
 $('vrSend')?.addEventListener('click',async()=>{if(!demo||busy||!validate('Phone'))return;save();const id=runId;try{setBusy(true);const r=await api('verification',{phone:data.Phone.trim()});if(!active||id!==runId)return;challenge=r.id;proof=null;phoneVerified='';data.Code='';$('vrCode').value='';setMsg('验证码已生成，请输入 0012。');$('vrCode').focus()}catch(e){if(active&&id===runId)setMsg(e.message)}finally{if(active&&id===runId)setBusy(false)}});
 $('vrNext')?.addEventListener('click',async()=>{if(!demo||busy)return;save();const id=runId;try{
  if(step===0){if(!validate('Phone','Code'))return;if(!challenge)throw Error('请先获取验证码。');setBusy(true);const r=await api('verify',{id:challenge,phone:data.Phone.trim(),code:data.Code.trim()});if(!active||id!==runId)return;proof=r.proof;phoneVerified=data.Phone.trim();step=1;render();}
  else if(step===1){if(!validate('Username','Pw','Pw2'))return;if(data.Pw!==data.Pw2)throw Error('两次密码输入不一致。');step=2;render()}
  else {if(!validate('Name','Agreed'))return;if(!proof||phoneVerified!==data.Phone.trim())throw Error('请返回第一步验证手机号。');setBusy(true);await api('signup',{id:challenge,proof,phone:phoneVerified,username:data.Username,password:data.Pw,name:data.Name,qq:data.QQ||'',wechat:data.Wechat||'',agreed:data.Agreed===true});if(!active||id!==runId)return;data={};challenge=proof=null;phoneVerified='';body.innerHTML='<h2>申请已提交</h2><div class="vr-success"><p>感谢你的加入！资料已进入工作人员审核，审核通过后即可登录志愿者工作台。</p><p class="hint">演示审核和登录仅在当前浏览器内共享。</p><a class="btn-primary" href="'+login+'">前往志愿者登录</a></div>';}
 }catch(e){if(active&&id===runId)setMsg(e.message||'未完成，请重试。')}finally{if(active&&id===runId)setBusy(false)}});
}
function open(e){e?.preventDefault();runId++;active=true;busy=false;step=0;data={};challenge=proof=null;phoneVerified='';dialog.classList.add('volunteer-registration');dialog.setAttribute('aria-label','志愿者注册');render();if(!dialog.open)dialog.showModal();dialog.scrollTop=0;}
link.addEventListener('click',open);
dialog.addEventListener('close',()=>{if(!active)return;active=false;runId++;busy=false;data={};challenge=proof=null;phoneVerified='';dialog.classList.remove('volunteer-registration');dialog.setAttribute('aria-label','家长登录或注册');body.replaceChildren();});
function ready(){const v=[...document.querySelectorAll('footer a')].find(a=>a!==link&&a.textContent.trim()==='志愿者登录');if(v){const sep=link.previousElementSibling;if(sep?.classList.contains('sep'))v.after(sep,link);else v.after(link)}
 const url=new URL(location.href);if(url.searchParams.has('volunteerRegister')){url.searchParams.delete('volunteerRegister');history.replaceState(null,'',url);open()}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();