const state={children:[],activities:[],ledger:[],gallery:[],settings:{},selectedActivity:null,selectedChild:null,profileDraft:'',profileSearched:false,profileError:'',read:{live:'loading',gallery:'loading',settings:'loading'}};
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const fmtDate=v=>{if(!v) return ''; const d=new Date(v+'T00:00:00'); return isNaN(d)?v:`${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,'0')}.${String(d.getDate()).padStart(2,'0')}`};
const AVATARS=Array.from({length:20},(_,i)=>`assets/avatar_${String(i+1).padStart(2,'0')}.jpg`);
const avatarOf=c=>c.avatar||AVATARS[Math.abs(hashCode(c.id||c.name))%AVATARS.length];
const hashCode=s=>[...String(s)].reduce((a,c)=>((a<<5)-a)+c.charCodeAt(0)|0,0);
const byId=(arr,id)=>arr.find(x=>x.id===id);
function toast(msg){const t=$('#toast'); t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),1600)}
function sourceJSON(url){
  return fetch(url).then(r=>{if(!r.ok)throw Error('无法读取'+url);return r.json()});
}
function assignLive(live){
  state.children=live.children;state.activities=live.activities;state.ledger=live.ledger;
  state.dataSource=live.source||'live';state.lastSyncedAt=live.updatedAt||null;
  if(!state.activities.some(a=>a.id===state.selectedActivity))state.selectedActivity=state.activities[0]?.id||null;
  if(!state.children.some(c=>c.id===state.selectedChild&&c.active!==false&&(c.participant_type||'child')==='child'))state.selectedChild=null;
}
async function loadData(){
  const entries={
    live:()=>{if(!window.MeideCloud?.configured())throw Error('积分服务尚未配置');return window.MeideCloud.loadPublic()},
    gallery:()=>sourceJSON('data/gallery.json'),settings:()=>sourceJSON('data/settings.json')
  };
  await Promise.all(Object.entries(entries).map(async ([key,get])=>{
    try {const value=await get();if(key==='live')assignLive(value);else state[key]=value;state.read[key]='ready'}
    catch(e){state.read[key]='error';console.warn('美德少年数据暂时无法读取',key,e)}
    if(requiredSource(currentRoute())===key)render({preserveScroll:true});
  }));
}

const displayScore=x=>String(Number(Number(x).toFixed(2)));
function totals(activityId=null){
  const rows=state.children.filter(c=>c.active!==false && (c.participant_type||"child")==="child").map(c=>({child:c,points:0,activities:new Set(),count:0}));
  const map=new Map(rows.map(r=>[r.child.id,r]));
  state.ledger.forEach(l=>{
    if(activityId && l.activityId!==activityId)return;
    const r=map.get(l.childId); if(!r)return;
    r.points+=Number(l.points)||0; r.activities.add(l.activityId); r.count++;
  });
  // 榜单只收录累计积分大于 0 的符合资格的儿童；0 分仍保留为后台原始记录。
  return rows.filter(r=>r.count>0 && r.points>0).map(r=>({...r,points:Number(r.points.toFixed(2)),activities:r.activities.size}))
    .sort((a,b)=>b.points-a.points||a.child.name.localeCompare(b.child.name,'zh-CN'));
}
function rankAt(rows,i){return rows.findIndex(r=>r.points===rows[i].points)+1;}

