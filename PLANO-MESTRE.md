# Plano mestre: Central do Piloto + Minha Vida Financeira

## Resumo executivo

A Central do Piloto é uma ferramenta operacional interna para quatro pilotos de drone em linha de transmissão, em trechos potencialmente distintos, incluindo dois usuários de iPhone, um de Android e um com menor familiaridade tecnológica. O núcleo não é um painel genérico: é converter o RDPP diário em programação revisada, seleção de atividades, rota por torre, execução com evidências e resumo conferível. O pacote técnico especifica esse fluxo bem, mas não contém código da plataforma anterior nem dados reais. A reconstrução será independente e limpa.

Minha Vida Financeira é um produto separado de finanças pessoais, com objetivo de uso próprio e possível distribuição pública. Não deve compartilhar banco, credenciais, dados ou repositório com a Central. Nenhum arquivo desse aplicativo foi alterado nesta entrega.

## Auditoria da documentação

| Achado | Impacto | Tratamento |
|---|---|---|
| Há 9 documentos, incluindo um esquema SQL sugerido, mas não há frontend original. | Não é possível migrar código diretamente. | Implementar fonte própria com as regras fornecidas. |
| O SQL original não habilita RLS nem define políticas. O vínculo Auth é anulável. | Sem regras adicionais, a separação prometida não está implementada. | Identidade Auth obrigatória, RLS e concessões explícitas. |
| Chaves estrangeiras referenciam IDs isolados, sem garantir o mesmo piloto. | Risco de vínculo cruzado (ex.: foto, dia, voo ou serviço alheio), mesmo com controles de leitura. | FK composta por proprietário + ID nas tabelas desta fase; repetir nas fases futuras. |
| Identificação dos itens equivalentes entre RDPPs não é especificada. | Duplicação ou perda de evidências e status. | Importação prévia, revisão, chave conservadora e não excluir automaticamente. Transação e confirmação explícita de substituição ainda precisam de implementação. |
| Fotos podem não ter atividade nem voo; só há indicação de foto principal. | Foto órfã e várias principais. | Exigir atividade nesta fase, índice de unicidade; vínculo a voo depois. |
| O SQL não define política de acesso do storage. | Exposição de relatórios internos e fotografias. | Buckets privados segregados por usuário, uploads novos sem sobrescrita, teste com usuários distintos. |
| Regras de status e tipo de arquivo não estão completamente formalizadas. | Erros de dados e arquivos inválidos. | Estados enumerados, validação real de conteúdo, limites e prévia. |
| A ordem por torre é suficiente para sequenciar paradas, não para estimar km nem voo. | Distância ou rota geográfica inventada pode induzir decisões incorretas. | Sem coordenadas, mostrar sequência de torres e números conhecidos; casos ambíguos pedem revisão. Não usar como navegação ou autorização de voo. |
| Offline aparece na Fase 2. | Campo pode ter sinal ruim e dados podem se perder. | Preservar rascunhos e feedback quando online falhar desde a Fase 1; validar offline completo antes de declarar a operação em campo pronta. |
| O SQL de serviços contém total recebido e pagamentos. | Risco de divergência. | Na Fase 2, derivar recebidos dos pagamentos ou atualizá-los na mesma transação; centavos inteiros. |
| A versão anterior não pode ser exportada. | Migração de dados não é automática. | Começar limpo e importar RDPPs autorizados; migração antiga só com conferência e autorização. |

## Arquitetura proposta

- Frontend PWA responsivo, instalável em Android e iPhone, sem depender de loja na primeira etapa; também funciona no computador. Cockpit azul-noite/ciano com font-size confortável, contraste para sol, estados com ícones e texto, modo simples e redução de movimento.
- Autenticação por e-mail/senha inicialmente e sessão lembrada; contas só por convite. Recuperação por e-mail e teste em ambos sistemas.
- Supabase/PostgreSQL como opção inicial para autenticação, persistência e storage privado. Confirmar plano, limites, política da empresa e custos antes de escolher. Não há promessa de hospedagem gratuita permanente.
- Projeto novo, privilegiado apenas no ambiente administrativo. No cliente, sessão do usuário e chave pública; RLS no servidor. Nenhuma chave de administração ou de IA no navegador.
- Arquivos RDPP tratados como confidenciais: leitura de PDF com texto e OCR local ou serviço aprovado pela empresa. Sem enviar documento a terceiros por padrão. Foto HEIC: testar suporte iPhone e converter quando necessário, sem abrir acesso ao original.
- Persistência local: apenas rascunho/rota necessários, associados ao piloto e revistos no logout. Estratégia de retenção e proteção em repouso a definir. Offline pleno requer fila idempotente, IDs estáveis, conflitos explícitos; sem marcar como sincronizado até confirmação.
- Observabilidade sem texto integral de RDPP, fotos, tokens, senhas ou localização sensível nos logs. Plano de backups, exclusão e recuperação antes do uso real.

Fontes oficiais para implementação das políticas: 
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/storage/security/access-control
- https://supabase.com/docs/guides/storage/buckets/fundamentals

## Telas principais e prioridades

1. Hoje: importar RDPP, abrir rota, resumo das escolhidas/concluídas, próxima torre. Registrar voo será habilitado com o módulo da Fase 2.
2. Programação: seleção de data, pesquisa/filtros, edição da prévia, histórico, prioridade, Seguir hoje.
3. Rota do Dia: só itens selecionados ativos; ordem numérica onde identificável ou ordem manual; concluir, observação, foto.
4. Evidências: miniatura, legenda, principal, vínculo com atividade da torre.
5. Resumo: texto compartilhável para WhatsApp, PDF e CSV com contagens rastreáveis.
6. Mais: perfil, modo simples, tutorial e instruções de instalação.

