# API do Lookout

Base local: `http://localhost:8000`. Documentação interativa em `/docs`. Os tipos estão em
`backend/app/schemas.py` e `frontend/src/types/contrato.ts`.

Os clientes válidos são `citibank`, `inst_b`, `inst_c`, `inst_d` e `inst_e`. CORS aceita as origens
em `FRONTEND_URL`. Erros têm o formato `{"detail": "mensagem em português"}`.

## Rotas

| Método | Rota | Entrada | Saída |
|---|---|---|---|
| GET | `/health` | — | `{"ok": true}` |
| POST | `/casos` | `CasoEntrada` | 201, `CasoDetalhe` |
| GET | `/casos?cliente_id=` | — | `ItemCaixa[]` do cliente, mais recentes primeiro |
| GET | `/casos/{id}?cliente_id=` | — | `CasoDetalhe` |
| GET | `/casos/{id}/grafo?cliente_id=` | — | nós e arestas |
| GET | `/redes?cliente_id=` | — | `RedeResumo[]` |
| GET | `/redes/{codigo}?cliente_id=` | — | `Rede` |
| GET | `/redes/{codigo}/dossie?cliente_id=` | — | `Dossie` |
| GET | `/redes/{codigo}/acoes?cliente_id=` | — | `Acao[]` |
| POST | `/acoes/{acao_id}/execucoes` | `ExecucaoEntrada` | 201, `Execucao` |
| POST | `/demo/reset` | — | `{"ok": true}`, se habilitado |

`CasoEntrada`: `cliente_id`, `relato` e, opcionalmente, `nome_vitima` (até 80 caracteres),
`idade_vitima` (0 a 120) e `canal_entrada` (até 40 caracteres). Relato precisa ter ao menos 20 caracteres.
O caso é associado à rede mais frequente entre os casos ligados.

`ExecucaoEntrada`: `{"cliente_id":"citibank","rede":"LK-07","analista":"Ana","passos":[true,true]}`.
Informe um booleano para cada passo da ação e marque todos. Repetir uma execução devolve o mesmo id.
Nenhum sistema externo é acionado.

## Erros

- 404: caso inexistente ou de outro cliente; rede inexistente; reset desativado.
- 422: cliente, entrada ou ação inválidos, ou passos incompletos.
- 503: a IA de extração não respondeu.

## Privacidade e rede

Casos de outras instituições não expõem relato, nome, idade nem valor. Indicadores são mascarados e
seus ids são hashes. Chave Pix de telefone compartilha o vínculo do telefone. Uma rede é acessível por
qualquer cliente, mas os dados de cada caso são filtrados para quem consulta.

O caso raiz recebe nível 1; ligações exatas diretas recebem nível 2, as demais da cadeia nível 3, e
os membros restantes nível 4. Ligações por roteiro aparecem separadamente. O status depende das
execuções do cliente e da data dos casos. O dossiê usa números calculados no backend e texto fixo
quando a IA falha.

Cada caso tem no máximo cinco ligações por roteiro, apenas com casos ainda não ligados por telefone
ou chave. Elas exigem `LLM_EMBEDDINGS_ATIVO=1`; com embeddings desligados ou indisponíveis, o caso
é salvo sem essas ligações.

## Carga

No Supabase SQL Editor, rode `backend/sql/001_schema.sql`, `002_roteiro.sql` e `003_integracao.sql`.
Depois, em `backend/`, rode `python -m scripts.carregar_base --limpar`. A carga tenta gerar embeddings
dos roteiros sintéticos e os grava quando `LLM_EMBEDDINGS_ATIVO=1`. A base vem de `dados/redes.json`;
veja `dados/README.md`. Para usar memória sem Supabase, defina `LOOKOUT_BANCO=memoria`. O reset exige
`DEMO_RESET_ATIVO=1`.
