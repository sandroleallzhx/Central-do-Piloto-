import {draftActivity,validDay,initial} from './core.mjs?v=100rc1';
import {validateFlight,validateTrip,validateEquipment} from './operacao.mjs?v=100rc1';
export function hasOperationalData(s){
 return ['activities','reports','flights','trips','equipment'].some(k=>s[k]?.length)||!!s.activeFlight||!!Object.keys(s.fieldChecks||{}).length;
}
export function sampleState(date,previous=initial()){
 if(!validDay(date))throw Error('Data inválida.');
 if(hasOperationalData(previous))throw Error('Para preservar seus registros, a demonstração só pode ser criada em uma base vazia.');
 const s=structuredClone(previous);s.profile={...s.profile,name:s.profile.name||'Piloto de teste',stretch:s.profile.stretch||'Trecho fictício'};
 const sample=[
 ['9000/1','Registro fotográfico do acesso','Concluída','Liberada','Média'],
 ['9000/2','Inspeção visual da área da torre','Pendente','Liberada','Alta'],
 ['9001/1','Verificação de atividade em andamento','Em andamento','Liberada','Média'],
 ['9001/2','Conferência de acesso','Pendente','A confirmar','Alta'],
 ['9002/1','Registro de ocorrência','Com ocorrência','Impedida','Alta'],
 ['9002/1','Revisar programação','Pendente','Impedida','Baixa']
 ];
 s.activities=sample.map(([tower,title,status,release,priority],i)=>({...draftActivity({date,tower,title,leader:'Equipe de demonstração',group:'Alfa',priority,follow:i<4}),status,release,notes:'Exemplo fictício para apresentação.',order:i}));
 s.flights=[validateFlight({id:'sample-flight-'+date,date,tower:'9000/1',drone:'Equipamento fictício',start:'08:00',end:'08:16',notes:'Demonstração — não representa voo real.'})];
 s.trips=[validateTrip({id:'sample-trip-'+date,date,vehicle:'Veículo fictício',initial:10000,final:10028,notes:'Exemplo de hodômetro.'})];
 s.equipment=[validateEquipment({id:'sample-equipment-'+date,name:'Drone de teste',type:'Drone',status:'Disponível',serial:'ALFA-DEMO',cycles:'',maintenance:'',notes:'Item fictício'})];
 return s;
}
