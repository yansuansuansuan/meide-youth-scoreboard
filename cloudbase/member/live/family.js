const ages=[["0-3","0–3岁"],["4-6","4–6岁"],["7-9","7–9岁"],["10-12","10–12岁"],["13-15","13–15岁"],["16-18","16–18岁"],["18+","18岁以上"]];
const services={social:"社会实践活动",family:"家庭教育活动",volunteer:"亲子志愿服务"};
function chinaToday(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
function birthAge(birth,day=chinaToday()){if(!/^\d{4}-\d{2}-\d{2}$/.test(birth||"")||birth>day)return null;const date=new Date(birth+"T00:00:00Z");if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==birth)return null;return Number(day.slice(0,4))-Number(birth.slice(0,4))-(day.slice(5)<birth.slice(5)?1:0)}
const grades=["未入学","幼儿园小班","幼儿园中班","幼儿园大班",...Array.from({length:6},(_,i)=>"小学"+(i+1)+"年级"),"初一","初二","初三","高一","高二","高三","中职/技校","大学及以上","毕业/待确认","其他"];const sourceOptions={wechat:"微信公众号/朋友圈",school:"学校或老师推荐",community:"社区活动",mall:"商场/线下公益活动",friend:"亲友推荐",social:"小红书/抖音等平台",other:"其他",skip:"暂不透露"};const supportTopics={communication:"亲子沟通与家庭教育",emotion:"情绪管理与心理健康科普",peer:"同伴交往与社会适应",learning:"学习习惯与成长规划",none:"暂时没有需求"};const supportFormats={article:"公益科普资料",workshop:"家长课堂或公益讲座",private:"自行预约一对一咨询",none:"暂不需要"};function bandForAge(n){return n<=3?"0-3":n<=6?"4-6":n<=9?"7-9":n<=12?"10-12":n<=15?"13-15":n<=18?"16-18":"18+"}function validAge(n){return Number.isInteger(n)&&n>=0&&n<=25}function childAgeText(c){return c.birthday&&birthAge(c.birthday)!==null?birthAge(c.birthday)+"岁":Number.isInteger(c.age)?c.age+"岁（待补生日）":ageName(c.ageBand)}
const ratingDimensions=[["participation","参与主动性","是否愿意尝试并投入活动"],["responsibility","责任意识","是否认真完成分工、遵守约定"],["cooperation","团队协作","是否愿意倾听、分享、互相帮助"],["communication","沟通表达","是否能表达想法并回应他人"],["empathy","关爱与同理","是否尊重他人、关注他人的需要"],["reflection","实践与反思","是否尝试解决问题并总结收获"]];
const tri=v=>v===''?null:v==='yes';
function editor(newFamily){
  const required={required:true,maxLength:40,pattern:'.*\\S.*'};
  const name=input('text',family.parentName,{...required,id:'parentName',autocomplete:'name'});
  const contact=input('tel',family.parentContact,{id:'parentContact',autocomplete:'tel',required:true,maxLength:25,pattern:'[+]?[0-9][0-9 \\(\\)\\-]{5,23}'});
  const source=select(sourceOptions);source.required=true;
  contact.readOnly=family.contactLocked===true;
  if(contact.readOnly)contact.autocomplete='off';
  const guardian=box('stack',box('two',field('家长真实姓名',name),field('联系电话',contact)),contact.readOnly?hint('已使用开通家庭账号时的手机号。如需更换，请联系工作人员核对。'):null,newFamily?field('您从哪里了解到我们？',source):null);
  const children=stack(),add=button('＋ 添加孩子',()=>addChild({}));
  function addChild(c){
    if(children.childElementCount>=10)throw new UserError('最多可登记十位孩子。');
    const who=input('text',c.name,{...required,className:'childName'});
    const birth=input('date',c.birthday,{required:true,max:chinaToday(),className:'childAge'});
    const school=input('text',c.school,{...required,maxLength:100,placeholder:'尚未上学请填“未入学”',className:'childSchool'});
    const grade=select(grades,c.grade);grade.required=true;grade.className='childGrade';
    const remove=button('移除',()=>{section.remove();renumber()},'danger');
    const section=box('stack',line(sub(''),!c.memberId?remove:null),box('two',field('孩子姓名',who),field('出生日期',birth),field('就读学校',school),field('当前年级',grade)));
    section.values=()=>{const age=birthAge(birth.value);return {name:who.value.trim(),birthday:birth.value,age,ageBand:bandForAge(age),school:school.value.trim(),grade:grade.value,...(c.memberId?{memberId:c.memberId}:{})}};
    section.birth=birth;children.append(section);renumber();
  }
  function renumber(){
    [...children.children].forEach((s,i)=>{s.querySelector('h3').textContent='孩子 '+(i+1);s.classList.toggle('divider',i>0);
      const del=s.querySelector('.danger');if(del)del.hidden=children.childElementCount===1});
    add.hidden=children.childElementCount>=10;
  }
  (family.children.length?family.children:[{}]).forEach(addChild);
  const kids=box('stack family-kids',children,add);
  const contactOk=select({yes:'愿意，由工作人员联系我',no:'不需要'},'','暂不选择');
  const topic=select(supportTopics,'','暂不选择'),format=select(supportFormats,'','暂不选择');
  const choices=Object.entries(services).map(([key,label])=>check(label,input('checkbox',false,{value:key})));
  const needs=stack(node('fieldset','family-interests',node('legend','','想了解的活动（可多选）'),choices),
    field('是否愿意就心理咨询服务接受联系？',contactOk),box('two',field('希望了解的主题',topic),field('偏好的服务方式',format)));
  function skip(){for(const n of needs.querySelectorAll('input'))n.checked=false;for(const n of needs.querySelectorAll('select'))n.value=''}
  const consent=input('checkbox',false,{required:true});
  const privacy=box('stack compact divider',check('我是孩子的监护人，已阅读并同意以下资料使用说明。',consent),hint('姓名、电话及孩子资料用于家庭建档、活动核验与成长记录，仅本人和授权工作人员可按职责查看。活动照片另行征得同意。如需更正或撤回授权，请联系活动工作人员。'));
  const stages=[guardian,kids,needs],names=['家长信息','孩子资料','家庭教育服务需求'];
  const descriptions=['留下工作人员能联系到你的方式。','一次可以添加多个孩子，每个孩子有自己的会员码。','需要时再选。不填也可以正常建档和参加活动。'];
  const head=h(''),mark=eyebrow(''),bar=box('progress',...names.map(()=>node('span'))),buttons=actions(),intro=hint('');
  bar.setAttribute('aria-hidden','true');head.tabIndex=-1;
  buttons.classList.add('wizard-actions');
  let step=0;
  function show(i){
    step=i;head.textContent=newFamily?names[i]:'家庭档案';mark.textContent='第 '+(i+1)+' 步，共 3 步';intro.textContent=newFamily?descriptions[i]:'修改家长联系方式或孩子资料，保存后立即生效。';
    [...bar.children].forEach((n,j)=>n.classList.toggle('done',j<=i));
    stages.forEach((s,j)=>{s.hidden=newFamily?j!==i:j===2;s.classList.toggle('enter',!s.hidden)});
    privacy.hidden=!newFamily||i!==2;
    buttons.replaceChildren(newFamily?(i>0?button('上一步',()=>{show(i-1);topPage();head.focus({preventScroll:true})}):''):button('取消',()=>{home();topPage()}),
      newFamily&&i===2?button('跳过选填',()=>{skip();consent.focus();notice('已清空选填项，请确认资料使用说明。',true)},'link'):'',
      submit(newFamily?(i===2?'完成注册':'下一步'):'保存修改'));
  }
  const f=form(async()=>{
    if(!newFamily||step===0){
      if(!name.reportValidity()||!contact.reportValidity()||(newFamily&&!source.reportValidity()))return;
      if(contact.value.replace(/\D/g,'').length<7)throw new UserError('请填写有效的联系电话。');
    }
    if(!newFamily||step===1){
      for(const s of children.children){
        if([...s.querySelectorAll('input,select')].some(n=>!n.reportValidity()))return;
        if(!validAge(s.values().age)){s.birth.focus();throw new UserError('请检查出生日期，年龄应为0至25周岁。')}
      }
    }
    if(newFamily&&step<2){show(step+1);topPage();head.focus({preventScroll:true});return}
    if(newFamily&&!consent.reportValidity())return;
    const p={p_parent_name:name.value.trim(),p_parent_contact:contact.value.trim(),p_revision:family.revision,
      p_source:newFamily?source.value:null,p_support_topic:topic.value||null,p_support_format:format.value||null,
      p_psychology_interest:tri(contactOk.value),p_interests:[...needs.querySelectorAll('input:checked')].map(n=>n.value),
      p_children:[...children.children].map(s=>s.values())};
    await rpc('member_save_own',p);await refreshAfterWrite('家庭资料已保存');topPage();
  },compact(newFamily?mark:null,head,intro,newFamily?bar:null),...stages,privacy,buttons);
  f.noValidate=true;f.dataset.dirty='';show(0);app.replaceChildren(box('wizard',panel(f)));topPage();
}
const statusName={normal:'普通',select:'精选',pending:'待审核',approved:'已通过',rejected:'未通过',completed:'已完成',cancelled:'已取消',confirmed:'已确认',refunded:'已退款'};
const status=s=>statusName[s]||s||'';
function ledger(records){return list((records||[]).map(r=>row(r.reason,localTime(r.at),node('strong','num',(r.delta>0?'+':'')+r.delta))),'暂无积分变化')}
// meide-family-checkin-feedback-v1
// Only the authenticated family's own dashboard is read, while its member-code dialog is open.
function openMemberCodeWithFeedback(c){
  const baseline=new Set((data.children?.find(x=>x.memberId===c.memberId)?.activities||[]).map(a=>String(a.eventId||a.id||'')).filter(Boolean));
  const openedToken=token, statusLine=hint('等待工作人员确认签到…');
  statusLine.setAttribute('role','status');statusLine.setAttribute('aria-live','polite');
  sheet('会员码',codeCard(c.memberCode),statusLine,hint('仅向本场活动工作人员出示。'));
  let active=true, pending=false, next=0;
  function stop(){active=false;clearTimeout(next);document.removeEventListener('visibilitychange',wake);window.removeEventListener('storage',wake)}
  function stillOpen(){return active&&token===openedToken&&!!token&&dialog.open&&$('sheetTitle').textContent==='会员码'&&statusLine.isConnected}
  function queue(ms=2500){clearTimeout(next);if(stillOpen()&&!document.hidden)next=setTimeout(poll,ms)}
  function wake(){if(stillOpen()&&!pending&&!document.hidden)queue(0)}
  async function poll(){
    if(!stillOpen()||pending||document.hidden)return;
    pending=true;
    try {
      const fresh=await work('dashboard');
      if(!stillOpen())return;
      const own=fresh?.children?.find(x=>x.memberId===c.memberId);
      if(!own){statusLine.textContent='当前无法核对签到，请确认网络或刷新。';return}
      const incoming=(own.activities||[]).filter(a=>{const key=String(a.eventId||a.id||'');return !!key&&!baseline.has(key)});
      if(incoming.length){
        const latest=incoming[0];
        data=fresh;stop();home();
        const title=latest.title||'本场活动';
        const subtitle=[latest.date,latest.group?'分组：'+latest.group:''].filter(Boolean).join(' · ');
        const badge=node('div','family-status-note',sub('✓ 签到成功'),text(title),subtitle?hint(subtitle):null,hint('到场记录已同步到孩子的成长档案。'));
        badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');
        sheet('签到成功',badge,button('完成',dismiss));
        return;
      }
      statusLine.textContent='等待工作人员确认签到…';
    } catch(e){if(stillOpen())statusLine.textContent='连接暂时不稳定，正在等待同步…'}
    finally{pending=false;if(stillOpen())queue()}
  }
  stopMedia=stop;
  document.addEventListener('visibilitychange',wake);
  window.addEventListener('storage',wake);
  queue(2500);
}

