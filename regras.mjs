// Motor puro e independente de interface, backend e IA.
// Não faz upload, OCR, geolocalização ou gravação automática.
const norm = x => String(x ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
export const isDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+parsed) && parsed.toISOString().slice(0,10) === value;
};
export function towerNumber(item) {
  if (Number.isSafeInteger(item.tower_start) && item.tower_start >= 0) return item.tower_start;
  // Só reconhece uma torre inequívoca. Não transforma uma faixa ou sufixo em distância.
  const match = /^\s*(?:(?:torre|t)\s*[-:]?\s*)?(\d{1,8})\s*$/i.exec(item.towers ?? '');
  return match ? Number(match[1]) : null;
}
export function route(items) {
  return items.filter(i => i.follow_today === true && !i.archived_at)
    .map((item,index)=>({item,index,tower:towerNumber(item),order:Number.isInteger(item.route_order)&&item.route_order>0?item.route_order:null}))
    .sort((a,b)=>{
      if (a.order !== null || b.order !== null) {
        if(a.order === null) return 1;
        if(b.order === null) return -1;
        if(a.order!==b.order) return a.order-b.order;
      }
      if(a.tower === null || b.tower === null){
        if(a.tower===null && b.tower!==null) return 1;
        if(b.tower===null && a.tower!==null) return -1;
      }
      return (a.tower??0)-(b.tower??0)||a.index-b.index;
    }).map(({item})=>item);
}
export function previewValidation(header, items) {
  const errors = [];
  if(!isDate(header?.scheduled_date)) errors.push('Confirme a data programada.');
  if(header?.report_date && !isDate(header.report_date)) errors.push('Confira a data do relatório.');
  if(!Array.isArray(items) || items.length===0 || items.length>1000) return [...errors,'Informe de 1 a 1000 atividades.'];
  items.forEach((item,index)=>{
    if(!norm(item?.activity)) errors.push('Atividade '+(index+1)+': informe a descrição.');
    if(item?.priority && !['high','medium','low'].includes(item.priority)) errors.push('Atividade '+(index+1)+': prioridade inválida.');
  });
  return errors;
}
const identity = item => {
  if(!norm(item.activity)||(!norm(item.towers)&&!norm(item.km))) return null;
  return JSON.stringify([item.activity,item.group_name,item.towers,item.km,item.person_in_charge,item.quantity,item.scheduled].map(norm));
};
export function reconcilePreview(previous, incoming) {
  const group = list => {
    const map = new Map();
    list.forEach((item,index)=>{const key=identity(item); if(key!==null) map.set(key,[...(map.get(key)??[]),index]);});
    return map;
  };
  const oldMap=group(previous), newMap=group(incoming), matched=new Set();
  const rows=incoming.map((candidate,index)=>{
    const key=identity(candidate);
    const old=oldMap.get(key)??[], fresh=newMap.get(key)??[];
    if(key!==null && old.length===1 && fresh.length===1){
      matched.add(old[0]);
      return {kind:'match',incomingIndex:index,existing:previous[old[0]],candidate};
    }
    return {kind:old.length>0?'ambiguous':'new',incomingIndex:index,candidate};
  });
  // Sem exclusão ou cópia automática; os itens não pareados devem ser revisados.
  return {rows,unmatchedExisting:previous.filter((_,index)=>!matched.has(index))};
}
export function summarize(items) {
  const active=items.filter(i=>!i.archived_at);
  const selected=active.filter(i=>i.follow_today===true);
  return {total:active.length,selected:selected.length,completed:active.filter(i=>i.status==='completed').length,
    completedSelected:selected.filter(i=>i.status==='completed').length,blocked:active.filter(i=>i.status==='blocked').length};
}
const csvCell = value => {
  let s=String(value??'');
  // Protege contra interpretação de texto como fórmula por planilhas.
  if(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(s)) s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
};
export function exportCsv(items) {
  const headers=['Atividade','Torre','Encarregado','Prioridade','Seguir hoje','Status','Observação','Ocorrência'];
  const p={high:'Alta',medium:'Média',low:'Baixa'}, s={pending:'Pendente',in_progress:'Em andamento',completed:'Concluída',blocked:'Impedida'};
  const rows=items.filter(i=>!i.archived_at).map(i=>[i.activity,i.towers,i.person_in_charge,p[i.priority]??'',i.follow_today?'Sim':'Não',s[i.status]??'',i.observation,i.occurrence]);
  return '\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(';')).join('\r\n');
}