// Brand navigation: labels stay selectable and accessible at every viewport.
const publicGlyphs={
  arrow:'M4 12h16m-7-7 7 7-7 7',
  activity:'M3 20v-6h4v6H3Zm7 0V9h4v11h-4Zm7 0V4h4v16h-4Z',
  total:'M6 3h12v7a6 6 0 0 1-12 0V3Zm0 2H2v2q0 5 4.6 5M18 5h4v2q0 5-4.6 5M12 16v5m-5 0h10',
  intro:'M4 5h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M2 10h20M6 14h5m-5 3h8',
  gallery:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 13 5-5 4 4 4-5 5 5M16 8h.1',
  profile:'M4 3h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM11 10a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 1 1 4.8 0ZM5 17q.5-3 3.6-3t3.5 3M15 9h4m-4 4h3',
  member:'M13.8 8a3.8 3.8 0 1 1-7.6 0 3.8 3.8 0 0 1 7.6 0ZM3 20q.5-6 7-6t7 6M17 5q5 3 0 6m1 3q3.5 1 3.5 5',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.2 15.2 21 21'
};
function pubIcon(name){
  return `<svg class="pub-icon ico-${name}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${publicGlyphs[name]}"/></svg>`;
}
function portalShortcut(route,label){
  const url=route==='member'?$('.member-entry').getAttribute('href'):'#/'+route;
  return `<a href="${esc(url)}">${pubIcon(route)}${label}${pubIcon('arrow')}</a>`;
}
function homePage(){return `
<section class="public-home">
  <div class="home-feature">
    <h1>让每一次参与，<wbr>都有迹可循。</h1>
    <p>从报名、参加活动，到查看公益积分和成长记录。</p>
    <div class="home-actions" aria-label="常用入口">
      <a class="btn btn-primary" href="#/signup">查看活动与报名${pubIcon('arrow')}</a>
      <a class="btn btn-ghost" href="#/total">查看成长积分${pubIcon('arrow')}</a>
    </div>
    <div class="home-art" aria-hidden="true">
      <svg viewBox="0 0 600 225" preserveAspectRatio="none"><path fill="#eff8cc" d="M0 222C92 102 131 190 210 86C287 -24 466 -13 562 80C628 143 590 224 550 219Q427 194 250 220Z"/></svg>
      <img src="assets/mascot.png" alt="" fetchpriority="high">
    </div>
  </div>
  <nav class="home-guide" aria-label="活动与成长">
    <div>${portalShortcut('total','总积分榜')}${portalShortcut('activity','活动榜')}</div>
    <div>${portalShortcut('intro','活动介绍')}${portalShortcut('gallery','往期精彩')}</div>
    <div>${portalShortcut('profile','成长档案')}${portalShortcut('member','家庭会员')}</div>
  </nav>
</section>`}
function pageTitle(label){return `<div class="pub-head"><h1>${label}</h1></div>`}
function rankingPage(kind='total'){
  const isActivity=kind==='activity';
  const activityId=isActivity?state.selectedActivity:null;
  const rows=totals(activityId);
  const act=byId(state.activities,activityId);

  const activityLabel=act?`本场上榜 ${rows.length} 人`:'暂无活动';
  return `
  <div class="${isActivity?'activity-bgpage':'total-bgpage'}">
  <section class="page-shell ${isActivity?'activity-page':'total-page'}">
    ${pageTitle(isActivity?'活动榜':'总积分榜')}
    <div class="ranking-bg">
      <div class="ranking-card">
        <div class="ranking-toolbar-top ${isActivity?'activity':''}">
          ${isActivity&&act?`<select id="actSel" class="select activity-select" aria-label="选择活动榜">${state.activities.map(a=>`<option value="${esc(a.id)}" ${a.id===activityId?'selected':''}>${esc([fmtDate(a.date),a.title].filter(Boolean).join(' · '))}</option>`).join('')}</select>`:''}
          ${isActivity?`<div class="activity-meta-line" role="status">${esc(activityLabel)}</div>`:`<div class="activity-meta-line total-meta-line">所有活动的累计积分</div>`}
        </div>
        ${podiumHtml(rows.slice(0,3))}
        <div class="search-row"><input id="searchInput" type="search" class="search long-search" aria-label="搜索孩子姓名" placeholder="搜索孩子姓名"></div><div id="no-result" class="empty" role="status" hidden>没有找到对应的名字</div>
        <div class="table-wrap">${tableHtml(rows)}</div>
      </div>
    </div>
  </section>
  </div>`}
function podiumHtml(rows){const order=rows.length<3?rows.map((_,i)=>i):[1,0,2],cls=rows.length<3?['first','second']:['second','first','third']; return `<div class="podium">${order.map((idx,i)=>{const r=rows[idx]; if(!r)return '<div></div>'; return `<div class="podium-item ${cls[i]}"><div class="medal">${rankAt(rows,idx)}</div><img class="avatar" src="${esc(avatarOf(r.child))}" alt=""><strong>${esc(r.child.name)}</strong><div class="p-score">${displayScore(r.points)} 分</div><div class="p-meta">参与 ${r.activities} 场活动</div></div>`}).join('')}</div>`}
function tableHtml(rows){
  if(!rows.length)return '<div class="empty">暂无已确认的积分记录</div>';
  return `<table class="rank-table"><thead><tr><th>排名</th><th>姓名</th><th>参与活动</th><th>积分</th></tr></thead><tbody>${rows.map((r,i)=>`<tr data-name="${esc(r.child.name)}"><td><span class="rank-num">${String(rankAt(rows,i)).padStart(2,'0')}</span></td><td>${esc(r.child.name)}</td><td>参加 ${r.activities} 场</td><td class="score">${displayScore(r.points)} 分</td></tr>`).join('')}</tbody></table>`;
}

