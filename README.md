# Lookout

O Lookout ajuda analistas de fraude de fintechs a transformar o relato livre de uma vítima de golpe de Pix em uma ficha estruturada (telefone do golpista, chave Pix de destino, valor, data, canal, tipologia e roteiro).
Ele liga casos de clientes diferentes que compartilham o mesmo telefone, a mesma chave Pix ou um roteiro parecido, e mostra a rede sem expor os dados de um cliente para o outro.
A IA só sugere: todo indicador passa por normalização determinística e precisa estar escrito no relato para virar vínculo.

- Contrato da API: [`docs/api.md`](docs/api.md)
- Frontend: [`docs/frontend.md`](docs/frontend.md)
- Como a IA funciona e quando ela erra: [`docs/ia.md`](docs/ia.md)

## Rodar o backend

Requer Python 3.11.

```bash
cd backend
python3.11 -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt     # requirements.txt + pytest e ruff
cp .env.example .env                    # preencha GEMINI_API_KEY e as variáveis do Supabase; nunca versione o .env
uvicorn app.main:app --reload           # http://localhost:8000 (documentação interativa em /docs)
```

O banco é um Supabase com pgvector: aplique `backend/sql/001_schema.sql` e `backend/sql/002_roteiro.sql`.

## Rodar o frontend no modo simulado

Requer Node 22 (ou 20.19+).

```bash
cd frontend
npm ci
npm run dev                             # abra http://localhost:5173/app
```

Com `VITE_USE_MOCK=true` (padrão), a demo inteira roda no navegador, sem backend. Para usar o backend, veja [`docs/frontend.md`](docs/frontend.md) (`VITE_USE_MOCK=false` ou `VITE_API_HTTP=casos,redes`).

## Carregar a demo

`backend/seed/relatos_demo.json` tem 10 relatos **sintéticos**: CPFs gerados com DV válido, UUIDs v4 aleatórios e e-mails em domínios reservados. Com o backend rodando:

```bash
cd backend
python scripts/carregar_demo.py --url http://localhost:8000 --pausa 8
# ou: LOOKOUT_API_URL=http://localhost:8000 python scripts/carregar_demo.py
```

O script envia os relatos na ordem do campo `ordem` para o `POST /casos` e imprime as ligações que a API devolveu. Ele sai com código 1 se algum relato falhar ou se faltar alguma ligação esperada (central-2 → central-1 por telefone, investimento-cpf → central-1 por chave Pix). A pausa entre relatos existe para respeitar a cota do Gemini.

Para a ligação por roteiro aparecer na demo, ligue `LLM_EMBEDDINGS_ATIVO=1` no `backend/.env`. Só faça isso com dados sintéticos (veja [`docs/ia.md`](docs/ia.md)).

## Variáveis de ambiente da IA

Ficam em `backend/.env`, com o modelo em `backend/.env.example`. Valor inválido gera `ErroIA("config")` antes de qualquer chamada ao modelo, e o `POST /casos` responde 503.

| Variável | Padrão | Faixa / valores | Para que serve |
| :-- | :-- | :-- | :-- |
| `GEMINI_API_KEY` | (sem padrão) | obrigatória | Chave do Gemini |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | nome de modelo | Modelo da extração |
| `LLM_MODEL_FALLBACK` | (vazio = sem reserva) | nome de modelo | Modelo de reserva, usado na última vaga do orçamento |
| `LLM_TIMEOUT_S` | `15` | 1 a 120 s | Timeout de cada chamada da extração |
| `LLM_MAX_CHAMADAS` | `3` | 1 a 5 (só dígitos ASCII) | Máximo de requisições por relato, somando correção, repetição sem thinking e reserva |
| `LLM_ORCAMENTO_S` | `30` | 1 a 300 s | Tempo total por relato |
| `LLM_THINKING_LEVEL` | `low` | `minimal`, `low`, `medium`, `high` ou vazio (não envia) | Nível de raciocínio do modelo |
| `LLM_EMBEDDINGS_ATIVO` | desligado | `1`, `true`, `sim`, `s`, `yes`, `on` ligam | Embedding do roteiro (ligação por roteiro) |
| `LLM_EMBEDDING_MODEL` | `gemini-embedding-001` | nome de modelo | Modelo do embedding |
| `LLM_EMBEDDING_TIMEOUT_S` | `8` | 1 a 15 s | Prazo total do embedding (uma tentativa só) |
| `EMBED_DIM` | `768` | precisa ser 768 | Dimensão do vetor; tem de bater com `vector(768)` no SQL |
| `ROTEIRO_LIMIAR` | `0.90` | número (cosseno; sem validação de faixa) | Similaridade mínima para a ligação por roteiro (lido em `app/casos.py`) |

## Testes

```bash
cd backend
pytest -q -m "not integracao"           # o que o CI roda; sem rede
ruff check app/ia tests/test_ia.py      # lint da parte de IA

# Integração (chama o Gemini de verdade; não roda no CI):
set -a && . ./.env && set +a && pytest -m integracao

cd ../frontend
npm test                                # vitest
VITE_API_URL=http://localhost:8000 npm run build
```

O backend falha de propósito se nenhum teste for encontrado (`backend/conftest.py`). Os testes unitários nunca chamam o Gemini.
