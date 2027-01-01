'use strict';
const $=id=>document.getElementById(id);
const number=n=>n.toLocaleString('pt-BR');
const statuses={pending:['Pendente','#fbbf24'],in_progress:['Em andamento','#38bdf8'],completed:['Concluída','#4ade80'],blocked:['Impedida','#f87171']};
const colors=['#fbbf24','#ef7972','#e5d35a','#9de9b7','#c7a6ff','#65b5e5','#38e5e0','#f2a77d','#aec6ec'];
const normalize=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const isTower=f=>f.parts.some(p=>p.type==='Point')&&(/torre/i.test(f.layer)&&!/praca/i.test(normalize(f.layer))||/^\d+\/\d+[a-z]?$/i.test(f.name));
const direct=(n,k)=>Array.from(n.children).find(c=>c.localName===k);
const all=(n,k)=>Array.from(n.getElementsByTagNameNS('*',k));
const text=(n,k)=>direct(n,k)?.textContent.trim()||'';
let db,project=null,records={},layers=new Map(),towerItems=[],selected=null,gps=null,watch=null,gpsMarker=null,gpsCircle=null,pickedMarker=null,baseLayer=null,busy=false;
let storageAvailable=true;
let visibleLabels=new Set();
const map=L.map('map',{preferCanvas:true,zoomControl:false,attributionControl:true,minZoom:2,maxZoom:20}).setView([0,0],3);
map.attributionControl.setPrefix(false); L.control.scale({imperial:false,position:'bottomright'}).addTo(map);
const render=L.canvas({padding:.4,tolerance:7});
const notify=(msg,err=false)=>{$('message').textContent=msg;$('message').classList.toggle('error',err);};
const feedback=(msg,err=false)=>{notify(msg,err);if(err&&matchMedia('(max-width:760px)').matches){$('layout').classList.add('listview');setNav('navTowers');}};
const setNav=id=>['navMap','navTowers','navLayers','navFiles'].forEach(i=>$(i).classList.toggle('active',i===id));
function mapView(){ $('layout').classList.remove('listview');setNav('navMap');requestAnimationFrame(()=>map.invalidateSize()); }
function listView(){ $('layout').classList.add('listview');setNav('navTowers');setTimeout(()=>$('search').focus(),60); }
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open('central-piloto-mapa-v1',1);req.onupgradeneeded=()=>{for(const n of ['projects','records','settings']) req.result.createObjectStore(n);};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function io(store,mode,operation){return new Promise((resolve,reject)=>{if(!db)return reject(Error('Armazenamento indisponível.'));const tx=db.transaction(store,mode);const req=operation(tx.objectStore(store));tx.oncomplete=()=>resolve(req.result);tx.onabort=tx.onerror=()=>reject(tx.error||req.error||Error('Falha ao gravar'));});}
const get=(s,k)=>io(s,'readonly',o=>o.get(k));
const put=(s,k,v)=>io(s,'readwrite',o=>o.put(v,k));
const getAll=s=>io(s,'readonly',o=>o.getAll());
function coords(n){const raw=text(n,'coordinates');return raw.split(/\s+/).filter(Boolean).map(s=>s.split(',').map(Number)).filter(a=>a.length>=2&&Number.isFinite(a[0])&&Number.isFinite(a[1])&&Math.abs(a[0])<=180&&Math.abs(a[1])<=90).map(a=>[a[1],a[0]]);}
function geometry(node){
 const out=[];
 for(const c of node.children){
 if(c.localName==='Point'||c.localName==='LineString'){const a=coords(c);if(a.length>=(c.localName==='Point'?1:2))out.push({type:c.localName,coordinates:c.localName==='Point'?a[0]:a});}
 else if(c.localName==='Polygon'){const outer=direct(direct(c,'outerBoundaryIs')||c,'LinearRing');const rings=outer?[coords(outer)]:[];for(const inner of Array.from(c.children).filter(x=>x.localName==='innerBoundaryIs')){const ring=direct(inner,'LinearRing');if(ring)rings.push(coords(ring));}if(rings[0]?.length>=3)out.push({type:'Polygon',coordinates:rings.filter(r=>r.length>=3)});}
 else if(c.localName==='MultiGeometry')out.push(...geometry(c));
 }
 return out;
}
async function readKMZ(buffer){
 const v=new DataView(buffer),u=new Uint8Array(buffer);
 let end=-1;for(let i=u.length-22;i>=Math.max(0,u.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===u.length){end=i;break;}
 if(end<0)throw Error('KMZ inválido: índice ZIP não encontrado.');
 let pos=v.getUint32(end+16,true),count=v.getUint16(end+10,true),choices=[];
 if(count>10000||pos>u.length)throw Error('KMZ não suportado.');
 for(let i=0;i<count;i++){
 if(pos+46>u.length||v.getUint32(pos,true)!==0x02014b50)throw Error('Índice ZIP inválido.');
 const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),compressed=v.getUint32(pos+20,true),size=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),extra=v.getUint16(pos+30,true),comment=v.getUint16(pos+32,true),offset=v.getUint32(pos+42,true);
 const name=new TextDecoder().decode(u.subarray(pos+46,pos+46+nl));
 if(/\.kml$/i.test(name))choices.push({flags,method,compressed,size,name,offset});
 pos+=46+nl+extra+comment;
 }
 const e=choices.find(x=>x.name.toLowerCase()==='doc.kml')||choices[0];if(!e)throw Error('Nenhum KML encontrado no KMZ.');
 if(e.size>85*1024*1024||e.flags&1)throw Error('KML muito grande ou criptografado.');
 if(e.offset+30>u.length||v.getUint32(e.offset,true)!==0x04034b50)throw Error('Entrada ZIP inválida.');
 const start=e.offset+30+v.getUint16(e.offset+26,true)+v.getUint16(e.offset+28,true);
 if(start+e.compressed>u.length)throw Error('Arquivo ZIP truncado.');
 const content=u.subarray(start,start+e.compressed);
 if(e.method===0)return new TextDecoder().decode(content);
 if(e.method!==8||typeof DecompressionStream==='undefined')throw Error('Descompactação não suportada neste navegador. Use um Chrome/Safari atualizado ou importe KML.');
 const stream=new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();const chunks=[];let size=0;
 try{while(true){const {done,value}=await stream.read();if(done)break;size+=value.byteLength;if(size>85*1024*1024||size>e.size)throw Error('Limite de descompactação excedido.');chunks.push(value);}}finally{await stream.cancel().catch(()=>{});}
 if(size!==e.size)throw Error('Tamanho do KML divergente.');
 return await new Blob(chunks).text();
}
function parseKML(xml){
 if(/<!DOCTYPE/i.test(xml))throw Error('KML com DTD não suportado.');
 let repaired=false;
 if(/\bxsi:/.test(xml)&&!/xmlns:xsi\s*=/.test(xml)){xml=xml.replace(/<kml(?=[\s>])/, '<kml xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"');repaired=true;}
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.querySelector('parsererror')||doc.documentElement.localName!=='kml')throw Error('Estrutura KML inválida.');
 const placemarks=all(doc,'Placemark');if(placemarks.length>50000)throw Error('Limite de 50 mil elementos por mapa.');
 const features=[];const ids=new Set();let omitted=0;
 for(const p of placemarks){
 const parts=geometry(p);if(!parts.length){omitted++;continue;}
 let parent=p.parentElement,layer='Elementos';while(parent){if(parent.localName==='Folder'||parent.localName==='Document'){const n=text(parent,'name');if(n){layer=n;break;}}parent=parent.parentElement;}
 const name=text(p,'name')||'Sem nome';let id=layer+'|'+(p.getAttribute('id')||name)+'|'+name;
 if(ids.has(id))id+='|'+features.length;ids.add(id);features.push({id,name,layer,parts});
 }
 if(!features.length)throw Error('Nenhuma geometria Point, LineString ou Polygon válida encontrada.');
 return {name:text(direct(doc.documentElement,'Document')||doc.documentElement,'name'),features,repaired,omitted};
}
async function digest(buffer){if(globalThis.crypto?.subtle){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');}
 let h=2166136261;for(const b of new Uint8Array(buffer))h=Math.imul(h^b,16777619);return 'local-'+buffer.byteLength+'-'+(h>>>0).toString(16);}
async function importFile(file){
 if(busy||!file)return;busy=true;mapView();$('loading').hidden=false;$('loadingText').textContent='Lendo e validando '+file.name;
 try{
 if(!/\.(kmz|kml)$/i.test(file.name)||file.size>60*1024*1024)throw Error('Selecione um KMZ/KML de até 60 MB.');
 await new Promise(r=>setTimeout(r,30));const buffer=await file.arrayBuffer();const id=await digest(buffer);
 const previous=db?await get('projects',id).catch(()=>null):null;
 const parsed=previous||parseKML(/\.kmz$/i.test(file.name)?await readKMZ(buffer):new TextDecoder().decode(buffer));
 const next={...parsed,id,fileName:file.name};
 $('loadingText').textContent='Organizando as camadas...';await new Promise(r=>setTimeout(r,30));
 let stored=false;if(db){try{await put('projects',id,next);await put('settings','active',id);stored=true;}catch(e){notify('Não foi possível salvar o mapa. Ele ficará apenas nesta sessão.',true);}}
 await activate(next);
 notify((stored?'Mapa salvo neste aparelho. ':'Mapa apenas nesta sessão. ')+number(next.features.length)+' elementos; '+number(towerItems.length)+' torres.'+(next.repaired?' KML corrigido na leitura.':'')+(next.omitted?' '+next.omitted+' elementos sem geometria suportada.':''),!stored);
 }catch(e){feedback(e.message||'Falha na importação.',true);}finally{$('loading').hidden=true;busy=false;$('file').value='';}
}
function status(f){return records[f.id]?.status||'pending';}
function color(f){return isTower(f)?statuses[status(f)]?.[1]||statuses.pending[1]:layers.get(f.layer)?.color||'#7ddef0';}
function style(f,p){const c=color(f);return {renderer:render,color:c,fillColor:c,weight:p.type==='LineString'?2:1.2,opacity:.88,fillOpacity:p.type==='Polygon'?.14:.85,radius:5,interactive:p.type==='Point'};}
function pointOf(f){return f.parts.find(p=>p.type==='Point')?.coordinates||null;}
function boundOf(f){const b=L.latLngBounds([]);for(const p of f.parts){if(p.type==='Point')b.extend(p.coordinates);else if(p.type==='LineString')p.coordinates.forEach(c=>b.extend(c));else p.coordinates.flat().forEach(c=>b.extend(c));}return b;}
function labelTowers(){
 for(const f of visibleLabels){f._marker?.unbindTooltip();}visibleLabels.clear();
 if(map.getZoom()<14)return;const b=map.getBounds();let count=0;for(const f of towerItems){if(count>=90)break;if(!f._marker||!map.hasLayer(layers.get(f.layer).group)||!b.contains(pointOf(f)))continue;const n=document.createElement('span');n.textContent=f.name;f._marker.bindTooltip(n,{permanent:true,direction:'right',offset:[7,0],className:'tower-label'});visibleLabels.add(f);count++;}
}
map.on('moveend zoomend',labelTowers);
function refreshStats(){ $('towerCount').textContent=number(towerItems.length);$('featureCount').textContent=number(project?.features.length||0);$('doneCount').textContent=number(towerItems.filter(f=>status(f)==='completed').length);$('layerCount').textContent=number([...layers.values()].filter(x=>map.hasLayer(x.group)).length);}
async function activate(next){
 closeDetails();for(const f of visibleLabels)f._marker?.unbindTooltip();visibleLabels.clear();for(const l of layers.values())map.removeLayer(l.group);layers.clear();project=next;records=db?await get('records',next.id).catch(()=>({}))||{}:{};towerItems=[];
 const saved=db?await get('settings','layers:'+next.id).catch(()=>null):null;
 for(const f of next.features){if(!layers.has(f.layer)){const key=normalize(f.layer);layers.set(f.layer,{name:f.layer,group:L.featureGroup(),color:colors[layers.size%colors.length],count:0,default:/^torres$|^lt$|acessos - linha/i.test(key)});}
 const l=layers.get(f.layer);l.count++;if(isTower(f))towerItems.push(f);
 for(const p of f.parts){let obj;
 if(p.type==='Point'){obj=L.circleMarker(p.coordinates,style(f,p));obj.on('click',()=>selectFeature(f,false));}
 else if(p.type==='LineString')obj=L.polyline(p.coordinates,style(f,p));
 else obj=L.polygon(p.coordinates,style(f,p));
 l.group.addLayer(obj);
 if(isTower(f)&&p.type==='Point'){f._marker=obj;}
 }}
 for(const l of layers.values())if(saved?saved.includes(l.name):l.default||layers.size===1)l.group.addTo(map);
 if(![...layers.values()].some(l=>map.hasLayer(l.group)))for(const l of layers.values())l.group.addTo(map);
 towerItems.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
 $('fileLabel').textContent=next.fileName;$('empty').hidden=true;refreshStats();results();drawLayerList();fit();updateGPSInfo();
}
function fit(){if(!project)return;const bounds=L.latLngBounds([]);for(const l of layers.values()){const b=l.group.getBounds();if(b.isValid())bounds.extend(b);}if(bounds.isValid()){mapView();setTimeout(()=>map.fitBounds(bounds,{padding:[35,45],maxZoom:16,animate:false}),30);}}
function drawLayerList(){const list=$('layersList');list.replaceChildren();if(!layers.size){list.textContent='Importe uma linha para acessar suas camadas.';return;}for(const l of layers.values()){
 const label=document.createElement('label');label.className='layerrow';const ck=document.createElement('input');ck.type='checkbox';ck.checked=map.hasLayer(l.group);const dot=document.createElement('i');dot.className='dot';dot.style.setProperty('--c',l.color);const name=document.createElement('span');name.textContent=l.name;const c=document.createElement('span');c.className='count';c.textContent=number(l.count);label.append(ck,dot,name,c);list.append(label);
 ck.onchange=()=>{if(ck.checked)l.group.addTo(map);else map.removeLayer(l.group);refreshStats();labelTowers();if(db)put('settings','layers:'+project.id,[...layers.values()].filter(x=>map.hasLayer(x.group)).map(x=>x.name)).catch(()=>notify('Preferência de camadas não salva.',true));};
 }}
function results(){const q=normalize($('search').value).replace(/^torre\s*/,'');const filter=$('statusFilter').value;let found=towerItems.filter(f=>(!q||normalize(f.name).includes(q))&&(!filter||status(f)===filter));if(q)found.sort((a,b)=>(normalize(b.name)===q)-(normalize(a.name)===q));$('resultInfo').textContent=number(found.length)+' torres'+(found.length>80?' · primeiras 80':'');const box=$('results');box.replaceChildren();for(const f of found.slice(0,80)){const b=document.createElement('button');b.className='result';const d=document.createElement('i');d.className='dot';d.style.setProperty('--c',color(f));const n=document.createElement('span');n.textContent=f.name;const s=document.createElement('span');s.textContent=statuses[status(f)][0];b.append(d,n,s);b.onclick=()=>selectFeature(f,true);box.append(b);}}
function selectFeature(f,zoom=true){mapView();selected=f;const p=pointOf(f);if(!p)return;const l=layers.get(f.layer);if(!map.hasLayer(l.group)){l.group.addTo(map);drawLayerList();refreshStats();}
 if(pickedMarker)map.removeLayer(pickedMarker);pickedMarker=L.circleMarker(p,{renderer:render,radius:13,color:'#fff',weight:2,fill:false,interactive:false}).addTo(map);pickedMarker.bringToFront();
 if(zoom)setTimeout(()=>map.setView(p,Math.max(15,map.getZoom()),{animate:false}),40);
 $('details').hidden=false;$('detailLayer').textContent=f.layer;$('detailName').textContent=(isTower(f)?'Torre ':'')+f.name;$('coords').textContent=p.map(x=>x.toFixed(6)).join(', ');$('towerFields').hidden=!isTower(f);$('towerStatus').value=status(f);$('note').value=records[f.id]?.note||'';$('detailNotice').textContent='';$('navigate').href='https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(p.join(','));updateDistance();
}
function closeDetails(){selected=null;$('details').hidden=true;if(pickedMarker){map.removeLayer(pickedMarker);pickedMarker=null;}}
function hav(a,b){const r=Math.PI/180,dlat=(b[0]-a[0])*r,dlon=(b[1]-a[1])*r;const h=Math.sin(dlat/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dlon/2)**2;return 6371008.8*2*Math.asin(Math.min(1,Math.sqrt(h)));}
function updateDistance(){const p=selected&&pointOf(selected);$('distance').textContent=p&&gps?'Distância em linha reta: '+(hav(gps,p)/1000).toFixed(2)+' km · não é rota viária':'Ative o GPS para estimar distância em linha reta.';}
async function saveNote(){if(!selected||!isTower(selected))return;const item=selected,id=project.id;const value={status:$('towerStatus').value,note:$('note').value.trim(),updatedAt:new Date().toISOString()};const next={...records,[item.id]:value};$('saveNote').disabled=true;try{if(!db)throw Error('Armazenamento local indisponível.');await put('records',id,next);if(project.id!==id)return;records=next;item._marker?.setStyle({color:color(item),fillColor:color(item)});refreshStats();results();$('detailNotice').textContent='Registro salvo neste aparelho.';}catch(e){$('detailNotice').textContent='Não foi possível salvar. '+e.message;}finally{$('saveNote').disabled=false;}}
function updateGPSInfo(){ $('nearestBtn').disabled=!gps||!towerItems.length;}
function stopGPS(){if(watch!==null)navigator.geolocation.clearWatch(watch);watch=null;gps=null;if(gpsMarker)map.removeLayer(gpsMarker);if(gpsCircle)map.removeLayer(gpsCircle);gpsMarker=gpsCircle=null;$('gpsBtn').textContent='◎ Ativar GPS';$('mapGps').classList.remove('active');$('gpsInfo').textContent='GPS desativado';updateGPSInfo();updateDistance();}
function toggleGPS(){if(watch!==null){stopGPS();return;}if(!navigator.geolocation||!window.isSecureContext){feedback('GPS exige navegador compatível e contexto seguro (HTTPS ou localhost).',true);return;}
 $('gpsBtn').textContent='◎ Desativar GPS';$('mapGps').classList.add('active');$('gpsInfo').textContent='Aguardando localização...';notify('Aguardando permissão do GPS.');let first=true;
 watch=navigator.geolocation.watchPosition(p=>{gps=[p.coords.latitude,p.coords.longitude];const acc=p.coords.accuracy;if(!gpsMarker){gpsMarker=L.circleMarker(gps,{renderer:render,color:'#fff',fillColor:'#38bdf8',fillOpacity:1,radius:7,weight:2,interactive:false}).addTo(map);gpsCircle=L.circle(gps,{renderer:render,radius:acc,color:'#38bdf8',fillOpacity:.12,interactive:false}).addTo(map);gpsMarker.bringToFront();}else{gpsMarker.setLatLng(gps);gpsCircle.setLatLng(gps).setRadius(acc);} $('gpsInfo').textContent='GPS ativo · precisão aproximada '+Math.round(acc)+' m';notify('GPS ativo · precisão aproximada '+Math.round(acc)+' m');updateGPSInfo();updateDistance();if(first){first=false;mapView();setTimeout(()=>map.setView(gps,15),40);}},e=>{stopGPS();feedback('GPS indisponível: '+(e.code===1?'permissão negada.':e.code===2?'sem localização.':'tempo esgotado.'),true);},{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
}
function nearest(){if(!gps||!towerItems.length)return;let best=null,d=Infinity;for(const f of towerItems){const dist=hav(gps,pointOf(f));if(dist<d){best=f;d=dist;}}if(best)selectFeature(best);}
function setBase(){if(baseLayer){map.removeLayer(baseLayer);baseLayer=null;}if($('base').value==='osm'){baseLayer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:20,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',noWrap:true});baseLayer.on('tileerror',()=>{$('mapMode').textContent='Ruas indisponíveis · dados locais ativos';});baseLayer.addTo(map);$('mapMode').textContent='Ruas online · OpenStreetMap';}else $('mapMode').textContent='Mapa local · sem envio externo';}
async function showProjects(){const box=$('projectList');box.replaceChildren();try{const ps=db?await getAll('projects'):[];if(!ps.length)box.textContent='Nenhum mapa salvo.';for(const p of ps){const b=document.createElement('button');b.textContent=(project?.id===p.id?'✓ ':'')+p.fileName;b.onclick=async()=>{if(busy)return;busy=true;$('projectsDialog').close();$('loading').hidden=false;try{await activate(p);await put('settings','active',p.id);notify('Mapa local carregado.');}catch(e){feedback(e.message,true);}finally{busy=false;$('loading').hidden=true;}};box.append(b);}}catch(e){box.textContent='Não foi possível acessar mapas locais.';}$('projectsDialog').showModal();}
function csvCell(v){let s=String(v??'');if(/^[\s]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';}
function exportCSV(){if(!project){notify('Importe uma linha primeiro.',true);return;}const lines=[['Torre','Status','Observação','Atualizado']];for(const f of towerItems)if(records[f.id])lines.push([f.name,statuses[status(f)][0],records[f.id].note,records[f.id].updatedAt]);const url=URL.createObjectURL(new Blob(['\ufeff'+lines.map(a=>a.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='registros-torres.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
for(const id of ['importBtn','emptyImport','dialogImport'])$(id).onclick=()=>{if($('projectsDialog').open)$('projectsDialog').close();$('file').click();};
$('file').onchange=e=>importFile(e.target.files[0]);$('search').oninput=results;$('statusFilter').onchange=results;
for(const id of ['fitBtn','mapFit'])$(id).onclick=fit;for(const id of ['gpsBtn','mapGps'])$(id).onclick=toggleGPS;
for(const id of ['layerBtn','mapLayers','navLayers'])$(id).onclick=()=>{drawLayerList();$('layersDialog').showModal();};
for(const id of ['projectsBtn','navFiles'])$(id).onclick=showProjects;
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
$('base').onchange=setBase;$('zoomIn').onclick=()=>map.zoomIn();$('zoomOut').onclick=()=>map.zoomOut();$('navMap').onclick=mapView;$('navTowers').onclick=$('mapSearch').onclick=listView;$('closeDetails').onclick=closeDetails;$('saveNote').onclick=saveNote;$('nearestBtn').onclick=nearest;$('exportRecords').onclick=exportCSV;
$('copyCoords').onclick=async()=>{try{await navigator.clipboard.writeText($('coords').textContent);$('detailNotice').textContent='Coordenadas copiadas.';}catch{$('detailNotice').textContent='Selecione e copie as coordenadas acima.';}};
window.addEventListener('resize',()=>map.invalidateSize());window.addEventListener('pagehide',()=>{if(watch!==null)navigator.geolocation.clearWatch(watch);});
(async()=>{try{db=await openDB();const id=await get('settings','active');if(id){const saved=await get('projects',id);if(saved){$('loading').hidden=false;await activate(saved);notify('Mapa recuperado do armazenamento local.');}}}catch(e){storageAvailable=false;notify('Armazenamento local indisponível; use outro navegador ou HTTPS.',true);}finally{$('loading').hidden=true;}})();
