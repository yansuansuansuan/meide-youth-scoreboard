from pathlib import Path
import sys
p=Path(sys.argv[1]);s=p.read_text()
a=s.index('function parentActivities(c,d){');b=s.index('function redeem(c,d){',a)
assert '允许接收本场照片' in s[a:b] and '你可以选择是否接收本场活动的照片。' in s[a:b]
new=r'''function parentActivities(c,d){
  const acts=d?.activities||[];
  if(!acts.length){sheet('活动与照片',box('stack family-status-note',sub('还没有活动记录'),hint('孩子参加活动后，可以在这里回看。')));return;}
  const galleryJobs=[];
  const cards=acts.map(a=>{
    const photos=(a.photos||[]).filter(p=>['approved','normal','select'].includes(p.status));
    const tiles=photos.map((p,i)=>{
      const img=node('img','family-album-thumb');img.alt='活动照片 '+(i+1);img.loading='lazy';img.decoding='async';
      const label=hint('查看照片 '+(i+1));label.className='album-placeholder';
      const buttonEl=button(box('family-album-frame',img,label),()=>viewPhoto(p,()=>parentActivities(c,d)),'family-album-tile');
      buttonEl.setAttribute('aria-label','查看照片 '+(i+1));
      galleryJobs.push({buttonEl,img,label,photo:p});return buttonEl;
    });
    return box('stack tray',compact(sub(a.title),hint([a.date,[a.startTime,a.endTime].filter(Boolean).join('–'),a.venue].filter(Boolean).join(' · '))),
      tiles.length?box('family-album-grid',tiles):hint('暂无已发布照片。'));
  });
  sheet('活动与照片',list(cards));
  // Load only visible photos, no local persistence, same server-side access check as clicking an image.
  const session=token;let stopped=false,active=0,queue=[],observer=null;
  const pump=()=>{while(active<2&&queue.length&&!stopped){const job=queue.shift();if(!job.buttonEl.isConnected||token!==session)continue;active++;
     work('image',{photoId:job.photo.id}).then(result=>{
       if(stopped||token!==session||!job.buttonEl.isConnected)return;
       if(/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(result?.data||'')){job.img.src=result.data;job.buttonEl.classList.add('album-loaded');}
     }).catch(()=>{}).finally(()=>{active--;pump()});
    }};
  if('IntersectionObserver' in window){
    observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){observer.unobserve(e.target);const job=galleryJobs.find(j=>j.buttonEl===e.target);if(job){queue.push(job);pump()}}}),{root:dialog,rootMargin:'100px'});
    galleryJobs.forEach(j=>observer.observe(j.buttonEl));
  }else{queue=galleryJobs.slice(0,4);pump()}
  stopMedia=()=>{stopped=true;queue=[];observer?.disconnect();galleryJobs.forEach(j=>j.img.removeAttribute('src'))};
}
function photoPrivacy(c,d){
  const acts=d?.activities||[];
  sheet('活动拍摄授权',hint('这仅用于是否允许工作人员拍摄并向本人家庭展示孩子的活动照片，不是查看照片的步骤，也不代表同意公开发布。'),
    list(acts.map(a=>box('stack tray',sub(a.title),hint([a.date,a.venue].filter(Boolean).join(' · ')),
      hint(a.consent?'已授权拍摄':'未授权拍摄'),
      button(a.consent?'撤回拍摄授权':'允许本场拍摄',()=>{
        const ask=a.consent?'撤回后，该场照片将停止展示并按现有规则删除。确认撤回？':'是否允许工作人员拍摄本场活动中自己孩子的照片，并仅在本人家庭账号内展示？';
        if(confirm(ask))return update('consent',{eventId:a.eventId,memberId:c.memberId,consent:!a.consent},a.consent?'已撤回拍摄授权':'已授权本场拍摄');
      },'link'))),'暂无活动记录'));
}
'''
s=s[:a]+new+s[b:]
old="app.replaceChildren(box('family-overview enter',head,identity,points,portrait,history));"
assert s.count(old)==1
s=s.replace(old,"app.replaceChildren(box('family-overview enter',head,identity,points,portrait,history,box('family-privacy-note',button('活动拍摄隐私设置',()=>photoPrivacy(c,d),'link'))));")
css='''<style id="family-direct-album-20261224">
.family-album-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:10px;margin-top:7px}
.family-album-tile{padding:0!important;min-height:0;overflow:hidden;border-radius:14px;border:1px solid #e0eae3;background:#f0f5f0!important;text-align:center}
.family-album-frame{position:relative;aspect-ratio:4/3;display:grid;place-items:center;overflow:hidden;width:100%;min-width:0}
.family-album-thumb{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:none}
.album-loaded .family-album-thumb{display:block}.album-loaded .album-placeholder{display:none}
.album-placeholder{padding:6px!important;font-size:13px;margin:0!important}
.family-privacy-note{text-align:center;margin:12px 0 2px}.family-privacy-note button{font-size:13px;color:#728478}
@media(max-width:420px){.family-album-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style>'''
assert '</head>' in s
s=s.replace('</head>',css+'</head>',1)
assert '允许接收本场照片' not in s and '你可以选择是否接收本场活动的照片。' not in s
assert "work('image',{photoId:job.photo.id})" in s
assert "const PORTAL = \"family\";" in s
p.write_text(s)
