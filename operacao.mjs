import {validDay, towerKey, compareTowers, norm, fmtDay, routeOf} from './core.mjs';
export const releaseStates=['A confirmar','Liberada','Impedida'];
export const mapTower=s=>towerKey(s).replace(/^T-?(?=\d)/,'');
export const safeRelease=a=>releaseStates.includes(a.release)?a.release:'A confirmar';
export function towerAvailability(state,date){
 const groups=new Map();
 for(const a of state.activities.filter(a=>a.date===date)){const key=mapTower(a.tower);if(!groups.has(key))groups.set(key,{tower:key,items:[]});groups.get(key).items.push(a);}
 return [...groups.values()].map(g=>({...g,release:g.items.some(a=>safeRelease(a)==='Impedida')?'Impedida':g.items.every(a=>safeRelease(a)==='Liberada')?'Liberada':'A confirmar',pending:g.items.some(a=>a.status!=='Concluída'),selected:g.items.some(a=>a.follow)})).sort((a,b)=>compareTowers(a.tower,b.tower));
}
export const timeMinutes=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN;
export function validateFlight(f){
 if(!validDay(f.date)||!String(f.tower||'').trim()||!String(f.drone||'').trim())throw Error('Informe data, torre e equipamento.');
 const start=timeMinutes(f.start),end=timeMinutes(f.end);
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)throw Error('O fim deve ser após o início no mesmo dia.');
 return {...f,minutes:end-start};
}
export function validateTrip(t){
 if(!validDay(t.date)||!String(t.vehicle||'').trim()||t.initial===''||t.final==='')throw Error('Informe data, veículo e hodômetros.');
 const start=Number(t.initial),end=Number(t.final);if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<start||end>99999999)throw Error('Hodômetros inválidos: o final deve ser maior ou igual ao inicial.');
 return {...t,initial:start,final:end,km:Math.round((end-start)*100)/100};
}
export function extendedStats(state,date){const flights=(state.flights||[]).filter(f=>f.date===date),trips=(state.trips||[]).filter(t=>t.date===date),towers=towerAvailability(state,date);return {flights:flights.length,minutes:flights.reduce((n,f)=>n+validateFlight(f).minutes,0),km:trips.reduce((n,t)=>n+validateTrip(t).km,0),released:towers.filter(t=>t.release==='Liberada'&&t.pending).length,blocked:towers.filter(t=>t.release==='Impedida').length,unconfirmed:towers.filter(t=>t.release==='A confirmar').length};}
export function assistantAnswer(state,date,query){
 const q=norm(query),s=extendedStats(state,date),towers=towerAvailability(state,date),list=a=>a.map(x=>x.tower).join(', ')||'Nenhuma';
 if(/revisao|encerr|conferencia|auditoria/.test(q)){
  const all=state.activities.filter(a=>a.date===date),missing=all.filter(a=>a.status==='Concluída'&&!a.photos?.length&&!a.documents?.length),old=state.activities.filter(a=>a.date<date&&a.status!=='Concluída'),blocked=all.filter(a=>a.follow&&safeRelease(a)!=='Liberada'),equip=(state.equipment||[]).filter(e=>e.status!=='Disponível'||e.maintenance&&e.maintenance<=date),checks=state.fieldChecks?.[date]||[];
  return ['Revisão do turno — '+fmtDay(date),'Atividades pendentes de dias anteriores: '+old.length,'Rota selecionada sem liberação individual: '+blocked.length,'Concluídas sem evidência anexada: '+missing.length,'Equipamentos indisponíveis ou com manutenção prevista até hoje: '+equip.length,'Itens do checklist marcados: '+checks.length+'/'+fieldChecklist.length,...(missing.length?['Conferir evidências: '+missing.slice(0,8).map(a=>a.tower+' — '+a.title).join('; ')]:[]),'A revisão só usa os registros informados no aplicativo. Confirme condições, permissões e procedimentos de campo.'].join('\n');
 }
 if(/manutenc|equipamento|inventario/.test(q)){const all=state.equipment||[],due=all.filter(e=>e.maintenance&&e.maintenance<=date),unavailable=all.filter(e=>e.status!=='Disponível');return 'Equipamentos: '+all.length+' · indisponíveis/em manutenção: '+unavailable.length+' · manutenção prevista até a data: '+due.length+'.\n'+(due.map(e=>e.name+' — '+fmtDay(e.maintenance)).join('\n')||'Nenhuma data vencida registrada.')+'\nAs datas registradas não substituem a inspeção nem a liberação operacional.';}
 if(/atrasad|anterior|antig/.test(q)){const old=state.activities.filter(a=>a.date<date&&a.status!=='Concluída').sort((a,b)=>a.date.localeCompare(b.date));return 'Atividades pendentes anteriores a '+fmtDay(date)+': '+old.length+'.\n'+(old.slice(0,12).map(a=>fmtDay(a.date)+' · '+a.tower+' — '+a.title).join('\n')||'Nenhuma.')+(old.length>12?'\nExibindo 12 primeiros registros.':'');}
 if(/liberad|disponiv|atend|rota|priorid|proxim/.test(q)){const ready=towers.filter(t=>t.release==='Liberada'&&t.pending);return 'Torres liberadas com pendências ('+ready.length+'): '+list(ready)+'.\nA confirmar: '+list(towers.filter(t=>t.release==='A confirmar'))+'.\nImpedidas: '+list(towers.filter(t=>t.release==='Impedida'))+'.\nSugestão: confira os acessos e a liberação em campo antes de deslocar. A ordem exibida é numérica, não uma rota por distância.'}
 if(/voo|drone|bateria/.test(q))return 'Voos registrados em '+fmtDay(date)+': '+s.flights+' · '+s.minutes+' minutos. '+((state.flights||[]).filter(f=>f.date===date).map(f=>f.tower+' — '+f.drone+' ('+validateFlight(f).minutes+' min)').join('\n')||'Nenhum voo cadastrado.');
 if(/km|quilometr|veiculo|carro/.test(q))return 'Quilometragem registrada em '+fmtDay(date)+': '+s.km.toLocaleString('pt-BR',{maximumFractionDigits:2})+' km. Somente diferenças de hodômetro registradas; não é uma estimativa pelo mapa.';
 if(/foto|evidencia|document/.test(q)){const missing=state.activities.filter(a=>a.date===date&&a.status==='Concluída'&&!a.photos?.length&&!a.documents?.length);return 'Atividades concluídas sem fotos ou documentos: '+(missing.map(a=>a.tower+' — '+a.title).join('\n')||'Nenhuma')+'.';}
 if(/resumo|relatorio|penden|conclu|dia/.test(q)){const all=state.activities.filter(a=>a.date===date),p=all.filter(a=>a.status!=='Concluída');return 'Resumo de '+fmtDay(date)+': '+all.length+' atividades; '+(all.length-p.length)+' concluídas; '+p.length+' pendentes; '+s.released+' torres liberadas com pendências; '+s.flights+' voos; '+s.km.toLocaleString('pt-BR')+' km registrados. Abra Resumo para exportar.';}
 return 'Posso consultar torres liberadas, pendências antigas, voos, quilometragem, evidências, equipamentos e revisão do turno. Use uma dessas perguntas. Não interpreto instruções externas nem altero registros automaticamente.';
}
export function extendedReport(state,date){const s=extendedStats(state,date);const tower=towerAvailability(state,date);return ['LIBERAÇÃO OPERACIONAL (informada pelo piloto)','Liberadas com pendência: '+s.released+' | A confirmar: '+s.unconfirmed+' | Impedidas: '+s.blocked,'Torres liberadas: '+(tower.filter(x=>x.release==='Liberada'&&x.pending).map(x=>x.tower).join(', ')||'Nenhuma'),'','VOOS: '+s.flights+' · '+s.minutes+' min',...(state.flights||[]).filter(f=>f.date===date).map(f=>f.tower+' — '+f.drone+' '+f.start+'–'+f.end+' ('+validateFlight(f).minutes+' min)'+(f.notes?' | '+f.notes:'')),'','VEÍCULO: '+s.km.toLocaleString('pt-BR',{maximumFractionDigits:2})+' km registrados',...(state.trips||[]).filter(t=>t.date===date).map(t=>t.vehicle+' — '+validateTrip(t).km.toLocaleString('pt-BR')+' km'+(t.notes?' | '+t.notes:''))].join('\n');}
export function validateExtensions(s){for(const k of ['flights','trips'])if(s[k]!==undefined&&!Array.isArray(s[k]))throw Error('Registros adicionais inválidos.');for(const f of s.flights||[])validateFlight(f);for(const t of s.trips||[])validateTrip(t);validateFieldExtensions(s);return s;}

