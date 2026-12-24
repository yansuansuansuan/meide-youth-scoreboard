from pathlib import Path
import re
for p in [Path('demo/member/start.html'), Path('demo/member-admin/start.html'), Path('demo/volunteer/start.html')]:
    s=p.read_text(encoding='utf-8')
    start=s.index('function parentActivities(c,d){')
    end=s.index('function redeem(c,d){',start)
    orig=s[start:end]
    assert "允许接收本场照片" in orig and "viewPhoto(p" in orig
    patched="""function parentActivities(c,d){
  const acts=d?.activities||[];
  if(!acts.length){
    sheet('活动与照片',box('stack family-status-note',sub('还没有活动记录'),hint('孩子参加活动后，可以在这里回看。')));
    return;
  }
  sheet('活动与照片',list(acts.map(a=>{
    const photos=(a.photos||[]).filter(p=>['approved','normal','select'].includes(p.status));
    return box('stack tray',box('panel-toolbar',compact(sub(a.title),hint([a.date,[a.startTime,a.endTime].filter(Boolean).join('–'),a.venue].filter(Boolean).join(' · ')))),
      photos.length?box('two',photos.map((p,i)=>button('查看照片 '+(i+1),()=>viewPhoto(p,()=>parentActivities(c,d))))):
        hint('暂无已审核的活动照片。'));
  })));
}
"""
    s=s[:start]+patched+s[end:]
    assert "允许接收本场照片" not in s
    assert "viewPhoto(p" in s and "photo_status" in s
    p.write_text(s,encoding='utf-8')
    print('Patched',p)
