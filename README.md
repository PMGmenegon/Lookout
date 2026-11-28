# Lookout

O Lookout ajuda analistas de fraude de fintechs a transformar o relato livre de uma vítima de golpe de Pix em uma ficha estruturada (telefone do golpista, chave Pix de destino, valor, data, canal, tipologia e roteiro).
Ele liga casos de clientes diferentes que compartilham o mesmo telefone, a mesma chave Pix ou um roteiro parecido, e mostra a rede sem expor os dados de um cliente para o outro.
A IA só sugere: todo indicador passa por normalização determinística e precisa estar escrito no relato para virar vínculo.

## Percurso do jurado (5 minutos)

> **Este caminho é o modo simulado, com dados sintéticos.** Ele roda inteiro no navegador e **não precisa de backend, de chaves (Gemini ou Supabase) nem de carregar o seed.**

Requer Node.js 20.19.0 ou superior na série 20.x, ou Node.js 22.12.0 ou superior.

```bash
cd frontend && npm ci && npm run dev
```

1. Abra **http://localhost:5173/app**.
2. Clique no relato de **Maria S.**
3. Clique em **"Estruturar com IA"**.
4. Veja a ficha estruturada (telefone, chave Pix, valor, tipologia, confiança por campo) e os casos ligados.
5. Clique em **"Abrir rede LK-07 em 3D"**.

No modo simulado (`VITE_USE_MOCK=true`, o padrão, com `VITE_API_HTTP` vazio ou ausente), o frontend usa só dados sintéticos locais e gera as respostas no navegador (`frontend/src/api/mock/`). Não chama o backend, o Gemini nem o Supabase.

Mais sobre o frontend: [`docs/frontend.md`](docs/frontend.md) · Contrato da API: [`docs/api.md`](docs/api.md) · Como a IA funciona e quando ela erra: [`docs/ia.md`](docs/ia.md)

## Opcional: backend e IA reais

Esta seção é separada do percurso acima e **não é necessária para a demo**.

**O que ela exige:**

- uma `GEMINI_API_KEY` válida;
- um projeto Supabase com pgvector, com `backend/sql/001_schema.sql`, `002_roteiro.sql` e `003_integracao.sql` aplicados, e `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` preenchidas no `backend/.env`, junto com `GEMINI_API_KEY`.

**Como o `POST /casos` falha quando algo falta** (a ordem é: extração → gravação do caso → gravação das ligações):

| Situação | Resposta | O caso fica gravado? |
| :-- | :-- | :-- |
| A extração falha (Gemini fora do ar, cota, `GEMINI_API_KEY` ausente ou inválida) | **503** | Não |
| A extração passa, mas falta a configuração do Supabase (ou o banco recusa a gravação do caso) | **500** | Não |
| O caso é gravado e uma falha acontece depois, na gravação das ligações por telefone ou chave | **500** | **Sim**, já inserido, possivelmente sem as ligações |

Uma falha na ligação por roteiro (embedding) não derruba a requisição: o caso segue sem essa ligação.

**Experimento de relato com print (terminal):** com as dependências do backend instaladas e `GEMINI_API_KEY` no `backend/.env`, rode `python -m scripts.demo_imagem` em `backend/`. Ele usa um relato e um print sintéticos incluídos, sem servidor ou Supabase, e não altera o percurso do jurado.

### Rodar o backend

Requer Python 3.11.

```bash
cd backend
python3.11 -m venv .venv
. .venv/bin/activate
pip install -r requirements-dev.txt     # requirements.txt + pytest e ruff
cp .env.example .env                    # preencha GEMINI_API_KEY e as variáveis do Supabase; nunca versione o .env
uvicorn app.main:app --reload           # http://localhost:8000 (documentação interativa em /docs)
```

### Carregar a demo na API real

`backend/seed/relatos_demo.json` tem 10 relatos **sintéticos**: CPFs gerados com DV válido, UUIDs v4 aleatórios e e-mails em domínios reservados. Com o backend rodando:

```bash
cd backend
python scripts/carregar_demo.py --url http://localhost:8000 --pausa 8
# ou: LOOKOUT_API_URL=http://localhost:8000 python scripts/carregar_demo.py
```

