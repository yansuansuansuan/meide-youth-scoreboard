// Private portals. Nothing besides the expiring session bearer is persisted client-side.
const $ = id => document.getElementById(id);
const app=$('app'), dialog=$('sheet'), sessionKey='md-member:'+PORTAL;
const portals={family:['家庭会员','/member/'],volunteer:['志愿者','/volunteer/'],staff:['管理后台','/member-admin/']};
document.title='美德少年 · '+portals[PORTAL][0];
$('portalName').textContent=portals[PORTAL][0];
app.className=PORTAL;
let family=null, data={}, token='', selected=0, working=false, timer, stopMedia=()=>{};
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
function node(tag,cls,...children){
  const n=document.createElement(tag); if(cls)n.className=cls;
  n.append(...children.flat().filter(c=>c!=null&&c!==false)); return n;
}
const box=(cls,...c)=>node('div',cls,...c), stack=(...c)=>box('stack',...c), compact=(...c)=>box('stack compact',...c);
const panel=(...c)=>node('section','panel stack',...c), line=(...c)=>box('line',...c), actions=(...c)=>box('actions',...c);
const title=t=>node('h1','',t), h=t=>node('h2','',t), sub=t=>node('h3','',t), text=t=>node('p','',t), hint=t=>node('p','muted',t), eyebrow=t=>node('p','eyebrow',t);
function button(t,run,cls='sub'){
  const b=node('button',cls,t); b.type='button';if(typeof t==='string')b.setAttribute('aria-label',t);b.onclick=()=>act(b,run);return b;
}
function submit(t){const b=node('button','',t);b.type='submit';return b}
function form(run,...nodes){
  const f=node('form','',...nodes);
  f.onsubmit=e=>{e.preventDefault();act(e.submitter||f,()=>run(f))};return f;
}
function field(label,el){el.setAttribute('aria-label',label);return node('label','field',label,el)}
function input(type='text',value='',opts={}){
  const n=node(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;
  if(type==='checkbox')n.checked=!!value;else if(type!=='file')n.value=value??'';
  Object.assign(n,opts);return n;
}
function select(opts,current='',placeholder='请选择'){
  const n=node('select'); if(placeholder!==null)n.add(new Option(placeholder,''));
  for(const item of Array.isArray(opts)?opts:Object.entries(opts)){
    const [key,label]=Array.isArray(item)?item:[item,item];n.add(new Option(label,key));
  }
  if(current!==''&&current!=null)n.value=String(current);return n;
}
function check(label,el){return node('label','check',el,label)}
function list(items,empty='暂无记录'){return items?.length?box('',items):hint(empty)}
function row(name,desc,right){return box('row',compact(node('strong','',name),desc?hint(desc):null),right)}
function localTime(t){if(!t)return '';const d=new Date(t);return isNaN(d)?String(t):d.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false,month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})}
function topPage(){window.scrollTo({top:0,behavior:reduced()?'instant':'smooth'});app.focus({preventScroll:true})}
function sheet(t,...nodes){
  stopMedia();stopMedia=()=>{};$('warning').textContent='';$('sheetTitle').textContent=t;
  $('sheetContent').replaceChildren(stack(...nodes));if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;$('close').focus({preventScroll:true});
}
function dismiss(){stopMedia();stopMedia=()=>{};dialog.close();$('sheetContent').replaceChildren();$('warning').textContent=''}
$('close').onclick=()=>{if(!working)dismiss()};
dialog.oncancel=e=>{e.preventDefault();if(!working)dismiss()};
dialog.onclick=e=>{if(e.target!==dialog||working)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()};
function notice(msg,ok=false){
  clearTimeout(timer);const n=dialog.open&&!ok?$('warning'):$('message');n.textContent=msg;n.className=ok?'ok':'';
  if(n===$('message'))timer=setTimeout(()=>n.textContent='',ok?2700:6500);
}
async function act(b,task){
  if(working)return;working=true;$('warning').textContent='';$('message').textContent='';
  b.setAttribute('aria-busy','true');b.disabled=true;document.body.setAttribute('aria-busy','true');
  try{await task()}catch(e){notice(e instanceof UserError?e.message:'暂时无法完成，请检查网络后刷新核对。')}
  finally{working=false;document.body.removeAttribute('aria-busy');b.removeAttribute('aria-busy');b.disabled=false}
}
class UserError extends Error {}
async function request(path,params,signin=false){
  if(typeof GW!=='string'||typeof PUBLISHABLE_KEY!=='string'||PUBLISHABLE_KEY.startsWith('__'))throw new UserError('登录服务暂不可用，请联系工作人员。');
  const cancel=new AbortController(),timeout=setTimeout(()=>cancel.abort(),22000);
  try{
    const r=await fetch(GW+path,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',signal:cancel.signal,
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+(signin?PUBLISHABLE_KEY:token)},body:JSON.stringify(params)});
    const result=await r.json().catch(()=>null);
    if(!signin&&r.status===401){logout();throw new UserError('登录已过期，请重新登录。')}
    if(!r.ok||!result||(signin&&result.error_code)){
      if(signin&&path.startsWith('/auth/v1/')){
        if(r.status===429)throw new UserError('请求太频繁，请稍后再试。');
        if(path==='/auth/v1/verification')throw new UserError('暂时无法发送验证码，请稍后重试或使用已有账号登录。');
        if(path.endsWith('/verify'))throw new UserError('验证码有误或已过期，请重新输入或获取新验证码。');
        throw new UserError('未能完成手机号验证，请重新获取验证码或联系活动工作人员。');
      }
      if(signin)throw new UserError('登录失败，请检查用户名和密码。');
      const message=String(result?.message||'');
      if(/^[\u4e00-\u9fff，。、；：！【】（）/＋\-0-9\s]{2,85}$/.test(message))throw new UserError(message);
      throw new UserError(r.status===403?'此账号无操作权限。':'操作未能确认，请刷新核对后再试。');
    }
    return result;
  }finally{clearTimeout(timeout)}
}
const rpc=(name,p={})=>request('/v1/rdb/rest/rpc/'+name,p);
const work=(action,p={})=>rpc('member_work',{p_action:action,p_data:p});
async function update(action,p,msg='已保存'){
  const res=await work(action,p);dismiss();await refreshAfterWrite(msg);return res;
}
async function refreshAfterWrite(msg){
  try{await loadPortal();notice(msg,true)}
  catch(e){if(!token)throw e;showReload(msg+'，但页面更新失败。请重新加载，不要重复提交。')}
}
function showReload(message){app.replaceChildren(panel(h('需要重新加载'),text(message),button('重新加载',loadPortal)))}
async function loadPortal(){
  if(PORTAL==='family'){
    family=await rpc('member_get_own');
    if(!family.registrationComplete||!family.children?.length){editor(true);return}
  }
  data=await work('dashboard');
  if(PORTAL==='family')home();else await workspace();
}
function logout(){
  sessionStorage.removeItem(sessionKey);token='';family=null;data={};selected=0;
  clearWork();dismiss();$('tools').replaceChildren();login();
}
async function enter(){
  const context=await rpc('member_context');
  if(context[PORTAL==='family'?'parent':PORTAL]!==true){
    logout();throw new UserError('账号未开通此入口权限，请联系管理员或切换入口。');
  }
  sessionStorage.setItem(sessionKey,token);
  $('tools').replaceChildren(button('刷新',async()=>{if(!app.querySelector('form[data-dirty]')||confirm('放弃未保存的修改并刷新？'))await loadPortal()},'link'),button('退出',logout,'link'));
  try{await loadPortal()}catch(e){if(!token)throw e;showReload('当前无法读取资料，请稍后重新加载。');throw e}
}
// CloudBase Auth v3: same endpoints/parameters as signInWithOtp with shouldCreateUser.
function phoneRegistration(){
  const phone=input('tel','',{id:'phone',required:true,autocomplete:'tel-national',inputMode:'numeric',pattern:'1[3-9][0-9]{9}',maxLength:11,placeholder:'11 位中国大陆手机号'});
  const code=input('text','',{id:'otp',required:true,autocomplete:'one-time-code',inputMode:'numeric',pattern:'[0-9]{6}',maxLength:6,placeholder:'6 位数字'});
  const formBody=stack();
  let challenge, nextSendAt=0;
  function start(){
    challenge=null;code.value='';phone.readOnly=false;
    formBody.replaceChildren(field('手机号',phone),submit('获取验证码'),hint('使用同一手机号登录。新家庭须由工作人员核实后开通。'));
  }
  async function send(){
    if(Date.now()<nextSendAt)throw new UserError('请稍后再获取验证码。');
    const address=phone.value.trim();
    if(!/^1[3-9][0-9]{9}$/.test(address))throw new UserError('请输入11位中国大陆手机号。');
    const number='+86 '+address;
    const info=await request('/auth/v1/verification',{phone_number:number},true);
    if(!info.verification_id)throw new UserError('暂时无法发送验证码，请稍后再试。');
    challenge={id:info.verification_id,existing:info.is_user===true,number};
    nextSendAt=Date.now()+60000;
    phone.value=address;phone.readOnly=true;code.value='';
    const resend=button('重新发送',send,'link');
    const change=button('更换手机号',()=>{start();phone.focus()},'link');
    formBody.replaceChildren(field('手机号',phone),field('短信验证码',code),hint('验证码已发送，请查收短信。'),submit('验证并继续'),line(change,resend));
    function tick(){
      if(!resend.isConnected)return;
      const remaining=Math.ceil((nextSendAt-Date.now())/1000);
      resend.disabled=remaining>0;
      resend.textContent=remaining>0?remaining+' 秒后重发':'重新发送';
      if(remaining>0)setTimeout(tick,1000);
    }
    tick();code.focus();
  }
  start();
  return form(async()=>{
    if(!challenge){await send();return}
    const {id,number,existing}=challenge;
    const verification_code=code.value.trim();
    const {verification_token}=await request('/auth/v1/verification/verify',{verification_id:id,verification_code},true);
    if(!verification_token)throw new UserError('验证码无效，请重新获取。');
    try{
      const auth=existing?await request('/auth/v1/signin',{username:number,verification_token},true)
        :await request('/auth/v1/signup',{phone_number:number,verification_token,verification_code},true);
      const access=auth.access_token||auth.data?.session?.access_token;
      if(!access)throw new UserError('未能完成验证，请重新获取验证码。');
      token=access;
      try{
        const context=await rpc('member_context');
        if(context.parent===true){await enter();return}
        const code=await rpc('member_request_activation');
        const card=panel(h('等待开通家庭'),text('请联系活动工作人员核实身份，并出示开通码。工作人员开通后，即可填写家庭资料。'),row('家庭开通码',null,node('strong','num',code.code)),hint('开通码24小时有效，不是短信验证码。不要公开分享。'),actions(button('核对开通状态',async()=>{
          const context=await rpc('member_context');
          if(context.parent!==true)throw new UserError('家庭暂未开通，请联系活动工作人员。');
          await enter();
        }),button('换个账号',logout,'link')));
        app.replaceChildren(card);topPage();
      }catch(e){if(!sessionStorage.getItem(sessionKey))token='';throw e}
    }finally{start()}
  },formBody);
}
function login(){
  const params=new URLSearchParams(location.search);
  const joining=PORTAL==='family'&&params.get('join')==='1'&&params.get('method')!=='password';
  const hasSms=PORTAL==='family'&&FAMILY_SMS_ENABLED;
  const useSms=hasSms&&params.get('method')!=='password';
  const user=input('text','',{required:true,autocomplete:'username',maxLength:100,autocapitalize:'none',id:'username'});
  const pass=input('password','',{required:true,autocomplete:'current-password',id:'password'});
  const info={family:['孩子的成长空间','查看参与记录、成长报告和公益积分。'],volunteer:['活动工作台','按本场分工，记录孩子的参与和表现。'],staff:['会员管理','查找家庭，统筹活动，审核成长记录。']}[PORTAL];
  const img=node('img','mascot');img.alt='';img.src='/assets/mascot.png';
  const nav=node('nav');for(const [key,[name,url]] of Object.entries(portals)){if(key!==PORTAL)nav.append(Object.assign(node('a','',name+'入口 ›'),{href:url}))}
  if(joining&&!hasSms){
    const steps=node('ol','join-steps',...[
      ['现场核对','在活动签到处找工作人员，核对监护人身份和联系电话。'],
      ['领取账号','使用工作人员发放的用户名和密码登录。'],
      ['一次建档','一个家庭账号可以添加多个孩子。']
    ].map(([name,desc])=>node('li','',compact(node('strong','',name),hint(desc)))));
    const go=Object.assign(node('a','join-login','已有账号，去登录'),{href:'/member/'});
    app.replaceChildren(box('login enter',box('welcome',img,title('第一次参加？'),hint('家庭会员开通指南')),panel(h('如何开通家庭会员'),steps,go)));
    return;
  }
  const f=form(async()=>{
    const j=await request('/auth/v2/signin/username',{username:user.value.trim(),password:pass.value},true);
    pass.value='';token=j.access_token||j.data?.session?.access_token;
    if(!token)throw new UserError('登录失败，请检查账号。');await enter();
  },field('用户名',user),field('密码',pass),submit('登录'),hint('忘记密码请联系活动工作人员。'));
  const registerLink=PORTAL==='family'?(hasSms?
    Object.assign(node('a','family-register-link',useSms?'已有用户名？使用密码登录':'用手机号登录 / 注册家庭'),{href:useSms?'/member/?method=password':'/member/'}):
    Object.assign(node('a','family-register-link','第一次参加？查看开通指南'),{href:'/member/?join=1'})):null;
  app.replaceChildren(box('login enter',box('welcome',img,title(joining?'注册家庭':info[0]),hint(joining?'一个家庭账号，可以关联多个孩子。':info[1])),panel(h(useSms?'手机号登录 / 注册':portals[PORTAL][0]+'登录'),useSms?phoneRegistration():f,registerLink,nav)));
}
function boot(){
  window.addEventListener('pagehide',()=>stopMedia());
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  token=sessionStorage.getItem(sessionKey)||'';
  if(!token){login();return}
  app.replaceChildren(hint('正在读取资料…'));
  enter().catch(e=>{if(!$('tools').childElementCount)logout();notice(e instanceof UserError?e.message:'无法加载，请稍后再试。')});
}
