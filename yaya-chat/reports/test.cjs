const fs=require('fs'),vm=require('vm'),assert=require('assert');
const s=fs.readFileSync(process.argv[2], 'utf8');
const a=s.indexOf('function growth(c,reports,scores){'),b=s.indexOf('function parentActivities(c,d){',a);
let rendered;function el(tag,cls,...children){return {tag,cls,children:children.flat().filter(Boolean),attrs:{},append(...x){this.children.push(...x)},setAttribute(k,v){this.attrs[k]=v},set textContent(x){this.children=[x]}}}
const dims=[['participation','参与主动性',''],['responsibility','责任意识',''],['cooperation','团队协作',''],['communication','沟通表达',''],['innovation','创新实践',''],['emotion','情绪管理','']];
const ctx={ratingDimensions:dims,document:{createElementNS:(ns,tag)=>{const n=el(tag,'');n.namespaceURI=ns;return n}},node:el,box:(cls,...c)=>el('div',cls,...c),sub:t=>el('h3','',t),hint:t=>el('p','',t),text:t=>el('p','',t),sheet:(t,...nodes)=>{rendered=el('sheet','',t,...nodes)}};
vm.createContext(ctx);vm.runInContext(s.slice(a,b),ctx);
const combined=ctx.composeEventSummary('帮助社区长者','手工制作礼物');
assert.deepEqual(JSON.parse(JSON.stringify(ctx.splitEventSummary(combined))),{purpose:'帮助社区长者',content:'手工制作礼物'});
const flat=n=>typeof n==='string'?n:[n.tag,n.cls,n.attrs?.class,...n.children.map(flat)].flat().join(' ');
ctx.reportView({title:'公益活动',date:'2026-12-24',summary:combined,scores:{participation:3,responsibility:1,cooperation:5},comment:'主动帮助同伴',advice:'继续练习'});
const str=flat(rendered);for(const x of ['活动目的','帮助社区长者','活动内容','手工制作礼物','六维成长','event-radar','+3','+1','+5','未观察','主动帮助同伴'])assert(str.includes(x),x);
assert(!str.includes('不用于排名'));assert(s.includes('!e.closed&&c.consent?form'));assert(s.includes("button('活动照片 · '+(c.photos||[]).length"));
ctx.reportView({title:'旧活动',summary:'既有活动简介',scores:{participation:2},comment:'具体观察'});const legacy=flat(rendered);assert(legacy.includes('既有活动简介'));assert(!legacy.includes('活动目的'));assert(legacy.includes('+2'));
console.log('PASS: shared factual purpose/content, event-only scores & six-axis view, personal story, legacy summary preserved without fabrication; upload authorization retained.');