O script envia os relatos na ordem do campo `ordem` para o `POST /casos` e imprime as ligações que a API devolveu. Ele sai com código 1 se algum relato falhar ou se faltar alguma ligação esperada (central-2 → central-1 por telefone, investimento-cpf → central-1 por chave Pix). A pausa entre relatos existe para respeitar a cota do Gemini.

Para a ligação por roteiro aparecer, ligue `LLM_EMBEDDINGS_ATIVO=1` no `backend/.env`. O texto enviado ao embedding é o fingerprint da ficha, só com rótulos (canal, tipo de golpe, quem o golpista finge ser e ação pedida), nunca o resumo livre. O limiar só foi medido com o seed sintético, então ligue apenas com esses dados (veja [`docs/ia.md`](docs/ia.md)).

### Opcional: ligar o frontend à API

Com o backend configurado como acima, carregue `dados/redes.json` com `python -m scripts.carregar_base`
no diretório `backend/`. Em `frontend/.env.local`, defina:

```dotenv
VITE_USE_MOCK=false
VITE_API_URL=http://localhost:8000
```

Inicie ou reinicie o Vite. Se a API estiver em outro endereço, ajuste `VITE_API_URL` (o padrão é
`http://localhost:8000`). O frontend usa `citibank` como cliente padrão e chama apenas a API
do Lookout; é o backend que chama o Gemini na extração e lê e grava no Supabase. Mantenha as
credenciais só no backend. Veja [`docs/integracao.md`](docs/integracao.md) para a alternativa em memória.

## Variáveis de ambiente da IA

Ficam em `backend/.env`, com o modelo em `backend/.env.example`. Valor inválido gera `ErroIA("config")` antes de qualquer chamada ao modelo, e o `POST /casos` responde 503.

| Variável | Padrão | Faixa / valores | Para que serve |
| :-- | :-- | :-- | :-- |
| `GEMINI_API_KEY` | (sem padrão) | obrigatória | Chave do Gemini |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | nome de modelo | Modelo da extração |
| `LLM_MODEL_FALLBACK` | (vazio = sem reserva) | nome de modelo | Modelo de reserva, usado na última vaga do orçamento |
| `LLM_TIMEOUT_S` | `15` | 1 a 120 s | Timeout de cada chamada da extração |
| `LLM_MAX_CHAMADAS` | `3` | 1 a 5 (só dígitos ASCII) | Máximo de requisições da extração por relato, somando correção, repetição sem thinking e reserva |
| `LLM_ORCAMENTO_S` | `30` | 1 a 300 s | Tempo total da extração por relato |
| `LLM_THINKING_LEVEL` | `low` | `minimal`, `low`, `medium`, `high` ou vazio (não envia) | Nível de raciocínio do modelo |
| `LLM_EMBEDDINGS_ATIVO` | desligado | `1`, `true`, `sim`, `s`, `yes`, `on` ligam | Embedding do fingerprint da ficha (só rótulos, nunca o resumo livre) para a ligação por roteiro; +1 chamada por relato quando ligado |
| `LLM_EMBEDDING_MODEL` | `gemini-embedding-001` | nome de modelo | Modelo do embedding |
| `LLM_EMBEDDING_TIMEOUT_S` | `8` | 1 a 15 s | Prazo total do embedding (uma tentativa só) |
| `EMBED_DIM` | `768` | precisa ser 768 | Dimensão do vetor; tem de bater com `vector(768)` no SQL |
| `ROTEIRO_LIMIAR` | `0.90` | número (cosseno; sem validação de faixa) | Similaridade mínima para a ligação por roteiro (lido em `app/casos.py`) |

## Testes

```bash
cd backend
pytest -q -m "not integracao"           # o que o CI roda; sem rede (468 testes na main)
ruff check app/ia tests/test_ia.py      # lint da parte de IA

# Integração (chama o Gemini de verdade; não roda no CI):
set -a && . ./.env && set +a && pytest -m integracao

cd ../frontend
npm test                                # vitest
VITE_API_URL=http://localhost:8000 npm run build
```

O backend falha de propósito se nenhum teste for encontrado (`backend/conftest.py`). Os testes unitários nunca chamam o Gemini.
