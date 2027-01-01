-- Executar somente em projeto de teste, depois de 01-base.sql.
-- Crie duas contas NOVAS e fictícias no Auth, sem perfis. Substitua os dois UUIDs.
-- O teste usa impersonação SQL; não substitui testes de login/JWT e Storage no aplicativo.
begin;
set local "cp.test_a" = 'SUBSTITUIR_UUID_A';
set local "cp.test_b" = 'SUBSTITUIR_UUID_B';
do $$
declare a uuid := current_setting('cp.test_a')::uuid;
        b uuid := current_setting('cp.test_b')::uuid;
begin
  if a=b or (select count(*) from auth.users where id in(a,b))<>2
    or exists(select 1 from public.pilots where id in(a,b)) then
    raise exception 'Use duas contas novas e distintas, de teste, ainda sem perfil.';
  end if;
end;
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('cp.test_a'),true);
select set_config('request.jwt.claims',json_build_object('sub',current_setting('cp.test_a'),'role','authenticated')::text,true);
insert into public.pilots(name,stretch) values ('Piloto teste A','Trecho fictício A');
select set_config('cp.day_a',public.cp_create_program_day('{"scheduled_date":"2099-01-01"}','[{"activity":"Atividade fictícia A","towers":"T-10"}]')::text,true);
select set_config('cp.item_a',(select id::text from public.program_items where program_day_id=current_setting('cp.day_a')::uuid),true);
-- Dia repetido deve falhar; lote inválido deve reverter inclusive cabeçalho.
do $$
begin
  begin
    perform public.cp_create_program_day('{"scheduled_date":"2099-01-01"}','[{"activity":"duplicado"}]');
    raise exception 'FALHA: dia duplicado aceito';
  exception when unique_violation then null;
  end;
  begin
    perform public.cp_create_program_day('{"scheduled_date":"2099-01-02"}','[{"activity":"válida"},{"activity":""}]');
    raise exception 'FALHA: item inválido aceito';
  exception when check_violation then null;
  end;
  if exists(select 1 from public.program_days where scheduled_date='2099-01-02') then
    raise exception 'FALHA: lote não atômico';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub',current_setting('cp.test_b'),true);
select set_config('request.jwt.claims',json_build_object('sub',current_setting('cp.test_b'),'role','authenticated')::text,true);
insert into public.pilots(name,stretch) values ('Piloto teste B','Trecho fictício B');
select set_config('cp.day_b',public.cp_create_program_day('{"scheduled_date":"2099-01-01"}','[{"activity":"Atividade fictícia B","towers":"T-20"}]')::text,true);
do $$
declare affected integer;
begin
  if exists (select 1 from public.pilots where id=current_setting('cp.test_a')::uuid)
    or exists (select 1 from public.program_days where id=current_setting('cp.day_a')::uuid)
    or exists (select 1 from public.program_items where id=current_setting('cp.item_a')::uuid) then
    raise exception 'FALHA: leitura cruzada';
  end if;
  update public.program_items set observation='alteração indevida' where id=current_setting('cp.item_a')::uuid;
  get diagnostics affected = row_count;
  if affected<>0 then raise exception 'FALHA: atualização cruzada'; end if;
  begin
    insert into public.program_items(pilot_id,program_day_id,activity)
      values (current_setting('cp.test_a')::uuid,current_setting('cp.day_a')::uuid,'invasão A');
    raise exception 'FALHA: identidade de outro piloto aceita';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.program_items(program_day_id,activity)
      values (current_setting('cp.day_a')::uuid,'invasão B');
    raise exception 'FALHA: associação de outro piloto aceita';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.program_photos(program_item_id,file_path)
      values(current_setting('cp.item_a')::uuid,current_setting('cp.test_b')||'/photos/11111111-1111-1111-1111-111111111111.jpg');
    raise exception 'FALHA: evidência associada a outro piloto';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.program_documents(program_day_id,file_path,file_name)
      values(current_setting('cp.day_b')::uuid,current_setting('cp.test_a')||'/rdpp/11111111-1111-1111-1111-111111111111.pdf','teste.pdf');
    raise exception 'FALHA: caminho de outro piloto aceito';
  exception when check_violation then null;
  end;
  if not exists (select 1 from public.program_days where id=current_setting('cp.day_b')::uuid) then
    raise exception 'FALHA: piloto não vê o próprio dia';
  end if;
end;
$$;
reset role;
set local role anon;
do $$
begin
  begin
    perform count(*) from public.program_days;
    raise exception 'FALHA: leitura anônima autorizada';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
rollback;
-- Se não houver erro, os cenários SQL acima passaram. Testes REST/Storage ainda obrigatórios.
