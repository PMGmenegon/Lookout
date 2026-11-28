# API do Lookout (contrato · Pessoa 2)

Mudou algo aqui? Avise o time antes do merge. Os modelos citados estão em `backend/app/schemas.py`.

- Base local: `http://localhost:8000`. Documentação interativa em `/docs`.
- Toda rota (menos `/health`) recebe `cliente_id`: `fintech_a` ou `fintech_b`.
- CORS liberado só para `FRONTEND_URL` (aceita várias origens separadas por vírgula).
- Erros sempre no formato `{"detail": "mensagem em português"}`.

## Rotas

| Método | Rota | Entrada | Saída | Estado |
|---|---|---|---|---|
| GET | `/health` | — | `{"ok": true}` | pronta |
| POST | `/casos` | `{"cliente_id": "...", "relato": "..."}` | `201` + `CasoDetalhe` | pronta |
| GET | `/casos/{id}?cliente_id=` | — | `CasoDetalhe` | pronta |
| GET | `/casos/{id}/grafo?cliente_id=` | — | `{"nodes": [...], "edges": [...]}` | pronta |
| GET | `/redes/{caso_id}?cliente_id=` | — | `Rede` | pronta |
| GET | `/redes/{caso_id}/dossie?cliente_id=` | — | `Dossie` | pronta |
| GET | `/redes/{caso_id}/acoes?cliente_id=` | — | `Acao[]` | pronta |
| POST | `/acoes/{acao_id}/execucoes` | `{"cliente_id", "caso_id", "analista", "passos_marcados": [bool]}` | `201` + `Execucao` | pronta |

## Erros

| Código | Quando | `detail` |
|---|---|---|
| 404 | Caso não existe ou é de outro cliente | `Caso não encontrado.` |
| 422 | Relato com menos de 20 caracteres, ou `cliente_id` inválido | `Escreva um pouco mais sobre o que aconteceu.` |
| 503 | A IA falhou depois de todas as tentativas | `A IA demorou para responder. Tente de novo.` |

Relato curto, vazio ou absurdo nunca dá erro 500: a ficha volta com campos vazios e confiança baixa.

## Privacidade entre clientes

Um cliente nunca recebe `relato`, valor nem idade da vítima de um caso de outro cliente. De um caso alheio ele vê só: id curto, motivo da ligação, tipologia, data e o indicador compartilhado mascarado. Nas redes, a instituição alheia aparece como `Outra instituição`, nunca pelo nome.

## `POST /casos`

1. Valida a entrada (422).
2. `extrair(relato, hoje)`; `ErroIA` vira 503.
3. Grava em `casos`.
4. Telefone e chave Pix não nulos: upsert em `indicadores` e vínculo em `caso_indicador`.
5. Ligação exata: outros casos com o mesmo indicador, de qualquer cliente, entram em `ligacoes` com `score = 1.0`. O indicador é o vínculo da Pessoa 1 (`telefone_de_vinculo` e `chave_de_vinculo`): telefone de contato e chave Pix do tipo telefone são o mesmo indicador (motivo `telefone`), e chave de tipo desconhecido não liga.
6. Ligação por roteiro: embedding do `roteiro_resumo` e `casos_roteiro_parecido` com `ROTEIRO_LIMIAR` (padrão 0,90). No máximo 5 ligações por caso, e só com casos ainda não ligados por telefone ou chave. Exige `LLM_EMBEDDINGS_ATIVO=1`; desligado ou com falha, segue sem essa ligação.
7. Devolve `CasoDetalhe` com o filtro de privacidade.

## `GET /casos/{id}/grafo`

- `nodes`: `{id, type: "caso"|"telefone"|"chave_pix"|"roteiro", label, proprio}`. Rótulo de caso: `#a1b2c3 · Fintech A · falsa central`. Telefone sempre mascarado.
- `edges`: `{id, source, target, label: "telefone"|"chave"|"roteiro"}`.
- Casos ligados até profundidade 2. Telefone e chave em comum viram nós; roteiro parecido é aresta direta entre os dois casos.
- Caso de outro cliente aparece como "Outra instituição". O `id` dos nós de indicador é um hash, nunca o valor.
- Sem posições: o front faz o layout.

## `GET /redes/{caso_id}`

Busca em largura nas ligações a partir do caso. `nivel` de cada `CasoRede`:

| Nível | Significado |
|---|---|
| 1 | O próprio caso |
| 2 | Mesmo telefone ou mesma chave do caso |
| 3 | Cadeia de indicadores (ligado a um caso de nível 2 ou 3) |
| 4 | Só pelo roteiro. O caso parecido traz `roteiro_similar_a` e `similaridade`; os casos ligados a ele por telefone ou chave também vêm no nível 4, com esses dois campos `null` |

Caso de outro cliente: `valor` e `idade_vitima` vêm `null` e `instituicao` vem "Outra instituição".

`telefone_id` e `chave_id` vêm `null` quando o relato não trouxe o dado. `dia` e `hora` saem da data do Pix; sem ela, da criação do caso. Sem `rede_codigo` no caso, o `id` da rede é `LK-` mais 4 caracteres do id do caso.

## `GET /redes/{caso_id}/dossie`

Contagens, somas, janelas e tickets são calculados em Python. O Gemini só redige o texto a partir desses números. Cada `Insight` lista evidências que existem na rede. Se o Gemini falhar, o dossiê volta com texto fixo.

## `GET /redes/{caso_id}/acoes`

Modelos fixos em Python preenchidos com os números da rede. Sem LLM.

- `bloqueio` e `coaf` só aparecem se a rede tiver conta do próprio cliente; `rc6` só se houver caso de outra instituição; `operadora` só se houver telefone.
- Somas em reais usam só casos do próprio cliente, mais o que entrou em contas dele.

## `POST /acoes/{acao_id}/execucoes`

Entrada: `{"caso_id", "cliente_id", "analista", "passos_marcados": [bool]}`. Responde 201 com `Execucao`; 422 se a ação não existir nessa rede ou se o número de passos não bater; 404 se o caso não for do cliente.

Grava o registro de decisões na tabela `execucoes`. Não chama nenhum sistema externo: quem executa é o cliente, nos sistemas dele.

## Carga das redes da demo

`backend/scripts/carregar_redes.py` grava 4 redes fictícias (LK-07, LK-11, LK-15 e LK-19), com 24 casos cada, em instituições de A a E. Rode dentro de `backend/`:

```
python -m scripts.carregar_redes            # pode rodar de novo sem duplicar
python -m scripts.carregar_redes --limpar   # apaga os casos da carga antes de gravar
```

Com `LLM_EMBEDDINGS_ATIVO=1` no `.env`, a carga grava também o embedding do roteiro de cada caso. Sem isso, um relato com telefone e chave novos não entra na rede pelo roteiro.

O 25º caso de cada rede é o relato colado na demo. Ele precisa trazer o telefone e a chave do cenário para se ligar à rede:

| Rede | Telefone | Chave |
|---|---|---|
| LK-07 falsa central | (84) 99877-0055 | contato.seguranca@exemplo.com |
| LK-11 falso parente | (81) 98765-0055 | pagamentos.rapidos@exemplo.com |
| LK-15 falso emprego | (83) 99654-0055 | 4f2a9c1e-0000-4c7b-8e21-000000000055 |
| LK-19 falsa venda | (81) 99123-0055 | vendas.imports@exemplo.com |

Valores, idades e contas da carga são simulados.