function codeCard(code){
  if(!code)throw new UserError('暂未生成会员码，请联系管理员。');
  const qr=qrcode(0,'M');qr.addData(code);qr.make();
  const img=node('img');img.alt='现场核验二维码';img.src=qr.createDataURL(6,24);
  return box('stack qr',img,text(code),button('复制编号',async()=>{try{await navigator.clipboard.writeText(code);notice('编号已复制',true)}catch{throw new UserError('请长按编号复制。')}}));
}
function linkRecord(c){
  const code=input('text','',{required:true,maxLength:64,autocapitalize:'characters',autocomplete:'off',spellcheck:false,placeholder:'粘贴以 T- 开头的编号'});
  const claims=(data.links||[]).filter(l=>l.memberId===c.memberId);
  sheet('关联临时登记',text('现场没用会员码签到？请粘贴志愿者给你的临时编号。'),
    hint('当前孩子：'+c.name+'。工作人员核验通过后，活动记录会出现在这个孩子的档案中。'),
    form(()=>{
      const normalized=code.value.normalize('NFKC').replace(/\s+/g,'').toUpperCase();
      if(!/^T-[0-9A-F]{32}$/.test(normalized))throw new UserError('请粘贴完整的临时编号。');
      return update('link',{memberId:c.memberId,code:normalized},'已提交，核对后会补上这场活动记录');
    },field('临时编号',code),submit('提交给工作人员')),
    claims.length?compact(sub('申请进度'),list(claims.map(l=>row(l.title,l.temporaryName,status(l.status))))):null);
}
function radar(reports){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  function shape(tag,attrs){const s=document.createElementNS(svg.namespaceURI,tag);for(const k in attrs)s.setAttribute(k,attrs[k]);svg.append(s);return s}
  svg.setAttribute('viewBox','0 0 300 244');svg.setAttribute('class','radar');svg.setAttribute('aria-hidden','true');
  const scores=ratingDimensions.map(([k])=>reports.reduce((a,r)=>a+Number(r.scores?.[k]||0),50));
  const scale=Math.max(100,Math.ceil(Math.max(...scores)/50)*50);
  const xy=(i,r)=>[150+r*Math.sin(i*Math.PI/3),122-r*Math.cos(i*Math.PI/3)];
  const polygon=(values,attrs)=>shape('polygon',{points:values.map((v,i)=>xy(i,v*91/scale).join(',')).join(' '),...attrs});
  for(let i=1;i<5;i++)polygon(scores.map(()=>scale*i/4),{fill:'none',stroke:'#cdded7'});
  polygon(scores,{fill:'#dff695','fill-opacity':.84,stroke:'#669135','stroke-width':2});
  ratingDimensions.forEach(([,label],i)=>{const [x,y]=xy(i,116);shape('text',{x,y:y+4,'font-size':12,'text-anchor':'middle',fill:'#245346'}).textContent=label});
  return {svg,scores};
}
function growth(c,reports,scores){
  sheet(c.name+'的成长画像',radar(reports).svg,hint('这里记录孩子在活动中的表现变化，不用于排名。'),
    ...ratingDimensions.map(([k,label,help],i)=>row(label,help,compact(node('strong','num',scores[i]),hint('最新 +'+(reports[0]?.scores?.[k]||0))))));
}
function reportView(r){
  sheet(r.title,hint(r.date),r.summary?compact(sub('活动回顾'),text(r.summary)):null,h('活动观察'),text(r.comment),list(ratingDimensions.map(([k,l])=>row(l,'',r.scores?.[k]?'+'+r.scores[k]:'未观察'))),
    r.advice?compact(sub('成长建议'),text(r.advice)):null);
}
function parentActivities(c,d){
  const acts=d?.activities||[];
  if(!acts.length){
    sheet('活动与照片',box('stack family-status-note',sub('还没有活动记录'),hint('孩子参加活动后，可以在这里回看。')));
    return;
  }
  sheet('活动与照片',list(acts.map(a=>{
    const photos=(a.photos||[]).filter(p=>['approved','normal','select'].includes(p.status));
    const ask=a.consent?'撤回后，你将看不到这场活动的照片。确定撤回？':'允许工作人员拍摄并在家庭账号里展示这场活动中孩子的照片？你可以随时撤回。';
    return box('stack tray',box('panel-toolbar',compact(sub(a.title),hint([a.date,[a.startTime,a.endTime].filter(Boolean).join('–'),a.venue].filter(Boolean).join(' · '))),
      button(a.consent?'撤回照片授权':'允许接收本场照片',()=>{if(confirm(ask))return update('consent',{eventId:a.eventId,memberId:c.memberId,consent:!a.consent},a.consent?'已撤回照片授权':'已允许接收本场照片')},'sub')),
      photos.length?box('two',photos.map((p,i)=>button('查看照片 '+(i+1),()=>viewPhoto(p,()=>parentActivities(c,d))))):
        hint(a.consent?'照片准备好后会在这里显示。':'你可以选择是否接收本场活动的照片。'));
  })));
}
function redeem(c,d){
  const pending=(d.requests||[]).some(r=>r.status==='pending'||r.status==='completed');
  const b=button('申请预约',()=>{if(confirm('为'+c.name+'预约首次一对一咨询，使用 20 积分？'))return update('redeem',{memberId:c.memberId},'已提交预约')},'');
  b.disabled=pending||d.balance<20;
  sheet('公益积分兑换',h('首次一对一咨询'),text('20 积分 · 可用 '+d.balance+' 积分'),hint(pending?'您已提交过预约。':d.balance<20?'积分不足，参与活动后再来看看。':'自愿预约，取消后退回积分。'),b,
    list((d.requests||[]).map(r=>row(status(r.status),localTime(r.at),r.status==='pending'?button('取消预约',()=>{if(confirm('确认取消这次预约？'))return update('resolve',{requestId:r.id,status:'cancelled'})}):null)),'暂无预约'));
}
// meide-yaya-default-avatar-v1: original mascot art from the approved YaYa avatar pack.
function yayaDefaultAvatar(){
  const img=node('img','family-yaya-avatar');
  img.src='data:image/webp;base64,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';
  img.alt='芽芽默认头像';
  img.width=68;img.height=68;
  Object.assign(img.style,{display:'block',flex:'0 0 auto',width:'clamp(48px,7vw,68px)',height:'clamp(48px,7vw,68px)',borderRadius:'50%',objectFit:'contain',background:'#fff8e5',border:'2px solid #fff'});
  return img;
}

