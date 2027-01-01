export const day=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
export const id=()=>globalThis.crypto.randomUUID();
export const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export const validDay=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T12:00:00'))&&day(new Date(s+'T12:00:00'))===s;
export const fmtDay=s=>validDay(s)?s.split('-').reverse().join('/'):'Data a conferir';
export const statusList=['Pendente','Em andamento','Concluída','Com ocorrência'];
export const priorityList=['Alta','Média','Baixa'];
export const initial=()=>({schema:1,profile:{name:'',stretch:'',simple:false,tutorial:false},reports:[],activities:[],flights:[],trips:[]});
export const towerKey=t=>String(t??'').trim().toUpperCase().replace(/\s+/g,'');
export function towerParts(t){const s=towerKey(t);const m=s.match(/^(?:T-?)?(\d+)(?:[\/.-](\d+))?([A-Z]*)$/);return m?[Number(m[1]),Number(m[2]??0),m[3]]:null}
export function compareTowers(a,b){const x=towerParts(a),y=towerParts(b);if(x&&y)return x[0]-y[0]||x[1]-y[1]||x[2].localeCompare(y[2]);if(x)return -1;if(y)return 1;return towerKey(a).localeCompare(towerKey(b),'pt-BR',{numeric:true})}
export function routeOf(state,date){const groups=new Map();for(const a of state.activities.filter(x=>x.date===date&&x.follow)){const k=towerKey(a.tower);if(!groups.has(k))groups.set(k,{tower:a.tower,items:[],order:Infinity});const g=groups.get(k);g.items.push(a);if(Number.isFinite(a.order))g.order=Math.min(g.order,a.order)}
 const arr=[...groups.values()].sort((a,b)=>a.order-b.order||compareTowers(a.tower,b.tower));return arr.map((g,i)=>{const prev=i?towerParts(arr[i-1].tower):null,p=towerParts(g.tower);return {...g,jump:prev&&p&&Math.abs(p[0]-prev[0])>=10?Math.abs(p[0]-prev[0]):null}})}
