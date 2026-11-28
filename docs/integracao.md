# Integração front ↔ back (P4)

Registro das mudanças feitas para o front rodar contra a API real (`VITE_USE_MOCK=false`).
A regra usada: **o back passou a seguir o contrato do front** (`frontend/src/types/contrato.ts`), que já batia
com a especificação, com `dados/redes.json` e com o `npm run verificar-api`. O verificador é o critério de aceite:
hoje passa **53/53** contra o back (banco em memória e extrator simulado).

As etapas estão na ordem do que mais travava a integração.

## 1. Ids de cliente

| Antes | Agora |
| :-- | :-- |
| `fintech_a`, `fintech_b` (e `fintech_c..e` na carga) | `citibank`, `inst_b`, `inst_c`, `inst_d`, `inst_e` |

- Antes, toda chamada do front voltava 422 porque o front manda `citibank`.
- `backend/sql/003_integracao.sql` troca o `check` de `casos.cliente_id` e converte os dados antigos
  (`fintech_a → citibank`, `fintech_b → inst_b`, …) em `casos`, `indicadores` e `execucoes`.
- **P1:** em `backend/seed/relatos_demo.json` e nos testes, só os ids de cliente mudaram. `TipoChave` e o
  schema do Gemini **não** mudaram.

## 2. Casos

- `POST /casos` aceita os campos opcionais `nome_vitima`, `idade_vitima` e `canal_entrada`. O banco ganhou as
  colunas correspondentes.
- `CasoDetalhe` ganhou `nome_vitima`, `idade_vitima`, `canal_entrada` e `rede`. `LigacaoResumo` ganhou `nome_vitima`
  (só se o outro caso for do mesmo cliente) e `rede`.
- **Rota nova `GET /casos?cliente_id=`**: alimenta a caixa de entrada (`ItemCaixa[]`, do mais recente para o mais antigo).
- O caso novo herda a rede mais frequente entre os casos ligados a ele. A rede fica gravada em `casos.rede_codigo`.
- Se o outro caso já está ligado por telefone ou chave, a ligação por roteiro com ele não aparece mais (regra 7.2.5).
- `obter_casos` e `ligacoes_dos_casos` agora consultam em lotes de 40 ids, para a URL do PostgREST não estourar.

## 3. Redes por código, carga única e banco em memória

**Quebra de compatibilidade (P2):** `/redes/{caso_id}` virou **`/redes/{codigo}`** (ex.: `LK-07`), e o mesmo vale para `/acoes` e `/dossie`.

- **Rota nova `GET /redes?cliente_id=`**: `RedeResumo[]` com `status` e `n_casos`.
- `Rede` segue o contrato: `codigo, nome, titulo, status, caso_raiz, roteiro, casos, indicadores, roteiros`.
  - `CasoRede.dia` é um número de 0 a 18 (18 = hoje), e vem junto com `criado_em` e `nome_vitima`. Saíram `hora`, `instituicao`, `roteiro_similar_a` e `similaridade`.
  - `Indicador` usa `rotulo` (antes `label`) e ganhou `contido`. O id é `t:`/`k:` mais um hash, nunca o valor.
  - A conta laranja aparece mascarada como `Ag 0001 · ****0074`.
  - `status` é calculado pelas execuções do cliente: 8 ou mais → `contida`; 5 ou mais → `em contenção`; com caso nos últimos 2 dias → `crescendo`; senão `ativa`.
- A rede é formada pelos casos com o mesmo `rede_codigo`. A raiz prefere o caso mais antigo criado pela API, do próprio
  cliente e com ligação exata; sem ele, usa o caso próprio criado pela API mais recente. Os níveis 2 e 3 saem da busca em largura pelas ligações exatas, e o nível 4 é quem só entra pelo roteiro.
- Tabela nova `redes` (`codigo, ordem, nome, titulo, tipologia, roteiro, extras`). `extras` guarda o público, os horários e os textos de Pix e push que as ações usam.
- **Carga única:** `backend/scripts/carregar_base.py` lê `dados/redes.json` (a mesma base do mock do front).
  `scripts/carregar_redes.py` e `tests/test_carga.py` foram **removidos**. Os telefones e chaves da demo agora são os do front: a Maria liga pelo `(83) 99812-0050`.
