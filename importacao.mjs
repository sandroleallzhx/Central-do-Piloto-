import {parseTowerList,parseTextRows,parseDateFrom,suggestion,towerParts,towerKey,validDay} from './core.mjs';
const PDF='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const HEIC='https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
function script(url){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=url;s.onload=ok;s.onerror=()=>no(Error('Biblioteca indisponível. Verifique a internet e tente novamente.'));document.head.append(s)})}
let tessLoad,heicLoad,pdfLoad;
function canvas(w,h){const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c}
export async function imageCanvas(file,max=2000){let source=file;
 async function draw(blob){const url=URL.createObjectURL(blob);try{const im=new Image();await new Promise((ok,no)=>{im.onload=ok;im.onerror=no;im.src=url});const ratio=Math.min(1,max/Math.max(im.naturalWidth,im.naturalHeight)),c=canvas(im.naturalWidth*ratio,im.naturalHeight*ratio),ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0,c.width,c.height);return c}finally{URL.revokeObjectURL(url)}}
 try{return await draw(source)}catch(e){if(!/heic|heif/i.test(file.type+' '+file.name))throw Error('Imagem não reconhecida. Tente JPG ou PNG.');await(heicLoad??=script(HEIC).catch(e=>{heicLoad=null;throw e}));const result=await window.heic2any({blob:file,toType:'image/jpeg',quality:.85});return draw(Array.isArray(result)?result[0]:result)}
}
export async function photoPreview(file){const c=await imageCanvas(file,1440);return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Não foi possível criar miniatura.')),'image/jpeg',.78))}
function lineClusters(ys){const g=[];for(const y of ys){if(g.length&&y-g.at(-1).at(-1)<=2)g.at(-1).push(y);else g.push([y])}return g.map(a=>Math.round(a.reduce((s,y)=>s+y,0)/a.length))}
function tableEdges(c){const x=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data,w=c.width,h=c.height,ys=[];for(let y=0;y<h;y++){let dark=0;for(let i=0;i<w;i+=3){const p=(y*w+i)*4;if(x[p]<110&&x[p+1]<110&&x[p+2]<110)dark++}if(dark/(w/3)>.64)ys.push(y)}return lineClusters(ys)}
function cleanColumn(c,a,b,top=0,bottom=1){const x=Math.round(c.width*a),y=Math.round(c.height*top),w=Math.round(c.width*(b-a)),h=Math.round(c.height*(bottom-top)),out=canvas(w,h),ctx=out.getContext('2d',{willReadFrequently:true});ctx.drawImage(c,x,y,w,h,0,0,w,h);const im=ctx.getImageData(0,0,w,h),px=im.data;for(let j=0;j<h;j++){let dark=0;for(let i=0;i<w;i++){let k=(j*w+i)*4;const v=(px[k]+px[k+1]+px[k+2])/3;if(v<150)dark++;px[k]=px[k+1]=px[k+2]=v}if(dark>w*.65)for(let i=0;i<w;i++){let k=(j*w+i)*4;px[k]=px[k+1]=px[k+2]=255}}ctx.putImageData(im,0,0);const up=canvas(w*1.65,h*1.65);up.getContext('2d').drawImage(out,0,0,up.width,up.height);return {c:up,scale:up.height/h,offset:y}}
function recognizedLines(data,col){let raw=data.lines??[];if(!raw.length&&data.words?.length){raw=[];for(const w of data.words){const y=(w.bbox.y0+w.bbox.y1)/2;let a=raw.find(t=>Math.abs(t.y-y)<9);if(!a){a={y,text:'',bbox:{...w.bbox}};raw.push(a)}a.text+=' '+w.text;a.bbox.y0=Math.min(a.bbox.y0,w.bbox.y0);a.bbox.y1=Math.max(a.bbox.y1,w.bbox.y1)}}
 return raw.filter(x=>x.bbox).map(x=>({text:String(x.text).trim(),y:(x.bbox.y0+x.bbox.y1)/2/col.scale+col.offset,confidence:x.confidence??0}));}
function inRow(lines,y0,y1){return lines.filter(x=>x.y>=y0&&x.y<y1).sort((a,b)=>a.y-b.y).map(x=>x.text).join(' ').trim()}
export function templateRows(program,left,leader,edges,date){
 const rows=[],raw=[];for(let i=0;i<edges.length-1;i++){const y0=edges[i],y1=edges[i+1];if(y1-y0<7)continue;const pr=inRow(program,y0,y1),title=inRow(left,y0,y1),chief=inRow(leader,y0,y1);
 if(!pr||/\b\d{2}\/\d{2}\/\d{4}\b|programad|executad/i.test(pr))continue;
 const towers=parseTowerList(pr);if(!towers.length){if(/\d/.test(pr))raw.push('Programado a conferir: '+pr+' | '+title);continue}
 for(const tower of towers)rows.push({date,tower,title:title||'',leader:chief,group:'',priority:suggestion(title),notes:'OCR do campo programado: '+pr,checked:false});
 }
 return {rows,raw};
}
export function parseNotes(text,date){const rows=[];for(const l of text.split(/\n/)){if(!/^\s*prog\.?\s*[\d/\-]+\s*[-–]/i.test(l))continue;const [prefix,...rest]=l.split(/\s+[-–]\s+/);if(!rest.length)continue;const md=prefix.match(/(\d{2})\/(\d{2})/),noteDay=md&&date?date.slice(0,4)+'-'+md[2]+'-'+md[1]:date;const body=rest.join(' - '),towers=parseTowerList(body),chief=rest.length>1?rest.at(-1):'',title=rest[0].split(':')[0].trim();for(const tower of towers)rows.push({date:validDay(noteDay)?noteDay:date,tower,title,leader:chief,group:'Pontos de atenção',priority:suggestion(title),notes:l,checked:false})}return rows}
async function pdfPages(file){const lib=await(pdfLoad??=import(PDF+'pdf.mjs').catch(e=>{pdfLoad=null;throw e}));lib.GlobalWorkerOptions.workerSrc=PDF+'pdf.worker.mjs';const doc=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false}).promise;if(doc.numPages>12){await doc.destroy();throw Error('Limite desta versão: 12 páginas por arquivo. Divida o PDF.')}return doc}
function textGeometry(page,content,date){const v=page.getViewport({scale:1}),lines=[];for(const item of content.items){if(!item.str?.trim()||!item.transform)continue;const x=item.transform[4]/v.width,y=(v.height-item.transform[5])/v.height;let r=lines.find(l=>Math.abs(l.y-y)<.004);if(!r){r={y,items:[]};lines.push(r)}r.items.push({x,text:item.str})}lines.sort((a,b)=>a.y-b.y);const rows=[],raw=[];for(const l of lines){const cells=l.items.sort((a,b)=>a.x-b.x),pr=cells.filter(t=>t.x>=.69&&t.x<.93).map(t=>t.text).join(' '),title=cells.filter(t=>t.x>=.026&&t.x<.162).map(t=>t.text).join(' '),chief=cells.filter(t=>t.x>=.93).map(t=>t.text).join(' ');raw.push(cells.map(t=>t.text).join(' '));if(/\d{2}\/\d{2}\/\d{4}|programad|executad/i.test(pr))continue;for(const tower of parseTowerList(pr))rows.push({date,tower,title,leader:chief,group:'',priority:suggestion(title),notes:'Texto da coluna programado: '+pr,checked:false})}return {rows,raw:raw.join('\n')}}
export async function importRDPP(file,{model,date,progress=()=>{}}){
 if(!file||file.size>20*1024*1024)throw Error('Escolha um PDF ou imagem de até 20 MB.');
 const isPdf=/\.pdf$/i.test(file.name)||file.type==='application/pdf';let doc=null,worker=null,all=[],raw=[],warn=[],inferred='';
 async function recognize(c,psm='11'){if(!worker){await(tessLoad??=script(TESS).catch(e=>{tessLoad=null;throw e}));worker=await window.Tesseract.createWorker('por',1,{logger:m=>{if(m.status==='recognizing text')progress('Reconhecendo texto… '+Math.round(m.progress*100)+'%')}})}await worker.setParameters({tessedit_pageseg_mode:psm});return (await worker.recognize(c)).data}
 try{if(isPdf)doc=await pdfPages(file);const pages=doc?.numPages??1;
 for(let i=1;i<=pages;i++){progress('Analisando página '+i+' de '+pages+'…');let c,hasText=false;
 if(doc){const page=await doc.getPage(i),content=await page.getTextContent(),text=content.items.map(x=>x.str||'').join(' ');if(text.trim().length>30){hasText=true;const g=textGeometry(page,content,date);raw.push(g.raw);if(model)all.push(...g.rows);inferred ||= parseDateFrom(g.raw);if(!model)all.push(...parseTextRows(g.raw,date).rows);continue}const viewport=page.getViewport({scale:Math.min(2.65,2400/page.getViewport({scale:1}).width)});c=canvas(viewport.width,viewport.height);await page.render({canvasContext:c.getContext('2d'),viewport}).promise}else c=await imageCanvas(file,2400);
 if(!hasText){
  const edges=tableEdges(c);
  if(model&&c.width/c.height>1.15&&edges.length>=8){const columns=[cleanColumn(c,.694,.928),cleanColumn(c,.029,.159),cleanColumn(c,.933,.997)];const outs=[];for(let j=0;j<columns.length;j++){progress('Página '+i+': '+['programação','atividades','encarregados'][j]);const d=await recognize(columns[j].c);outs.push(recognizedLines(d,columns[j]));raw.push(['Programado','Atividade','Encarregado'][j]+':\n'+d.text)}
   const g=templateRows(outs[0],outs[1],outs[2],edges,date);all.push(...g.rows);raw.push(...g.raw);
   if(i===1){const header=cleanColumn(c,.40,.95,0,.23),h=await recognize(header.c);raw.push(h.text);inferred ||= parseDateFrom(h.text)}
   // Last page often contains programmed items outside the table.
   if(i===pages){const lastTable=edges.find((y,j)=>j>6&&edges[j+1]-y>c.height*.08);const top=lastTable?Math.max(0,lastTable/c.height-.015):.25;const note=cleanColumn(c,.002,.997,top,.99);const d=await recognize(note.c,'6');raw.push(d.text);all.push(...parseNotes(d.text,inferred||date))}
  }else{const d=await recognize(c,'6');raw.push(d.text);inferred ||= parseDateFrom(d.text);all.push(...parseTextRows(d.text,date).rows,...parseNotes(d.text,inferred||date));warn.push('Página '+i+': OCR geral; linhas não estruturadas precisam de cadastro/revisão manual.')}
 }
 }
 }finally{if(worker)await worker.terminate().catch(()=>{});if(doc)await doc.destroy().catch(()=>{})}
 // No automatic persistence, all candidates from document are unconfirmed.
 all=all.map(x=>({...x,date:x.group==='Pontos de atenção'?(x.date||inferred||date):(inferred||x.date||date),checked:false}));
 return {rows:all,raw:raw.join('\n\n').slice(0,100000),inferred,warnings:warn};
}