export function stats(state,date){const a=state.activities.filter(x=>x.date===date),chosen=a.filter(x=>x.follow);return {all:a.length,chosen:chosen.length,done:a.filter(x=>x.status==='Concluída').length,selectedDone:chosen.filter(x=>x.status==='Concluída').length,occ:a.filter(x=>x.status==='Com ocorrência').length,stops:routeOf(state,date).length}}
export function suggestion(name){const s=norm(name);return /concret|fundacao|escavacao|ocorrencia|critico/.test(s)?'Alta':'Média'}
export function validateActivity(a){if(!validDay(a.date)||!String(a.title??'').trim()||!towerKey(a.tower)||!statusList.includes(a.status)||!priorityList.includes(a.priority))throw Error('Confira a data, atividade, torre, prioridade e status.');return a}
export function draftActivity(v){return validateActivity({id:id(),date:v.date,title:String(v.title??'').trim().slice(0,250),tower:towerKey(v.tower).slice(0,45),leader:String(v.leader??'').trim().slice(0,120),group:String(v.group??'').trim().slice(0,100),priority:priorityList.includes(v.priority)?v.priority:suggestion(v.title),status:'Pendente',follow:!!v.follow,notes:String(v.notes??'').slice(0,2000),start:'',end:'',order:null,reportId:v.reportId??null,photos:[]})}
export function sameTask(a,b){return a.date===b.date&&norm(a.title)===norm(b.title)&&towerKey(a.tower)===towerKey(b.tower)&&norm(a.leader)===norm(b.leader)}
export function parseTowerList(s){return [...new Set((String(s??'').match(/\b\d{1,5}\s*\/\s*\d{1,3}[A-Z]?\b/gi)||[]).map(towerKey))]}
export function parseDateFrom(s){const m=String(s).match(/(?:programad[oa]\s*(?:em|para)?\s*[:\-]?\s*)(\d{2})[\/\-](\d{2})[\/\-](\d{4})/i);return m&&validDay(m[3]+'-'+m[2]+'-'+m[1])?m[3]+'-'+m[2]+'-'+m[1]:''}
export function parseTextRows(text,date){
 // Explicit format: torre(s) | atividade | encarregado | grupo. Generic OCR is a draft only.
 const output=[],unparsed=[];
 for(const line of String(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
  const parts=line.split('|').map(x=>x.trim());if(parts.length<2||parts.length>4||!parts[0]||!parts[1]){unparsed.push(line);continue}
  const towers=parts[0].split(/[,;]/).map(towerKey).filter(Boolean);
  if(!towers.length||towers.some(t=>!towerParts(t))){unparsed.push(line);continue}
  for(const tower of towers)output.push({date,tower,title:parts[1],leader:parts[2]??'',group:parts[3]??'',priority:suggestion(parts[1]),notes:'',checked:true});
 }
 return {rows:output,unparsed};
}
export function summarize(state,date){
 const a=state.activities.filter(x=>x.date===date),s=stats(state,date),done=a.filter(x=>x.status==='Concluída'),selected=a.filter(x=>x.follow);
 const lines=['CENTRAL DO PILOTO · Resumo diário',fmtDay(date),'Piloto: '+(state.profile.name||'Não informado'),'Trecho: '+(state.profile.stretch||'Não informado'),'','Programadas: '+s.all+' | Escolhidas: '+s.chosen+' | Concluídas: '+s.done,'Torres com atividade concluída: '+[...new Set(done.map(x=>x.tower))].sort(compareTowers).join(', '),'','Atividades escolhidas:'];
 for(const x of selected)lines.push(x.tower+' — '+x.title+' — '+x.status+(x.notes?' | '+x.notes:'')+(x.photos?.length?' | '+x.photos.length+' foto(s)':''));
 const others=a.filter(x=>!x.follow&&(x.status==='Concluída'||x.status==='Com ocorrência'));if(others.length){lines.push('','Outras atividades registradas:');for(const x of others)lines.push(x.tower+' — '+x.title+' — '+x.status+(x.notes?' | '+x.notes:''))}
 lines.push('','Ocorrências: '+s.occ,'Resumo baseado apenas nos dados registrados pelo piloto.');
 return lines.join('\n');
}
export function csv(state,date){const q=v=>'"'+String(v??'').replace(/^[\s\uFEFF]*[=+@\-]|^[\t\r\n]/,"'$&").replace(/"/g,'""')+'"';const rows=[['Data','Piloto','Trecho','Torre','Atividade','Grupo','Encarregado','Prioridade','Selecionada','Status','Início','Fim','Observação','Fotos','Liberação','Documentos']];for(const x of state.activities.filter(a=>a.date===date))rows.push([date,state.profile.name,state.profile.stretch,x.tower,x.title,x.group,x.leader,x.priority,x.follow?'Sim':'Não',x.status,x.start,x.end,x.notes,x.photos?.length??0,x.release||'A confirmar',x.documents?.length??0]);return '\ufeff'+rows.map(r=>r.map(q).join(';')).join('\r\n')}
export function validateState(s){if(!s||s.schema!==1||!s.profile||!Array.isArray(s.activities)||!Array.isArray(s.reports))throw Error('Dados incompatíveis. Nenhum registro foi alterado.');const ids=new Set();for(const a of s.activities){validateActivity(a);if(typeof a.id!=='string'||ids.has(a.id)||!Array.isArray(a.photos))throw Error('Registro inválido ou duplicado.');ids.add(a.id)}return s}
export function swapStop(state,date,tower,direction){const arr=routeOf(state,date),i=arr.findIndex(g=>towerKey(g.tower)===towerKey(tower)),j=i+direction;if(i<0||j<0||j>=arr.length)return false;[arr[i],arr[j]]=[arr[j],arr[i]];arr.forEach((g,k)=>g.items.forEach(a=>a.order=k));return true}
export async function fingerprint(bytes){const h=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')}
