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
| GET | `/casos/{id}/anexos?cliente_id=` | — | `Anexo[]`: prints do caso, só para o próprio cliente |
| GET | `/redes?cliente_id=` | — | `RedeResumo[]` |
| GET | `/redes/{codigo}?cliente_id=` | — | `Rede` |
| GET | `/redes/{codigo}/dossie?cliente_id=` | — | `Dossie` |
| GET | `/redes/{codigo}/acoes?cliente_id=` | — | `Acao[]` |
| POST | `/acoes/{acao_id}/execucoes` | `ExecucaoEntrada` | 201, `Execucao` |
| POST | `/transacoes` | `TransacaoEntrada` | `{"alerta": Alerta ou null}` |
| GET | `/alertas?cliente_id=` | — | `Alerta[]`, novos primeiro, até 100 |
| POST | `/alertas/{id}/decisao` | `DecisaoEntrada` | `Alerta` |
| POST | `/demo/simular` | — | próxima transação, alerta e restantes, se habilitado |
| POST | `/demo/reset` | — | `{"ok": true}`, se habilitado |

`CasoEntrada`: `cliente_id`, `relato` e, opcionalmente, `nome_vitima` (até 80 caracteres),
`idade_vitima` (0 a 120) e `canal_entrada` (até 40 caracteres). Relato precisa ter ao menos 20 caracteres.
O caso é associado à rede mais frequente entre os casos ligados.

**Prints (opcional):** `CasoEntrada` aceita `prints`, uma lista de até 2 imagens no formato
`{"mime": "image/png", "dados": "<base64>"}`. Tipos aceitos: PNG, JPEG e WebP, até 4 MB cada. `dados` pode vir
como base64 puro ou como data URL (`data:image/png;base64,...`). A IA transcreve cada print e extrai a ficha do
texto e das transcrições juntos (`extrair_relato_com_prints`, da Pessoa 1). Com print, o `relato` pode vir curto
ou vazio. Sem `prints`, nada muda. O `CasoDetalhe` não traz a imagem; ela sai em `GET /casos/{id}/anexos`
como `[{"ordem": 1, "mime": "image/png", "dados": "<base64>"}]`. A tabela é a de `backend/sql/004_anexos.sql`;
sem ela, o caso é criado e só a imagem não fica guardada. Com 2 prints, a resposta pode levar até 30 s.

`ExecucaoEntrada`: `{"cliente_id":"citibank","rede":"LK-07","analista":"Ana","passos":[true,true]}`.
Informe um booleano para cada passo da ação e marque todos. Repetir uma execução devolve o mesmo id.
Nenhum sistema externo é acionado.

## Agente de detecção

`POST /transacoes` recebe `cliente_id`, `transacao_id`, `nome_cliente`, `idade_cliente`, `valor`,
`chave_destino`, `tipo_chave`, `quando`, `valor_medio`, `destinatario_novo` e `pix_ultima_hora`.
Nome, idade, data e valor médio são opcionais; os dois últimos campos têm padrão `false` e `0`.
O agente soma 0,6 por chave em rede, 0,3 por conta do próprio cliente, 0,1 por idade de 60 anos
ou mais, 0,1 por destino novo, 0,15 por valor ao menos três vezes a média e 0,1 por três ou mais
Pix na última hora. O score é limitado a 1: a partir de 0,7 o risco é alto, de 0,4 a 0,69 é médio;
abaixo disso não há alerta. A análise é determinística e não usa LLM.

`POST /alertas/{id}/decisao` recebe `{"cliente_id":"citibank","analista":"Ana","decisao":"confirmar"}`
ou `decisao: "descartar"`. Confirmar cria um caso sem IA; repetir uma decisão retorna o alerta já
decidido. Um alerta de outro cliente retorna 404. `POST /demo/simular` percorre seis transações
fictícias; exige `DEMO_RESET_ATIVO=1`, como o reset. O reset apaga os alertas e reinicia a simulação.
No Supabase, rode também `backend/sql/004_alertas.sql`.

## Erros

- 404: caso inexistente ou de outro cliente; rede inexistente; reset desativado.
- 422: cliente, entrada ou ação inválidos, ou passos incompletos; print inválido, ilegível, acima de 4 MB ou mais de 2.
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