Logo após a Fase 1, as abas Voos e Equipamentos entram na navegação, respeitando o limite final de cinco: Hoje, Programação, Voos, Equipamentos, Mais. Rota acessível por Hoje.

## Fases de entrega: portões de avanço (não datas prometidas)

### Fase 1 — Operação diária segura
**Fundação iniciada nesta entrega.** Login real e sessão, perfil e trecho, isolamento testado, importação de PDF textual, PDF escaneado, imagens, texto e manual, prévia editável, prevenção de duplicidade, histórico e filtros, prioridade, roteiro, status/observação, foto, resumo WhatsApp/PDF/CSV, modo simples e tutorial. Preservação de rascunho e falhas explícitas em internet fraca.

Portão: duas contas de teste isoladas por API e Storage; conferência de um RDPP autorizado; teste com um piloto real após permissão da empresa. Login e isolamento precisam passar antes de importar qualquer dados reais.

### Fase 2 — Gestão de campo
Offline com confirmação de sincronização, cache controlado, voos, checklist, equipamento, missão/KML/KMZ, manutenção, serviços e pagamentos em centavos. Não exibir distância sem dados suficientes. Recuperação e conflitos testados em Android e iPhone. Evidências nunca são apagadas por reimportação ou sincronização sem ação explícita.

### Fase 3 — Inteligência operacional
OCR aprimorado conforme amostras autorizadas, regras de prioridade que mostrem o motivo e permitam ajuste, assistente texto/voz com confirmação, comparação de fotos por torre real e histórico. Nenhum registro, valor, cliente ou conclusão inventado. IA é opcional; custos e privacidade aprovados antes.

### Fase 4 — Consolidação
Teste controlado com quatro pilotos, desempenho, acessibilidade, manutenção, segurança, gestão de convites, backups e recuperação, documentação simples. Papel supervisor não entra sem decisão clara.

## Primeira bateria de aceitação
- [ ] A cria dia, B não enxerga nem altera; B tampouco associa item/foto a A; anônimo não lê; testar reutilização de sessões, saída e recuperação.
- [ ] A/B enviam e abrem arquivos próprios; não baixam arquivos alheios por caminho previsível; links temporários expiram; MIME/tamanho ruins são rejeitados.
- [ ] RDPP PDF texto e escaneado, foto/print, texto colado e manual; verificar cada data, torre, atividade, quantidade, encarregado e lacunas.
- [ ] Prévia editada; salvar duas atividades; duplicata exige decisão e não apaga evidências; falha em uma linha não grava programação parcial.
- [ ] Filtros e prioridade; selecionar, reordenar, fechar e abrir; somente selecionados aparecem na rota.
- [ ] Status, observação e foto principal; Android e iPhone, incluindo HEIC; apenas um principal por item; sem perda em falha de upload.
- [ ] Totais do resumo conferidos com atividades; compartilhamento WhatsApp, PDF, CSV; modo simples/tutorial com a pessoa menos familiarizada.
- [ ] Internet fraca; especialmente rascunho, mensagem de erro e repetição; Fase 2 confirma fila de sincronização e evita duplicidade.
- [ ] Teste com um piloto autorizado antes dos outros três; coletar dificuldades e corrigir.

## Minha Vida Financeira — trilha independente

Preservar o aplicativo que Sandro já iniciou e seu estilo roxo futurista. Ele já estava sendo trabalhado com GitHub Pages, funções de receitas, despesas, contas, planejamento, metas, movimentações e dados locais. Não assumir que a versão vista em conversas antigas seja a versão publicada atual; conferir o arquivo/repositório correto antes de qualquer alteração.

Prioridades sugeridas:
1. Identificar a versão estável atual pelo arquivo autorizado ou repositório. Guardar backup e documentar compatibilidade com os registros existentes.
2. Testes de regressão em dados locais e abertura sem tela branca, uso mobile e desktop.
3. Robustecer instalação PWA, cálculos em centavos, importação/exportação e feedback de erro.
4. Inteligência financeira por regras transparentes: vencimentos, orçamento por categoria, planejamento e alertas configuráveis.
5. Se for distribuído ao público: autenticação real, armazenamento por conta, recuperação, privacidade, proteção de dados e teste de migração. Sincronização não deve enviar dados privados sem consentimento.
6. Manter repositório, identidades, configuração e banco distintos; não misturar dados de trabalho com os de finanças pessoais.

A Central tem foco em um piloto real e segurança operacional. Minha Vida Financeira tem foco em estabilidade do app existente e, mais tarde, distribuição pública; sua importância não depende da Central. Desenvolvimento por marcos paralelos, sem publicar ou editar repositório sem autorização.

## Decisões que ainda exigem confirmação do usuário/empresa

- Autorização para uso dos RDPPs e fotos internamente e eventual provedor de hospedagem/OCR.
- Endereços de e-mail dos pilotos somente no momento de convite pelo administrador; não incluir aqui.
- Um exemplo de RDPP autorizado e anonimizado, e formatos reais de torre para calibrar extração e prioridade.
- Versão correta e atual de Minha Vida Financeira para modificar no próximo trabalho.
- Retenção de fotos, exportação e exclusão, supervisão futura e regras de negócio de impedimento/conclusão.