function profilePage(){
  // 不展示姓名名单。必须输入完整姓名才能打开对应档案。
  const eligibleChildren=state.children.filter(c=>c.active!==false && (c.participant_type||"child")==="child");
  const child=eligibleChildren.find(c=>c.id===state.selectedChild) || null;
  const message=!state.profileSearched
    ? '请输入孩子的完整姓名，搜索后查看成长档案。'
    : (state.profileError || '请输入孩子的完整姓名。');
  let detail='<div class="profile-search-empty" role="status">'+esc(message)+'</div>';
  if(child){
    const entries=state.ledger.filter(x=>x.childId===child.id).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const total=entries.reduce((sum,e)=>sum+(Number(e.points)||0),0);
    const acts=new Set(entries.map(x=>x.activityId)).size;
    detail=`<div class="main-box">
      <div class="profile-head"><img class="avatar" src="${esc(avatarOf(child))}" alt=""><div><h2 style="margin:0 0 6px">${esc(child.name)}</h2><div class="meta">个人成长记录</div></div></div>
      <div class="stat-grid">
        <div class="stat">累计积分<b>${displayScore(total)}</b></div>
        <div class="stat">参与活动<b>${acts}</b></div>
        <div class="stat">积分记录<b>${entries.length}</b></div>
      </div>
      <h3>积分流水</h3>
      <div class="timeline">${entries.length?entries.map(e=>{
        const a=byId(state.activities,e.activityId);
        return `<div class="event">
          <strong>${e.points>=0?'+':''}${displayScore(e.points)} 分 · ${esc(e.reason||'活动积分记录')}</strong>
          <div>${esc(a?.title||'未命名活动')}</div>
          <div class="meta">${esc(fmtDate(e.date))}${e.operator?' · 录入：'+esc(e.operator):''}</div>
        </div>`;
      }).join(''):'<div class="empty">还没有成长记录</div>'}</div>
    </div>`;
  }
  return `<section>
    ${pageTitle('成长档案')}
    <div class="content-pad"><div class="container profile-search-layout">
      <form id="profileSearchForm" class="profile-search-form" role="search" autocomplete="off">
        <label class="profile-search-label" for="profileNameInput">查找成长档案</label>
        <div class="profile-search-control">
          <input id="profileNameInput" type="search" class="search" name="name" maxlength="40"
            placeholder="请输入孩子的完整姓名" value="${esc(state.profileDraft||'')}"
            enterkeyhint="search" autocapitalize="off" spellcheck="false" required>
          <button type="submit" class="profile-search-submit" aria-label="搜索成长档案" title="搜索">${pubIcon('search')}</button>
        </div>
      </form>
      <div id="profileResult">${detail}</div>
    </div></div>
  </section>`;
}

function introPage(){return `<section>${pageTitle('活动介绍')}
  <div class="container intro-grid">
    <div><h2>参加美德少年活动</h2>
      <p>孩子在活动中参与实践、完成任务，工作人员会记录每一次参与和获得的积分。</p>
      <a class="btn btn-primary" href="#/signup">查看活动与报名${pubIcon('arrow')}</a>
    </div>
    <nav class="intro-links" aria-label="查看活动记录">
      ${portalShortcut('activity','查看某一场活动的积分')}
      ${portalShortcut('profile','查找孩子的成长档案')}
      ${portalShortcut('gallery','回看活动照片')}
    </nav>
  </div>
</section>`}
function galleryPage(){
 const realPhotos=state.gallery.filter(g=>g&&g.cover&&!g.cover.includes('placeholder'));
 return `<div class="gallery-page">${pageTitle('往期精彩')}<div class="content-pad"><div class="container">${realPhotos.length?`<div class="gallery-grid">${realPhotos.map(g=>`<article class="photo-card"><div class="photo-thumb"><img src="${esc(g.cover)}" alt=""></div><div class="photo-body"><h3>${esc(g.title||'活动照片')}</h3><p>${g.date?esc(fmtDate(g.date))+' · ':''}${esc(g.desc||'')}</p></div></article>`).join('')}</div>`:'<div class="card" style="text-align:center;padding:42px 18px">暂无已发布的活动照片</div>'}</div></div></div>`;
}

