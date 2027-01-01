const fs=require('fs'),vm=require('vm'),assert=require('assert');
const {xml2js}=require('xml-js');
class Element {
 constructor(node){this.localName=(node.name||'').split(':').pop();this.attributes=node.attributes||{};this.children=(node.elements||[]).filter(n=>n.type==='element').map(n=>new Element(n));this.children.forEach(c=>c.parentElement=this);this.textContent=(node.elements||[]).filter(n=>n.type==='text'||n.type==='cdata').map(n=>n.text??n.cdata).join('');}
 getElementsByTagNameNS(_,k){return this.children.flatMap(c=>[...(c.localName===k?[c]:[]),...c.getElementsByTagNameNS(_,k)]);}
 getAttribute(k){return this.attributes[k]??null;}
}
class DOMParser {parseFromString(xml){const data=xml2js(xml,{compact:false,ignoreComment:true,ignoreDeclaration:true});const root=new Element(data.elements.find(n=>n.type==='element'));return {documentElement:root,querySelector:()=>null,getElementsByTagNameNS:(_,k)=>root.getElementsByTagNameNS(_,k)};}}
const src=fs.readFileSync('src/mapa.js','utf8');
let context={DOMParser,Blob,TextDecoder,DecompressionStream,ArrayBuffer,DataView,Uint8Array,console,Math,Number,Set,Error};
vm.createContext(context);
const start=src.indexOf('async function readKMZ'),end=src.indexOf('async function digest');
const helpers=src.slice(src.indexOf('const normalize='),src.indexOf('let db,'));
const coords=src.slice(src.indexOf('function coords('),src.indexOf('async function readKMZ'));
vm.runInContext(helpers+coords+src.slice(start,end)+';globalThis.api={readKMZ,parseKML,isTower};',context);
(async()=>{const file=process.argv[2];const raw=fs.readFileSync(file);const xml=await context.api.readKMZ(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));assert.equal(Buffer.byteLength(xml),27679376);
const result=context.api.parseKML(xml);assert.equal(result.features.length,7498);assert.equal(result.features.filter(context.api.isTower).length,1030);assert.equal(result.repaired,true);assert.equal(result.omitted,0);
const layers=Object.create(null);for(const f of result.features)layers[f.layer]=(layers[f.layer]||0)+1;assert.equal(Object.keys(layers).length,9);assert.equal(layers.Torres,1030);
const t=result.features.find(f=>f.layer==='Torres'&&f.name==='6/1A');assert(t&&t.parts[0].type==='Point');assert.equal(t.parts[0].coordinates.length,2);
assert.throws(()=>context.api.parseKML('<kml/>'),/Nenhuma/);
await assert.rejects(context.api.readKMZ(new ArrayBuffer(25)),/ZIP/);
console.log('PASSOU: descompactação real, 7.498 elementos, 1.030 torres, 9 camadas, torre 6/1A, reparo xsi, KML vazio e KMZ inválido. DOM adaptado para Node; não é teste de interface.');console.log(layers);})();
