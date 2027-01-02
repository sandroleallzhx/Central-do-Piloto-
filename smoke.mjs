import fs from 'node:fs';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../publicacao/index.html',import.meta.url),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);const elements=new Map();
class El{
 constructor(id=''){this.id=id;this.hidden=true;this.disabled=false;this.value='';this.textContent='';this.innerHTML='';this.checked=false;this.open=false;this.style={};this.dataset={};this.classList={toggle(){},add(){},remove(){},contains(){return false}};this.attrs=new Map();this.events={};this.elements=[];this.files=[];}
 addEventListener(name,fn){(this.events[name]??=[]).push(fn)}
 async emit(name,event={}){for(const f of this.events[name]??[])await f({preventDefault(){},target:this,...event})}
 querySelector(){return new El('nested')}
 querySelectorAll(){return []}
 matches(s){return s==='input,textarea'&&['name','stretch','rawText','search'].includes(this.id)}
 reset(){}
 replaceChildren(){}
 setAttribute(k,v){this.attrs.set(k,String(v))}
 getAttribute(k){return this.attrs.get(k)||null}
 removeAttribute(k){this.attrs.delete(k)}
 contains(){return false}
 append(){}
 appendChild(){}
 closest(){return null}
 showModal(){this.open=true}
 close(){this.open=false}
 click(){}
 focus(){}
}
for(const id of ids)elements.set(id,new El(id));
const doc={getElementById(id){assert.ok(elements.has(id),'missing element '+id);return elements.get(id)},querySelectorAll(){return []},querySelector(){return new El()},body:new El('body'),documentElement:new El('html'),activeElement:null,addEventListener(){},createElement(){return new El()}};
globalThis.document=doc;globalThis.window=globalThis;globalThis.addEventListener=()=>{};globalThis.scrollTo=()=>{};globalThis.matchMedia=()=>({matches:false});
globalThis.location={origin:'https://test.invalid',pathname:'/alfa/',protocol:'https:'};Object.defineProperty(globalThis,'navigator',{value:{onLine:true,storage:{estimate:async()=>({usage:0,quota:1000000}),persisted:async()=>false}},configurable:true});globalThis.confirm=()=>true;
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
globalThis.setInterval=()=>0;globalThis.setTimeout=()=>0;globalThis.clearTimeout=()=>{};
globalThis.PILOT_CONFIG={url:'',publishableKey:''};
await import('../publicacao/app.mjs');
assert.equal(elements.get('demoIntro').hidden,false);
await elements.get('demoOpen').emit('click');assert.equal(elements.get('workspace').hidden,false,'local entry failed: '+elements.get('accessStatus').textContent);
assert.equal(elements.get('sampleLoad').hidden,false);
await elements.get('sampleLoad').emit('click');
const state=JSON.parse(storage.get('central_piloto_demo_v1'));
assert.equal(state.activities.length,6);
assert.equal(elements.get('statDone').textContent,1);
assert.equal(elements.get('statPending').textContent,5);
assert.equal(elements.get('sampleLoad').hidden,true);
console.log('PASS module startup, local entrance, fictional demo persistence, 6 activities and dashboard counters (DOM mock)');