function signupPage(){
  function external(title,label,value,empty){
    const url=typeof value==='string'&&/^https?:\/\//i.test(value)?esc(value):'';
    return `<section><h2>${title}</h2><div class="link-row">${url?
      `<a class="btn btn-primary" target="_blank" rel="noopener noreferrer" href="${url}">${label}${pubIcon('arrow')}</a><button class="btn btn-ghost" data-copy="${url}">复制链接</button>`:
      `<p class="meta">${empty}</p>`}</div></section>`;
  }
  return `<div class="signup-page">${pageTitle('活动报名')}
    <div class="container">
      <div class="notice"><strong>活动通知</strong><p>${esc(state.settings.announcement||'暂无新的活动通知')}</p></div>
      <div class="signup-options">
        ${external('报名入口','打开报名推文',state.settings.registrationUrl,'暂无开放报名的活动')}
        ${external('喔图直播','打开喔图直播',state.settings.photoLiveUrl,'暂无直播')}
      </div>
    </div>
  </div>`;
}
function bindPage(routeName){
  $$('.nav a').forEach(a=>a.classList.toggle('active',a.getAttribute('href')===`#/${routeName}`));
  const input=$('#searchInput'); if(input)input.oninput=()=>{
    const query=input.value.trim(),rows=$$('.rank-table tbody tr');
    let matches=0;
    for (const tr of rows){const match=tr.dataset.name.includes(query);tr.style.display=match?'':'none';if(match)matches++}
    $('#no-result').hidden=!rows.length||matches>0;
    $('.podium').hidden=!!query;
    $('.table-wrap').hidden=rows.length>0&&!matches;
  }
  const sel=$('#actSel'); if(sel){sel.onchange=()=>{state.selectedActivity=sel.value; render({preserveScroll:true});$('#actSel')?.focus({preventScroll:true})}}
  const profileInput=$('#profileNameInput');
  const profileForm=$('#profileSearchForm');
  if(profileInput && profileForm){
    profileInput.addEventListener('input',()=>{
      state.profileDraft=profileInput.value;
      state.selectedChild=null; state.profileSearched=false; state.profileError='';
      const result=$('#profileResult');
      if(result) result.innerHTML='<div class="profile-search-empty" role="status">请输入完整姓名并点击搜索，查看对应的成长档案。</div>';
    });
    profileForm.addEventListener('submit',event=>{
      event.preventDefault();
      const name=profileInput.value.trim();
      state.profileDraft=name;
      state.profileSearched=true;
      state.selectedChild=null;
      state.profileError='';
      const matches=state.children.filter(c=>c.active!==false
        && (c.participant_type||'child')==='child' && c.name.trim()===name);
      if(matches.length===1){
        state.selectedChild=matches[0].id;
      }else if(matches.length>1){
        state.profileError='找到同名档案，请联系管理员核对。';
      }else{
        state.profileError='没有找到对应的成长档案，请核对姓名后重试。';
      }
      render();
    });
  }
  $$('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);toast('链接已复制')}catch(e){toast('复制失败，请手动复制')}})
}
const currentRoute=()=>(location.hash||'#/home').replace(/^#\//,'');
const requiredSource=route=>({total:'live',activity:'live',profile:'live',gallery:'gallery',signup:'settings'})[route];
function render({preserveScroll=false}={}){
  const route=currentRoute(),app=$('#app'),key=requiredSource(route),read=state.read[key];
  const pages={home:homePage,total:()=>rankingPage('total'),activity:()=>rankingPage('activity'),profile:profilePage,intro:introPage,gallery:galleryPage,signup:signupPage};
  if(key&&read!=='ready'){
    app.innerHTML=read==='loading'?'<div class="container public-status" role="status"><h2>正在加载</h2><p>正在读取这一页的最新内容。</p></div>':
      '<div class="container public-status" role="status"><h2>暂时无法加载此页</h2><p>可以重试，或先返回首页查看其他内容。</p><div class="link-row"><button type="button" class="btn btn-primary" data-retry-source>重新加载</button><a href="#/home" class="btn btn-ghost">返回首页</a></div></div>';
    $('[data-retry-source]')?.addEventListener('click',()=>{state.read[key]='loading';render({preserveScroll:true});void loadData();});
  }else{
    app.innerHTML=(pages[route]||pages.home)();bindPage(route);
  }
  if(!preserveScroll)window.scrollTo({top:0,behavior:'instant'});
}
let lastRoute=(location.hash||'#/home').replace(/^#\//,'');
window.addEventListener('hashchange',()=>{
  const route=(location.hash||'#/home').replace(/^#\//,'');
  if(route==='profile' && lastRoute!=='profile'){
    state.selectedChild=null;state.profileDraft='';state.profileSearched=false;state.profileError='';
  }
  lastRoute=route;
  render();$('#app').focus({preventScroll:true});
});
async function refreshCloudIfChanged(){
  if(!window.MeideCloud?.configured() || document.visibilityState!=='visible') return;
  const route=(location.hash||'#/home').replace(/^#\//,'');
  if(!['total','activity','profile'].includes(route)) return;
  try {
    const data=await window.MeideCloud.loadPublic({preferLive:true,timeoutMs:4500});
    const previous=JSON.stringify([state.children,state.activities,state.ledger,state.dataSource,state.lastSyncedAt]);
    if(state.read.live==='ready'&&JSON.stringify([data.children,data.activities,data.ledger,data.source,data.updatedAt])===previous)return;
    const y=window.scrollY, query=$('#searchInput')?.value||'';
    state.read.live='ready';state.children=data.children;
    state.activities=data.activities;
    state.ledger=data.ledger;
    state.dataSource=data.source||"live";
    state.lastSyncedAt=data.updatedAt||null;
    if(!state.activities.some(a=>a.id===state.selectedActivity))state.selectedActivity=state.activities[0]?.id||null;
    if(!state.children.some(a=>a.id===state.selectedChild && a.active!==false && (a.participant_type||'child')==='child'))state.selectedChild=null;
    if(state.selectedChild && state.profileSearched){
      const selected=state.children.find(c=>c.id===state.selectedChild);
      if(!selected || selected.name!==state.profileDraft)state.selectedChild=null;
    }
    render();
    const search=$('#searchInput');
    if(search&&query){search.value=query;search.dispatchEvent(new Event('input'));}
    window.scrollTo(0,y);
  }catch(e){console.warn('云端积分刷新失败',e);}
}
document.addEventListener('DOMContentLoaded', async()=>{
  const menu=$('#menuBtn'),nav=$('#nav');
  $('.member-entry').insertAdjacentHTML('afterbegin',pubIcon('member'));
  const navState=(open)=>{
    nav.classList.toggle('open',open);
    menu.setAttribute('aria-expanded',String(open));
    menu.setAttribute('aria-label',open?'关闭导航':'打开导航');
  };
  const syncNav=()=>{
    const route=location.hash||'#/home';
    for(const link of nav.querySelectorAll('a[href^="#/"]')){
      if(link.getAttribute('href')===route)link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  };
  menu.onclick=()=>navState(!nav.classList.contains('open'));
  nav.addEventListener('click',e=>{if(e.target.closest('a'))navState(false)});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){navState(false);menu.focus()}});
  document.addEventListener('pointerdown',e=>{if(!nav.contains(e.target)&&!menu.contains(e.target))navState(false)});
  window.addEventListener('hashchange',syncNav);
  matchMedia('(min-width:1001px)').addEventListener('change',()=>navState(false));
  document.addEventListener('focusin',e=>{if(!nav.contains(e.target)&&e.target!==menu)navState(false)});
  $('.skip-link')?.addEventListener('click',e=>{e.preventDefault();$('#app').focus();$('#app').scrollIntoView({block:'start'});});
  syncNav();
  render();
  await loadData();
  if(window.MeideCloud?.configured() && window.MeideCloud.liveUpdatesEnabled) {
    // CloudBase HTTP 只读接口；无须旧 Supabase 的 SDK、订阅或登录态。
    // 在总榜、活动榜及成长档案每 15 秒自动校验一次最新积分。
    void refreshCloudIfChanged();
    setInterval(refreshCloudIfChanged,15000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refreshCloudIfChanged();});
    window.addEventListener('hashchange',()=>{void refreshCloudIfChanged();});
  }
});