- **Banco em memória:** com `LOOKOUT_BANCO=memoria`, o back sobe sem Supabase, já com `dados/redes.json` carregado
  (`app/repo_memoria.py`). Os testes usam o mesmo repositório.
- O #26 do P2 foi portado: teto de cinco ligações por roteiro e caso ligado só por roteiro traz a rede inteira.

## 4. Ações, execuções e reset

- A ação `operadora` virou **`tels`**, como no contrato.
- `Acao` agora tem `documento_titulo`, `documento` (texto), `tela` (`pix`/`push`/`null`) e `executada_em`.
  O objeto `documento: {titulo, corpo} | {tela}` saiu. Nas ações `pix` e `push`, o título e o texto do aviso vêm de `redes.extras`.
- **Quebra de compatibilidade:** `POST /acoes/{acao_id}/execucoes` recebe `{cliente_id, rede, analista, passos}`
  (antes `caso_id` e `passos_marcados`) e responde `{id, rede, acao_id, analista, executada_em}`.
  - 422 se faltar algum passo marcado, se a ação não existir na rede ou se o número de passos não bater.
  - Repetir a mesma ação devolve a mesma execução, com o mesmo `id`.
- **Rota nova `POST /demo/reset`**: só funciona com `DEMO_RESET_ATIVO=1`; sem isso, responde 404.
  - Apaga **todos os casos criados pela API** (os que têm `carga_ref` nulo), inclusive os do seed da P1.
  - Apaga todas as execuções e recoloca as execuções iniciais (LK-19 em contenção, LK-15 contida).
  - **Não ligue isso em um banco com dados que importam.**

## 5. Testes e verificação

- `pytest -m "not integracao"` cobre a carga de `dados/redes.json`, a privacidade, os níveis da rede, as ações, a idempotência e o reset.
- `npm run verificar-api -- --url http://localhost:8000 --reset` confere o contrato HTTP de ponta a ponta.
- **Ainda não foi testado contra o Supabase real** (falta o `.env`).

## Como rodar integrado

1. No SQL Editor do Supabase, rode `backend/sql/003_integracao.sql` (depois de 001 e 002; pode rodar de novo).
2. Preencha `backend/.env` (`SUPABASE_URL`, `SUPABASE_SERVICE_KEY` e `GEMINI_API_KEY`). Para a demo, use também `DEMO_RESET_ATIVO=1`.
3. Em `backend/`, rode `python -m scripts.carregar_base --limpar`, de preferência no dia da demo (as datas são relativas a hoje).
   A carga tenta embeddings por padrão e os grava com `LLM_EMBEDDINGS_ATIVO=1`, para a Ana se ligar só pelo roteiro.
4. Em `backend/`, rode `uvicorn app.main:app --reload`. O CORS libera `FRONTEND_URL`, que por padrão é `http://localhost:5173`.
5. Em `frontend/.env.local`, coloque `VITE_USE_MOCK=false` e rode `npm run dev`. Para integrar aos poucos,
   use `VITE_USE_MOCK=true` com `VITE_API_HTTP=casos,redes`.
6. Para conferir, rode em `frontend/`: `npm run verificar-api -- --url http://localhost:8000 --reset`.

Sem Supabase, pule os passos 1 a 3 e suba o back com `LOOKOUT_BANCO=memoria`. O `POST /casos` continua precisando do `GEMINI_API_KEY`.

## Pendências

- O front ainda não usa o dossiê (`GET /redes/{codigo}/dossie` já existe no back).
- `Rede` não traz `n_instituicoes`. O front conta as instituições pelo título da ação `rc6` (veja `docs/frontend.md`).
- Falta validar no Supabase real: a migração 003, a carga e o tempo de resposta de `GET /redes` (ele monta as 4 redes, com cache de 30 s).
- `avaliar.py` (ESPECIFICACAO §10) continua a fazer.

## 7. Agente de detecção

O agente recebe transações em `POST /transacoes` e aplica regras determinísticas para gerar alertas
de risco médio ou alto. `GET /alertas` lista os alertas do cliente e `POST /alertas/{id}/decisao`
permite confirmar (criando um caso sem IA) ou descartar. `POST /demo/simular`, habilitado por
`DEMO_RESET_ATIVO=1`, executa seis transações fictícias; o reset limpa alertas e reinicia a simulação.
No Supabase, rode `backend/sql/004_alertas.sql` no SQL Editor.
