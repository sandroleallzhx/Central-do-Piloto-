-- Central do Piloto | Fundação Fase 1, para projeto Supabase NOVO e exclusivo.
-- Não aplicar em banco de produção existente; executar testes antes de usar RDPP real.
-- Identidade simplificada: pilot_id é auth.users.id. Não há cadastro público planejado.
begin;

create table public.pilots (
  id uuid primary key default auth.uid() references auth.users(id) on delete restrict,
  name text not null check (length(btrim(name)) between 1 and 160),
  stretch text not null check (length(btrim(stretch)) between 1 and 160),
  company text, city text, main_drone text, phone text, report_footer text,
  simple_mode boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.program_days (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null default auth.uid() references public.pilots(id) on delete restrict,
  report_date date,
  scheduled_date date not null,
  project text, stretch text, client text, weather text,
  summary jsonb check (summary is null or jsonb_typeof(summary) = 'object'),
  attention_points jsonb not null default '[]'::jsonb check (jsonb_typeof(attention_points) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (pilot_id, id),
  unique (pilot_id, scheduled_date)
);

create table public.program_items (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null default auth.uid(),
  program_day_id uuid not null,
  activity text not null check (length(btrim(activity)) between 1 and 2000),
  group_name text, towers text,
  tower_start integer check (tower_start is null or tower_start >= 0),
  tower_end integer check (tower_end is null or tower_end >= 0),
  km text, quantity text, accumulated text, executed text, scheduled text, person_in_charge text,
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  follow_today boolean not null default false,
  route_order integer check (route_order is null or route_order > 0),
  status text not null default 'pending' check (status in ('pending','in_progress','completed','blocked')),
  started_at timestamptz, finished_at timestamptz, observation text, occurrence text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (pilot_id, program_day_id) references public.program_days(pilot_id,id) on delete restrict,
  unique (pilot_id,id),
  check (finished_at is null or started_at is null or finished_at >= started_at),
  check (follow_today or route_order is null)
);

-- O PDF original e suas revisões ficam associados ao dia; não sobrescrever objetos.
create table public.program_documents (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null default auth.uid(),
  program_day_id uuid not null,
  file_path text not null unique,
  file_name text not null check (length(btrim(file_name)) between 1 and 255),
  created_at timestamptz not null default now(),
  foreign key (pilot_id,program_day_id) references public.program_days(pilot_id,id) on delete restrict,
  check (file_path ~ ('^' || pilot_id::text || '/rdpp/[0-9a-f-]+\.pdf$'))
);

-- Fase 1: evidência obrigatoriamente vinculada a uma atividade do mesmo piloto.
-- Vínculo a voo será adicionado à Fase 2 por migração posterior.
create table public.program_photos (
  id uuid primary key default gen_random_uuid(),
  pilot_id uuid not null default auth.uid(),
  program_item_id uuid not null,
  file_path text not null unique,
  caption text, suggested_name text,
  is_main boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (pilot_id,program_item_id) references public.program_items(pilot_id,id) on delete restrict,
  check (file_path ~ ('^' || pilot_id::text || '/photos/[0-9a-f-]+\.(jpg|jpeg|png)$'))
);

create unique index program_photos_one_main
  on public.program_photos(pilot_id,program_item_id) where is_main;
create index program_items_by_day on public.program_items(pilot_id,program_day_id,follow_today,route_order);
create index program_items_by_status on public.program_items(pilot_id,status);
create index program_documents_by_day on public.program_documents(pilot_id,program_day_id);
create index program_photos_by_item on public.program_photos(pilot_id,program_item_id);

create function public.cp_touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.cp_touch_updated_at() from public, anon, authenticated;

create trigger cp_pilots_touch before update on public.pilots
for each row execute function public.cp_touch_updated_at();
create trigger cp_days_touch before update on public.program_days
for each row execute function public.cp_touch_updated_at();
create trigger cp_items_touch before update on public.program_items
for each row execute function public.cp_touch_updated_at();
create trigger cp_photos_touch before update on public.program_photos
for each row execute function public.cp_touch_updated_at();

-- RLS e privilégios explícitos; nenhuma permissão para anon.
-- Dados operacionais sem DELETE direto: primeiro projetar exclusão e reconciliação de arquivos.
alter table public.pilots enable row level security;
alter table public.program_days enable row level security;
alter table public.program_items enable row level security;
alter table public.program_documents enable row level security;
alter table public.program_photos enable row level security;
revoke all on public.pilots,public.program_days,public.program_items,public.program_documents,public.program_photos from public,anon,authenticated;

create policy pilot_select on public.pilots for select to authenticated using (id = (select auth.uid()));
create policy pilot_insert on public.pilots for insert to authenticated with check (id = (select auth.uid()));
create policy pilot_update on public.pilots for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
grant select, insert (id,name,stretch,company,city,main_drone,phone,report_footer,simple_mode),
  update (name,stretch,company,city,main_drone,phone,report_footer,simple_mode) on public.pilots to authenticated;

do $$
declare t text;
begin
  foreach t in array array['program_days','program_items','program_documents','program_photos'] loop
    execute format('create policy cp_select on public.%I for select to authenticated using (pilot_id = (select auth.uid()))',t);
    execute format('create policy cp_insert on public.%I for insert to authenticated with check (pilot_id = (select auth.uid()))',t);
    execute format('create policy cp_update on public.%I for update to authenticated using (pilot_id = (select auth.uid())) with check (pilot_id = (select auth.uid()))',t);
    execute format('grant select on public.%I to authenticated',t);
  end loop;
end;
$$;

grant insert(pilot_id,report_date,scheduled_date,project,stretch,client,weather,summary,attention_points),
 update(report_date,project,stretch,client,weather,summary,attention_points)
 on public.program_days to authenticated;
grant insert(pilot_id,program_day_id,activity,group_name,towers,tower_start,tower_end,km,quantity,accumulated,executed,scheduled,person_in_charge,priority,follow_today,route_order,status,started_at,finished_at,observation,occurrence),
 update(activity,group_name,towers,tower_start,tower_end,km,quantity,accumulated,executed,scheduled,person_in_charge,priority,follow_today,route_order,status,started_at,finished_at,observation,occurrence,archived_at)
 on public.program_items to authenticated;
grant insert(pilot_id,program_day_id,file_path,file_name) on public.program_documents to authenticated;
grant insert(pilot_id,program_item_id,file_path,caption,suggested_name,is_main),
 update(caption,suggested_name,is_main) on public.program_photos to authenticated;

-- Criação atômica de um RDPP novo: se uma atividade falhar, todo o lote é revertido.
-- Não substitui um dia existente: a restrição UNIQUE exige uma ação explícita futura.
-- SECURITY INVOKER mantém RLS e privilégios do piloto.
create function public.cp_create_program_day(p_header jsonb,p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare day_id uuid; item jsonb;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.'; end if;
  if jsonb_typeof(p_header) is distinct from 'object' or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Revise o cabeçalho e a lista de atividades.';
  end if;
  if jsonb_array_length(p_items) not between 1 and 1000 then
    raise exception 'Informe de 1 a 1000 atividades.';
  end if;
  insert into public.program_days(report_date,scheduled_date,project,stretch,client,weather,summary,attention_points)
  values (nullif(p_header->>'report_date','')::date,(p_header->>'scheduled_date')::date,
    p_header->>'project',p_header->>'stretch',p_header->>'client',p_header->>'weather',
    nullif(p_header->'summary','null'::jsonb),coalesce(nullif(p_header->'attention_points','null'::jsonb),'[]'::jsonb))
  returning id into day_id;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item) is distinct from 'object' then raise exception 'Atividade inválida.'; end if;
    insert into public.program_items(program_day_id,activity,group_name,towers,tower_start,tower_end,km,quantity,accumulated,executed,scheduled,person_in_charge,priority,follow_today)
    values (day_id,item->>'activity',item->>'group_name',item->>'towers',
      nullif(item->>'tower_start','')::integer,nullif(item->>'tower_end','')::integer,
      item->>'km',item->>'quantity',item->>'accumulated',item->>'executed',item->>'scheduled',item->>'person_in_charge',
      coalesce(item->>'priority','medium'),coalesce((item->>'follow_today')::boolean,false));
  end loop;
  return day_id;
end;
$$;
revoke all on function public.cp_create_program_day(jsonb,jsonb) from public,anon;
grant execute on function public.cp_create_program_day(jsonb,jsonb) to authenticated;

commit;
