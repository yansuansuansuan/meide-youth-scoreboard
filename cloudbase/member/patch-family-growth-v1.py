import re,sys,pathlib,subprocess
src,dst=sys.argv[1:3];s=pathlib.Path(src).read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a));s=s.replace(a,b,1)
assert 'MEIDE_FAMILY_GROWTH_V1' not in s
a=s.index('function growth(c,reports,scores){');b=s.index('\n}',a)+2
s=s[:a]+"""// MEIDE_FAMILY_GROWTH_V1 — real published observations, not comparison against other children.
function growthExperiences(reports){
 const byActivity=new Map();
 for(const r of reports){const key=r.eventId||r.id||r.date+'|'+r.title;if(!byActivity.has(key))byActivity.set(key,r);}
 const rows=[...byActivity.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 return {rows,dimensions:ratingDimensions.map(([key,label,help])=>({key,label,help,total:rows.reduce((t,r)=>t+(Number.isInteger(r.scores?.[key])?r.scores[key]:0),0),latest:rows[0]?.scores?.[key]??null,observations:rows.filter(r=>Number.isInteger(r.scores?.[key])).map(r=>({date:r.date,title:r.title,value:r.scores[key]}))}))};
}
function growthValues(reports){
 const ex=growthExperiences(reports);
 return box('family-dimensions',...ex.dimensions.map(d=>box('family-dimension',hint(d.label),node('strong','',50+d.total),hint(d.latest==null?'未观察':'+'+d.latest))));
}
function growth(c,reports,scores){
 const ex=growthExperiences(reports),listBox=stack(),pick=select(ex.dimensions.map(d=>[d.key,d.label]),ex.dimensions[0].key,null);
 function draw(){
  const d=ex.dimensions.find(x=>x.key===pick.value);
  const observations=[...d.observations].reverse();
  const distinct=new Map(observations.map(o=>[o.date,o]));
  const time=[...distinct.values()];
  const trend=time.length>1?'首次 '+time[0].value+' → 最近 '+time.at(-1).value:'积累两次不同日期的观察后，可查看变化。';
  listBox.replaceChildren(hint(trend),...observations.map(o=>box('growth-trend-row',compact(sub(o.title),hint(o.date)),box('growth-trend-bar',Object.assign(node('span'),{style:'width:'+(o.value*20)+'%'})),node('strong','num',String(o.value))))); 
 }
 pick.onchange=draw;draw();
 const total=ex.dimensions.reduce((a,d)=>a+d.total,0),latest=ex.dimensions.reduce((a,d)=>a+(d.latest??0),0);
 sheet(c.name+'的成长画像',radar(ex.rows).svg,hint('累积经验 '+total+' · 最新经验 +'+latest+' · '+(ex.rows[0]?.date||'')),
  hint('六维统一起始值50，按实际活动已发布观察逐次累积。'),
  ...ex.dimensions.map(d=>row(d.label,d.help,compact(node('strong','num',50+d.total),hint(d.latest==null?'最新未观察':'最新 +'+d.latest)))),
  h('历次成长观察'),field('查看成长维度',pick),listBox);
}"""+s[b:]
one("familyLabel('成长画像','star'),chart?chart.svg:hint('第一份报告发布后，就能看到孩子在活动中的表现。'),","familyLabel('成长画像','star'),chart?chart.svg:hint('第一份报告发布后，就能看到孩子在活动中的表现。'),chart?growthValues(reports):null,")
one("h(c.name),hint([c.age!=null?c.age+' 岁':null,c.grade].filter(Boolean).join(' · '))","h(c.name),hint([c.age!=null?c.age+' 岁':null,c.grade,c.school].filter(Boolean).join(' · '))")
one('</style>',"""
/* MEIDE_FAMILY_GROWTH_V1 */
.family .family-dimensions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;grid-column:1;grid-row:2;align-self:center}
.family .family-dimension{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:1px 5px;padding:5px 0;border-bottom:1px solid #e1e9e4;min-width:0}
.family .family-dimension .muted{font-size:12px;line-height:1.4;max-width:none;overflow-wrap:anywhere}
.family .family-dimension strong{font-size:16px;color:#245346}
.family .family-dimension .muted:last-child{grid-column:1/-1;color:#52713f}
.growth-trend-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(52px,24%) auto;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #e1e9e4}
.growth-trend-bar{height:8px;background:#e6eee7;border-radius:5px;overflow:hidden}.growth-trend-bar span{display:block;height:100%;background:#7eb052}
@media(max-width:760px){.family .family-portrait:has(.radar){grid-template-rows:auto auto auto auto}.family .family-dimensions{grid-row:3;grid-column:1}.family .family-portrait .link{grid-row:4}}
</style>""") if s.count('</style>')==1 else None
# pages may contain several injected style blocks; insert CSS just before head close if not already applied
if 'family .family-dimensions{display:grid' not in s:
 css="""<style>.family .family-dimensions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;grid-column:1;grid-row:2}.family .family-dimension{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:1px 5px;padding:5px 0;border-bottom:1px solid #e1e9e4;min-width:0}.family .family-dimension .muted{font-size:12px;line-height:1.4;overflow-wrap:anywhere}.family .family-dimension strong{font-size:16px;color:#245346}.family .family-dimension .muted:last-child{grid-column:1/-1;color:#52713f}.growth-trend-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(52px,24%) auto;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #e1e9e4}.growth-trend-bar{height:8px;background:#e6eee7;border-radius:5px;overflow:hidden}.growth-trend-bar span{display:block;height:100%;background:#7eb052}@media(max-width:760px){.family .family-portrait:has(.radar){grid-template-rows:auto auto auto auto}.family .family-dimensions{grid-row:3;grid-column:1}.family .family-portrait .link{grid-row:4}}</style>"""
 one('</head>',css+'</head>')
m=[x for x in re.findall(r'<script(?:\s[^>]*)?>([\s\S]*?)</script>',s,re.I) if 'MEIDE_FAMILY_GROWTH_V1' in x];assert len(m)==1
pathlib.Path('/tmp/family-growth-check.js').write_text(m[0]);subprocess.run(['node','--check','/tmp/family-growth-check.js'],check=True)
pathlib.Path(dst).write_text(s)
