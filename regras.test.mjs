import test from 'node:test';
import assert from 'node:assert/strict';
import {isDate,route,towerNumber,previewValidation,reconcilePreview,summarize,exportCsv} from '../src/regras.mjs';
test('datas válidas e confirmação de data',()=>{
  assert.equal(isDate('2027-02-29'),false);
  assert.equal(isDate('2028-02-29'),true);
  assert.equal(previewValidation({scheduled_date:'2027-01-01'},[{activity:'Inspeção'}]).length,0);
  assert.equal(previewValidation({},[{activity:'  '}]).length,2);
});
test('rota somente selecionados ativos e ordem numérica',()=>{
  const data=[{id:'1',towers:'T-100',follow_today:true},{id:'2',towers:'T-20',follow_today:true},{id:'3',towers:'T-3',follow_today:false},{id:'4',towers:'T-10',follow_today:true,archived_at:'x'},{id:'5',towers:'12/1',follow_today:true}];
  assert.deepEqual(route(data).map(x=>x.id),['2','1','5']);
  assert.equal(towerNumber({towers:'10-15'}),null);
  assert.equal(towerNumber({towers:'T-010'}),10);
});
test('ordem manual precede a automática',()=>{
  assert.deepEqual(route([{id:1,towers:'T1',follow_today:true},{id:2,towers:'T9',follow_today:true,route_order:1}]).map(x=>x.id),[2,1]);
});
test('prévia de substituição preserva candidatos inequívocos para confirmação',()=>{
  const previous=[{activity:'Inspeção',towers:'T-10',status:'completed',id:'a'},{activity:'Outra',towers:'T-11',id:'b'}];
  const incoming=[{activity:' inspeção ',towers:'T-10'},{activity:'Nova',towers:'T-12'}];
  const result=reconcilePreview(previous,incoming);
  assert.equal(result.rows[0].existing.status,'completed');
  assert.equal(result.rows[1].kind,'new');
  assert.equal(result.unmatchedExisting[0].id,'b');
  assert.equal(incoming[0].status,undefined);
});
test('duplicidade não pareia automaticamente',()=>{
  const item={activity:'Inspeção',towers:'T-10'};
  assert.equal(reconcilePreview([item,item],[item]).rows[0].kind,'ambiguous');
  assert.equal(reconcilePreview([{activity:'Sem torre'}],[{activity:'Sem torre'}]).rows[0].kind,'new');
});
test('resumo não confunde todos concluídos com selecionados concluídos',()=>{
  assert.deepEqual(summarize([{status:'completed',follow_today:true},{status:'completed'},{status:'blocked',follow_today:true},{status:'completed',archived_at:'x'}]),{total:3,selected:2,completed:2,completedSelected:1,blocked:1});
});
test('CSV escapa fórmulas, separadores e aspas',()=>{
  const csv=exportCsv([{activity:'=1+1',towers:'T-10',observation:'texto;"citado"'}]);
  assert.ok(csv.includes('"\'=1+1"'));
  assert.ok(csv.includes('"texto;""citado"""'));
  assert.ok(csv.startsWith('\uFEFF'));
});
