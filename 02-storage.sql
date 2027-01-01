-- Criar antes no painel Storage dois buckets PRIVADOS:
-- cp-rdpp (application/pdf, até 15 MB).
-- cp-photos (image/jpeg e image/png, 10 MB propostos por imagem).
-- Não tornar públicos. Não habilitar upload com sobrescrita.
-- Nome de objetos: <auth.uid()>/rdpp/<uuid>.pdf ou <auth.uid()>/photos/<uuid>.jpg.
-- Testar políticas de Storage via API. MIME e limite de tamanho NÃO provam o conteúdo real.
begin;
create policy cp_private_read on storage.objects for select to authenticated using (
  (storage.foldername(name))[1] = (select auth.uid())::text and
  ((bucket_id = 'cp-rdpp' and (storage.foldername(name))[2] = 'rdpp') or
   (bucket_id = 'cp-photos' and (storage.foldername(name))[2] = 'photos'))
);
create policy cp_private_insert on storage.objects for insert to authenticated with check (
  (storage.foldername(name))[1] = (select auth.uid())::text and
  ((bucket_id = 'cp-rdpp' and name ~ ('^' || (select auth.uid())::text || '/rdpp/[0-9a-f-]+\.pdf$')) or
   (bucket_id = 'cp-photos' and name ~ ('^' || (select auth.uid())::text || '/photos/[0-9a-f-]+\.(jpg|jpeg|png)$')))
);
-- Sem UPDATE ou DELETE para o cliente inicialmente: limpeza de órfãos e exclusão
-- coordenada por processo autorizado ainda deverão ser implementadas.
commit;
