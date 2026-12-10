// UI smoke tests; no network, no CloudBase credentials and no writes to the database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const html = read('cloudbase/admin/index.html');
const source = read('cloudbase/admin/app.js');
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
for (const m of source.matchAll(/\$\("([^"]+)"\)/g)) assert(ids.has(m[1]), 'Missing admin DOM node: '+m[1]);
assert(read('index.html').includes('https://meidewangzhan-d9gwzs9s17998d080-1524367078.tcloudbaseapp.com/admin/'));
assert(!read('index.html').includes('meidejifenbang-d4gk1txdi4a1d2342'));
assert(/\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(read('cloudbase/admin/style.css')));
function element(){return {hidden:false,value:'',textContent:'',innerHTML:'',appendChild(){},prepend(){},addEventListener(){},focus(){}};}
const elements = Object.fromEntries([...ids].map(id=>[id,element()]));
const store = new Map();
let role = 'admin';
const ctx = vm.createContext({
  document:{getElementById:id=>elements[id]??null,querySelectorAll:()=>[],createElement:element},
  sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  GW:'https://example.invalid',PUBLISHABLE_KEY:'test-only',console,
  setTimeout:()=>0,clearTimeout:()=>{},alert:()=>{},
  fetch:async url=>{
    let data;
    if(url.includes('/signin/username'))data={access_token:'fake-token'};
    else if(url.includes('/register_profile'))data={role,name:'Test',uid:'test'};
    else if(url.includes('/md_public_activities'))data=[];
    else if(url.includes('/admin_list_users'))data={users:[]};
    else throw Error('Unexpected mock route: '+url);
    return {status:200,text:async()=>JSON.stringify(data)};
  }
});
const visible=id=>!elements[id].hidden;
async function login(as){
  role=as;elements.loginName.value='test';elements.loginPwd.value='test';
  await elements.btnLogin.onclick();
}
(async()=>{
  vm.runInContext(source,ctx);
  assert(visible('screen-login')); assert(!visible('screen-main'));assert(!visible('screen-pending'));
  await login('admin'); assert(visible('screen-main')); assert(visible('adminCard')); assert(visible('btnNewActivity'));
  elements.btnLogout.onclick();assert(visible('screen-login'));assert(!visible('userbox'));assert(!visible('adminCard'));assert(!store.has('md_token'));
  await login('volunteer');assert(visible('screen-main'));assert(!visible('adminCard'));assert(!visible('btnNewActivity'));
  elements.btnLogout.onclick();await login('pending');assert(visible('screen-pending'));assert(!visible('screen-main'));assert(visible('userbox'));
  assert.equal(vm.runInContext('escapeHtml("<b>")',ctx),'&lt;b&gt;');
  console.log('Admin UI smoke tests passed: entry, login, logout, admin, volunteer, pending, escaping.');
})().catch(e=>{console.error(e);process.exitCode=1;});