export const fieldChecklist=[
 ['program','Programação e liberação conferidas'],
 ['equipment','Equipamentos e baterias conferidos'],
 ['documents','Documentos e permissões conferidos'],
 ['access','Condições de acesso verificadas em campo']
];
export const equipmentTypes=['Drone','Bateria','Controle','Outro'];
export const equipmentStatuses=['Disponível','Em manutenção','Indisponível'];
export function fieldQueue(state,date){
 const availability=new Map(towerAvailability(state,date).map(t=>[t.tower,t]));
 const seen=new Set(),out=[];
 for(const stop of routeOf(state,date)){const tower=mapTower(stop.tower),g=availability.get(tower);if(seen.has(tower)||g?.release!=='Liberada')continue;seen.add(tower);const items=g.items.filter(a=>a.follow&&a.status!=='Concluída');if(items.length)out.push({tower,items});}
 return out;
}
export function validateEquipment(v){
 const e={id:String(v.id||''),name:String(v.name||'').trim(),type:String(v.type||''),status:String(v.status||''),serial:String(v.serial||'').trim(),cycles:v.cycles===''||v.cycles==null?null:Number(v.cycles),maintenance:String(v.maintenance||''),notes:String(v.notes||'').trim()};
 if(!e.id||e.id.length>150||!e.name||e.name.length>100||!equipmentTypes.includes(e.type)||!equipmentStatuses.includes(e.status)||e.serial.length>100||e.notes.length>1000||(e.cycles!==null&&(!Number.isSafeInteger(e.cycles)||e.cycles<0||e.cycles>1000000))||(e.maintenance&&!validDay(e.maintenance)))throw Error('Confira os dados do equipamento.');
 return e;
}
export function validateFieldExtensions(s){
 if(s.equipment!==undefined){if(!Array.isArray(s.equipment)||s.equipment.length>2000)throw Error('Inventário inválido.');const ids=new Set();for(const e of s.equipment){const v=validateEquipment(e);if(ids.has(v.id))throw Error('Equipamento duplicado.');ids.add(v.id);}}
 if(s.fieldChecks!==undefined){if(!s.fieldChecks||typeof s.fieldChecks!=='object'||Array.isArray(s.fieldChecks))throw Error('Checklist inválido.');const keys=new Set(fieldChecklist.map(x=>x[0]));for(const [date,checks] of Object.entries(s.fieldChecks)){if(!validDay(date)||!Array.isArray(checks)||checks.some(x=>!keys.has(x))||new Set(checks).size!==checks.length)throw Error('Checklist inválido.');}}
 return s;
}
export function fieldBriefing(state,date){
 const a=state.activities.filter(a=>a.date===date),x=extendedStats(state,date),missing=a.filter(a=>a.status==='Concluída'&&!a.photos?.length&&!a.documents?.length).length,queued=fieldQueue(state,date),due=(state.equipment||[]).filter(e=>e.maintenance&&e.maintenance<=date).length;
 return {total:a.length,ready:queued.length,unconfirmed:x.unconfirmed,blocked:x.blocked,missing,due,checks:(state.fieldChecks?.[date]||[]).length};
}
