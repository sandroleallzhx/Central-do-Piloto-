# Central do Piloto — Fundação técnica 0.1
**01/01/2027 · Desenvolvimento, não produção.**

Este é o primeiro pacote de engenharia preparado a partir dos nove documentos técnicos enviados por Sandro. Não é o código da plataforma anterior, não é um APK e não é um aplicativo completo. Não foi publicado, conectado a contas reais nem configurado com credenciais. Nenhum RDPP real está incluído.

## Conteúdo

- `PLANO-MESTRE.md`: auditoria, arquitetura, fases, critérios de aceite e plano independente para Minha Vida Financeira.
- `banco/01-base.sql`: proposta de esquema PostgreSQL/Supabase, autorização por usuário, relações com chaves compostas, privilégios explícitos e criação transacional de um RDPP novo.
- `banco/02-storage.sql`: políticas de armazenamento privado para o projeto dedicado (PDF e fotos).
- `src/regras.mjs`: regras puras testáveis para validar prévia, ordenar rota, identificar candidatos de reconciliação, resumir e exportar CSV.
- `testes/regras.test.mjs`: sete testes automatizados de lógica.
- `testes/isolamento.sql`: roteiro SQL de isolamento com dois usuários de teste; ainda não executado.
- `RESULTADO-TESTES.txt`: resultado dos testes de lógica executados.

## Próximo passo: projeto de teste

1. Criar um projeto dedicado à Central do Piloto no Supabase, separado de Minha Vida Financeira; escolher região e avaliar limites de armazenamento/transferência e termos antes de usar arquivos de trabalho.
2. Desativar criação pública de contas, usar convites e configurar recuperação de senha. Não compartilhar acesso administrativo. Usar somente contas fictícias no primeiro teste.
3. Revisar e executar `01-base.sql` num banco vazio de teste. Não rodar sobre a estrutura SQL antiga.
4. Criar os dois buckets privados com limites de tamanho e tipos permitidos descritos em `02-storage.sql` e revisar/aplicar as políticas. Não publicar arquivos.
5. Executar `isolamento.sql` com UUIDs de duas contas novas de teste. Fazer testes HTTP com dois JWTs e sem JWT, inclusive acesso a objetos próprios e alheios. Não usar dados/contas reais até aprovação.
6. Construir frontend e fluxo de confirmação com o motor de regras. A chave pública do projeto pode ir no frontend apenas com autorização correta; credenciais de administração e chaves secretas nunca.
7. Validar tipo real de arquivo, tratamento de falhas, fluxo de exclusão/limpeza, prévia de substituição transacional, sincronização e relatórios. Integração OCR/PDF/HEIC ainda pendente.
8. Somente então instalar a beta em um celular para teste controlado.

## Testar regras localmente

Requer Node.js (sem bibliotecas externas):
```sh
node --test testes/regras.test.mjs
```

## Limites desta entrega

Os sete testes de lógica passaram. Não havia um servidor PostgreSQL/Supabase disponível neste ambiente: o SQL foi escrito e revisado, não executado; não representa uma auditoria de segurança concluída. O material não tem login conectado, interface instalável, OCR, upload real, sincronização, nem emissão PDF. As decisões iniciais (identidade única Auth/piloto, limites de arquivo, status, arquivamento) são propostas revisáveis. A camada de UI e os testes de ponta a ponta devem ser construídos a seguir.
