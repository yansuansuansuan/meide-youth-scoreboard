const fs=require('fs'),vm=require('vm'),assert=require('assert');
const s=fs.readFileSync(process.argv[2],'utf8');
const a=s.indexOf('function parentActivities(c,d){'),b=s.indexOf('function redeem(c,d){',a);
let rendered;
function el(tag,cls,...children){return {tag,cls,children:children.flat().filter(Boolean),setAttribute(){},isConnected:true,removeAttribute(){},classList:{add(){}}}}
let calls=[],imgs=[]; const ctx={node:el,box:(cls,...c)=>el('div',cls,...c),compact:(...c)=>el('div','',...c),sub:t=>el('h3','',t),hint:t=>el('p','',t),button:(t,fn,cls)=>({...el('button',cls,t),fn}),list:c=>el('div','',...c),sheet:(t,...nodes)=>{rendered=el('sheet','',t,...nodes)},work:(...args)=>{calls.push(args);return Promise.resolve({data:'data:image/jpeg;base64,AA=='})},dialog:{},token:'parent-token',stopMedia:()=>{},window:{}};
ctx.window.IntersectionObserver=true;
ctx.IntersectionObserver=class{constructor(cb){this.cb=cb}observe(e){imgs.push(e)}unobserve(){}disconnect(){}};
vm.createContext(ctx);vm.runInContext(s.slice(a,b),ctx);
const c={memberId:'synthetic-child-1'},d={activities:[{title:'已参加活动',date:'2026-12-24',consent:false,photos:[{status:'approved',id:'photo-a'},{status:'pending',id:'photo-b'},{status:'rejected',id:'photo-c'}]}]};
ctx.parentActivities(c,d);function flatten(n){return typeof n==='string'?n:[n.tag,n.cls,...n.children.map(flatten)].flat().join(' ')}
const txt=flatten(rendered);
assert(txt.includes('活动与照片'));assert(txt.includes('family-album-tile'));assert(txt.includes('查看照片 1'));assert(!txt.includes('允许接收'));assert(!txt.includes('查看照片 2'));assert.equal(imgs.length,1);
assert.equal(calls.length,0);ctx.photoPrivacy(c,d);assert(flatten(rendered).includes('活动拍摄授权'));assert(flatten(rendered).includes('未授权拍摄'));assert.equal(calls.length,0);
console.log('PASS: visible approved own-photo tile, no receipt consent dialog; pending/rejected filtered; privacy control separate; no auto authorization.');