function home(){
  if(!family.children[selected])selected=0;
  const c=family.children[selected],d=data.children?.find(x=>x.memberId===c.memberId);
  const reports=(d?.reports||[]).filter(r=>r.published===true).map(r=>({...r,summary:d.activities?.find(a=>a.eventId===r.eventId)?.summary})).sort((a,b)=>b.date.localeCompare(a.date));
  const latest=reports[0], chart=latest?radar(reports):null;
  const childSwitch=family.children.length>1?select(family.children.map((child,i)=>[String(i),child.name]),String(selected),null):null;
  if(childSwitch)childSwitch.onchange=()=>{
    if(working){childSwitch.value=String(selected);return}
    const i=Number(childSwitch.value);if(!family.children[i])return;
    selected=i;home();app.querySelector('[aria-label="切换孩子"]')?.focus({preventScroll:true});
  };

  const head=box('family-header',title('我的成长空间'),
    box('family-choice inline',childSwitch?field('切换孩子',childSwitch):null,
      familyAction('家庭档案','family',()=>editor(false),'family-outline')));
  const identity=box('family-band',
    box('family-name',yayaDefaultAvatar(),h(c.name),hint([c.age!=null?c.age+' 岁':null,c.grade].filter(Boolean).join(' · '))),
    box('family-primary-actions',familyAction('会员码','code',()=>openMemberCodeWithFeedback(c)),
      familyAction('关联临时登记','arrow',()=>linkRecord(c),'link')));
  const points=box('family-block family-balance',
    familyLabel('公益积分','seed'),
    d?box('family-amount',node('strong','big',d.balance),hint('累计获得 '+d.lifetime+' 分')):hint('未能读取积分'),
    d?box('family-transactions',button('明细',()=>sheet('积分明细',ledger(d.ledger)),'link'),button('兑换',()=>redeem(c,d),'link')):null);
  const portrait=box('family-block family-portrait',
    familyLabel('成长画像','star'),chart?chart.svg:hint('第一份报告发布后，就能看到孩子在活动中的表现。'),
    chart?familyAction('查看六维详情','arrow',()=>growth(c,reports,chart.scores),'link'):null);
  const history=box('family-block family-history',
    box('family-log',familyLabel('成长记录','book'),
      box('family-log-actions',familyAction('活动与照片','photo',()=>parentActivities(c,d)),
        latest?familyAction('阅读报告','read',()=>reportView(latest),'family-outline'):null,
        latest?familyAction('历次报告','clock',()=>sheet('历次报告',list(reports.map(r=>button(compact(sub(r.title),hint(r.date)),()=>reportView(r),'rowbutton')))),'link'):null)),
    latest?box('family-latest',hint(latest.date),sub(latest.title),text(latest.comment)):hint('参加活动后，可在这里查看老师发布的成长报告。'));
  app.replaceChildren(box('family-overview enter',head,identity,points,portrait,history));
}
const familyGlyphs={
  family:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20q.5-6 7-6t7 6M17 5q5 3 0 6m1 3q3.5 1 3.5 5',
  code:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h3v3h4m-7 1v3h3m4-7v.1m0 6.9v.1',
  arrow:'M4 12h16m-7-7 7 7-7 7',
  seed:'M12 21v-7Q2 14 2 4Q12 4 12 14Q12 4 22 4Q22 14 12 14Z',
  star:'M12 2.4l3 6 6.7 1-4.9 4.7 1.2 6.7-6-3.2-6 3.2 1.2-6.7-4.9-4.7 6.7-1Z',
  book:'M5 3h14v18H5ZM9 8h6m-6 4h6m-6 4h3',
  read:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l4 2',
  photo:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm-2 13 5-5 4 4 4-5 5 5M16 8h.1'
};
function familyIcon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const shape=document.createElementNS(svg.namespaceURI,'path');
  shape.setAttribute('d',familyGlyphs[name]);svg.append(shape);
  svg.setAttribute('aria-hidden','true');svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('class','family-icon family-icon-'+name);
  return svg;
}
function familyAction(label,icon,run,cls=''){
  const b=button(label,run,cls);
  if(icon==='arrow')b.append(familyIcon(icon));else b.prepend(familyIcon(icon));
  return b;
}
function familyLabel(label,icon){const el=h(label);el.prepend(familyIcon(icon));return el}
