import {validateState} from './core.mjs?v=100rc1';
import {validateExtensions} from './operacao.mjs?v=100rc1';
export const MAX_BACKUP=60*1024*1024,MAX_ASSETS=40*1024*1024;
const allowed=/^demo\/[a-zA-Z0-9_-]{1,150}\.[a-zA-Z0-9]{1,8}$/;
const mimeSet=new Set(['application/pdf','image/jpeg','image/png','image/webp','image/heic','image/heif','application/octet-stream']);
export function references(s){
 const refs=new Set();
 function add(p){if(typeof p!=='string'||!allowed.test(p))throw Error('Referência de arquivo local inválida.');refs.add(p);}
 for(const a of s.activities){for(const p of a.photos){add(p.path);add(p.preview);}for(const d of a.documents||[])add(d.path);}
 for(const r of s.reports)add(r.path);
 return refs;
}
function checkState(s){validateExtensions(validateState(s));if(s.activities.length>30000||s.reports.length>30000)throw Error('Backup excede o limite de registros.');return s;}
export async function encodeBackup(state,getFile,onProgress=()=>{}){
 checkState(state);const refs=references(state),files=[];let total=0;
 for(const path of refs){const blob=await getFile(path);if(!(blob instanceof Blob))throw Error('Evidência indisponível: '+path);total+=blob.size;if(total>MAX_ASSETS)throw Error('Anexos acima de 40 MB. Exporte os registros JSON e baixe os anexos separadamente.');const bytes=new Uint8Array(await blob.arrayBuffer());let raw='';for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));files.push({path,type:mimeSet.has(blob.type)?blob.type:'application/octet-stream',data:btoa(raw)});onProgress(files.length,refs.size);}
 return {format:'central-piloto-local-backup',version:1,createdAt:new Date().toISOString(),state,files};
}
export function decodeBackup(doc){
 if(!doc||doc.format!=='central-piloto-local-backup'||doc.version!==1||!Array.isArray(doc.files))throw Error('Selecione uma cópia completa exportada pela versão 1.0 RC1.');
 const state=checkState(doc.state),refs=references(state),files=new Map();let total=0;
 for(const f of doc.files){if(!f||!refs.has(f.path)||files.has(f.path)||!mimeSet.has(f.type)||typeof f.data!=='string'||f.data.length>MAX_BACKUP)throw Error('Anexo inválido no backup.');let raw;try{raw=atob(f.data)}catch{throw Error('Anexo corrompido.')}total+=raw.length;if(total>MAX_ASSETS)throw Error('Limite de anexos excedido.');const bytes=Uint8Array.from(raw,x=>x.charCodeAt(0));files.set(f.path,new Blob([bytes],{type:f.type}));}
 if(files.size!==refs.size)throw Error('Cópia incompleta: faltam anexos. Nenhum registro será alterado.');
 return {state,files};
}
