# Lookout

Vítimas de golpe de Pix contam o que aconteceu em texto livre, e cada instituição só enxerga os relatos dos próprios clientes. O Lookout transforma o relato numa ficha estruturada (telefone do golpista, chave Pix, valor, horário, canal, tipo de golpe e roteiro) e liga casos de várias instituições que usam o mesmo telefone, a mesma chave Pix ou um roteiro parecido. O analista de fraude vê a rede inteira, decide as ações de contenção e fica com o registro do que foi feito, sem ver os dados das vítimas de outras instituições.

> **Site:** **https://lookout-drab.vercel.app**
>
> **Stack:** React 19 + TypeScript + Vite (frontend) · Python 3.11 + FastAPI (backend) · Google Gemini (extração e embedding) · Supabase (Postgres + pgvector, e login)

**Índice:** [Testar online](#testar-online-2-minutos) · [Rodar localmente sem chaves](#rodar-localmente-sem-chaves-modo-simulado) · [Roteiro de teste](#roteiro-de-teste-guiado) · [Modo completo](#modo-completo-backend-ia-e-supabase) · [Variáveis de ambiente](#variáveis-de-ambiente) · [Testes](#testes-automatizados) · [Como funciona](#como-funciona) · [Pastas](#estrutura-de-pastas) · [Problemas comuns](#problemas-comuns) · [Dados](#dados) · [Equipe](#equipe)

---

## Testar online (2 minutos)

1. Abra **https://lookout-drab.vercel.app**. É a landing page.
2. Clique em **Entrar** (para quem já tem conta), **Cadastrar** (para criar uma) ou **Ver demo**, no topo da página. **Ver demo** leva a **/app**, que também pede login.
3. Depois do login, a aplicação abre em **/app**, na **Caixa de entrada**. Siga o [roteiro de teste guiado](#roteiro-de-teste-guiado).

**Conta para entrar:**

<!-- CONTA DEMO: preencher -->

Para criar sua própria conta em **Cadastrar**, preencha **Nome completo**, **E-mail corporativo**, **Nome da organização**, **Senha** e **Confirmar senha** e clique em **Criar minha conta**. Use uma senha com **pelo menos 8 caracteres, com letra minúscula, letra maiúscula, número e símbolo** (por exemplo, `Lookout#2026`). O formulário aceita senhas mais fracas, mas o Supabase pode recusá-las; nesse caso aparece "Algo deu errado do nosso lado" (veja [Problemas comuns](#problemas-comuns)).

**O que o site em produção usa:**

- **Dados:** a **API real** (`VITE_USE_MOCK=false`). O frontend chama o backend publicado, que extrai a ficha com o Gemini e lê e grava no Supabase. A extração de um relato costuma levar alguns segundos e pode chegar perto de 1 minuto quando há fila no Gemini.
- **Login:** pelo Supabase Auth. Sem conta, **/app** redireciona para **/login**.

Para rodar sem chave nenhuma, use o [modo simulado local](#rodar-localmente-sem-chaves-modo-simulado). Para montar o ambiente completo na sua máquina, veja o [modo completo](#modo-completo-backend-ia-e-supabase).

---

## Rodar localmente sem chaves (modo simulado)

Roda tudo no navegador, com os mesmos dados e telas do site. Não precisa de backend, Gemini nem Supabase, e **não pede login**: sem as variáveis do Supabase, **/app** abre direto.

**Pré-requisitos:**

- **Node.js** 20.19 ou mais novo na série 20, ou 22.12 ou mais novo. Confira com `node --version`.
- **npm**, que vem com o Node. Confira com `npm --version`.
- **git**. Confira com `git --version`.

**Passo a passo** (igual no PowerShell e no macOS/Linux):

```bash
git clone https://github.com/PMGmenegon/Lookout.git
cd Lookout/frontend
npm ci
npm run dev
```

Abra **http://localhost:5173/app**. A landing fica em **http://localhost:5173/**, e o link **Ver demo** também leva a **/app**. O rodapé da aplicação mostra `casos:mock · redes:mock · acoes:mock · demo:mock · alertas:mock`.

Se a porta 5173 já estiver em uso, rode `npm run dev -- --port 5174 --strictPort` e abra **http://localhost:5174/app**.

---

## Roteiro de teste guiado

Vale para o site online (depois do login) e para a execução local. Os nomes abaixo são os que aparecem na tela.

No modo simulado, as respostas são sempre as descritas aqui. Com a API real, a ficha sai do Gemini, então porcentagens, textos e ids podem variar um pouco.

1. **Caixa de entrada.** Em **Novos · 3** estão os relatos de **Maria S.**, **João P.** e **Ana L.**, marcados como **Relato não estruturado**. Acima deles fica a seção **Detectados pelo Lookout**, com o botão **▶ Simular Pix** (passo 9). À esquerda ficam as **Redes ativas** (LK-07, LK-11, LK-19 e LK-15) e a **Base compartilhada** (Citibank e Outras (4)).
2. **Maria: o relato vira ficha.** Clique em **Maria S.** e depois em **Estruturar com IA**. Aparece a **Ficha estruturada**, com a confiança de cada campo em porcentagem: **Telefone do golpista** `+55 83 99812-0050`, **Canal**, **Tipo de golpe**, **Chave Pix**, **Valor**, **Data e hora**, **Apresentou-se como** e **Tipo da chave**. Abaixo vem o roteiro resumido, e logo depois os atalhos **Bloquear contas laranja**, **Abrir MED** e **Ver a rede**.
3. **Casos ligados.** À direita, **Casos ligados diretamente: 4 casos** ("3 em outras instituições · 1 no Citibank"), todos **exato · mesmo telefone · +55 83 9****-0050**. Na linha do tempo, aparece **Faz parte da rede LK-07**.
4. **Mapa da rede LK-07.** Clique em **Ver a rede**, ou em **Abrir rede LK-07** à direita. Você vê:
   - um mapa 2D com símbolos: **Vítima no Citibank**, **Vítima em outra instituição**, **Golpista (telefone)**, **Conta laranja no Citibank**, **Conta recebedora**, **Instituição** e **Contido**;
   - os níveis **1 Caso de hoje**, **2 Mesmo número ou chave**, **3 Toda a cadeia** e **4 Mesmo roteiro (IA)**, e os botões **Aproximar**, **Afastar** e **Centralizar**;
   - **▶ Reproduzir 19 dias** e **Até hoje**, para ver a rede crescer dia a dia;
   - à direita, o resumo da rede: estado (**crescendo**), vítimas, valor perdido no Citibank e contas laranja no Citibank. Clique num ponto do mapa para ver com quem ele se liga.
5. **Ações.** Clique em **Abrir ações da rede**. As ações aparecem em **Proteger agora** e **Desmontar a rede**; algumas estão marcadas como **roadmap**.
   - Na primeira ação (**Bloqueio cautelar das 2 contas laranja no Citibank**), clique em **Decidir: executar agora**. A ação passa para **executada**.
   - O painel **Contenção da rede LK-07** passa de **0 de 9 frentes** para **1 de 9 frentes**, e a decisão entra em **Registro**, com o horário.
   - Os passos, a base legal e o documento pronto ficam em **Como executar · base legal · documento**.
   - O estado de cada rede (**crescendo**, **ativa**, **em contenção** ou **contida**) aparece na lista **Redes ativas**.
6. **João: mesmo telefone.** Volte à **Caixa de entrada**, clique em **João P.** e em **Estruturar com IA**. Ele liga à LK-07 pelo **mesmo telefone** da Maria: são 4 casos, ou 5 se a Maria já tiver sido estruturada, porque ela também entra na lista. A chave Pix do João (`+55 11 98765-0012`, tipo **Celular**) não aparece em nenhum outro caso e, por isso, não gera ligação.
7. **Ana: só pelo roteiro.** Clique em **Ana L.** e em **Estruturar com IA**. O telefone e a chave dela são diferentes, então ela se liga só por **roteiro parecido**: Maria 87%, João 84% e dois casos da LK-07 com 83% e 82%. A linha do tempo mostra **A IA reconheceu o mesmo roteiro em 4 casos**.
   - Se a Maria e o João ainda não tiverem sido estruturados, aparecem só os casos da base.
   - No modo completo, essa ligação só existe com `LLM_EMBEDDINGS_ATIVO=1` (veja [Ligação por roteiro](#ligação-por-roteiro-ana)).
8. **Anexar print.** Clique em **+ Novo relato**, cole um texto no campo "Cole aqui o relato…" e use **Anexar print** (PNG, JPEG ou WebP; até 2 prints de 4 MB cada). A miniatura aparece. Depois clique em **Estruturar com IA**: o registro mostra "1 print".
   - No modo simulado, a imagem é só anexada e não é lida.
   - No modo completo, o backend transcreve os prints com o Gemini e junta o texto ao relato.
9. **Pix suspeitos (agente).** Na **Caixa de entrada**, clique em **▶ Simular Pix**. O botão vira **❚❚ Pausar** e, em cerca de 30 segundos, chegam 3 Pix em **Detectados pelo Lookout**:
   - **Rita M.**: Pix de R$ 2.300, LK-07, **risco alto**;
   - **Jorge A.**: Pix de R$ 1.900, LK-07, **risco alto**;
   - **Irene G.**: Pix de R$ 4.000, **risco médio**.

   Clique num deles para ver **Por que o Lookout desconfiou** e decida com **Confirmar golpe e segurar o Pix** ou **Descartar**. O item confirmado fica marcado como **confirmado**. Com a API real, o botão depende de `DEMO_RESET_ATIVO=1` no backend.
10. **Privacidade entre instituições.** Na lista de casos ligados, clique num caso marcado como **Outra instituição**. O painel mostra só o número do caso, **Instituição: Outra instituição**, **Golpe** e **Ligação**, com o aviso "Relato e dados da vítima ficam com a outra instituição. Você vê só o que liga os casos." Relato, valor, idade e nome da vítima de outra instituição não aparecem em nenhuma tela. Só os casos do Citibank, como **Rita M.**, mostram o nome.
11. **Tema claro e escuro.**
    - Na landing, use o botão de sol e lua no topo, que diz **Ativar modo claro** ou **Ativar modo escuro**.
    - Na aplicação, use o botão de lua e sol ao lado de **Citibank**, no canto inferior esquerdo, que diz **Mudar para o modo escuro** ou **Mudar para o modo claro**.
    - A escolha fica salva no navegador.
12. **Recomeçar.** **Reiniciar demo**, no canto inferior esquerdo, volta tudo ao estado inicial.

---

## Modo completo: backend, IA e Supabase

Neste modo o frontend chama a API, a API extrai a ficha com o Gemini e grava no Supabase.

Para testar só a IA, sem Supabase, pule para [Backend](#backend) e use `LOOKOUT_BANCO=memoria`: o backend sobe já com a base da demo carregada em memória.

### Supabase

1. **Crie o projeto** em https://supabase.com, com **New project**.
2. **Ative o pgvector.** Em **Database → Extensions**, ligue a extensão **vector**. O primeiro SQL também tenta ativá-la, com `create extension if not exists vector`.
3. **Rode os SQL de `backend/sql/`, nesta ordem, no SQL Editor:** abra cada arquivo, cole o conteúdo e clique em **Run**.

   | Ordem | Arquivo | O que faz |
   | :-- | :-- | :-- |
   | 1 | `001_schema.sql` | Tabelas `casos`, `indicadores`, `caso_indicador`, `ligacoes` e `execucoes`, com RLS ligado |
   | 2 | `002_roteiro.sql` | Função `casos_roteiro_parecido`, usada na ligação por roteiro |
   | 3 | `003_integracao.sql` | Ids de cliente (`citibank`, `inst_b`…), colunas novas e tabela `redes` |
   | 4 | `004_alertas.sql` | Tabela `alertas`, do agente de Pix suspeito |
   | 5 | `004_anexos.sql` | Tabela `caso_anexos`, dos prints |

   Os dois arquivos `004` dependem só da tabela `casos` e podem rodar em qualquer ordem entre si, desde que depois do 001, do 002 e do 003. Todos podem ser rodados de novo sem duplicar nada.
4. **Configure o Auth**, necessário só se o frontend for usar login. Em **Authentication → Sign In / Providers → Email**:
   - deixe **Allow new users to sign up** ligado;
   - para a demo, desligue **Confirm email**, para a conta funcionar sem precisar clicar no e-mail de confirmação.
5. **Copie as chaves.** O botão **Connect**, no topo do painel, mostra a URL e as chaves; elas também ficam em **Project Settings → API Keys** e **Project Settings → Data API**:
   - **Project URL:** vai em `SUPABASE_URL` (backend) e `VITE_SUPABASE_URL` (frontend).
   - **service_role / secret key:** **só no backend**, em `SUPABASE_SERVICE_KEY`. Ela ignora o RLS: nunca coloque no frontend.
   - **publishable / anon key:** **só no frontend**, em `VITE_SUPABASE_PUBLISHABLE_KEY`.

### Gemini

1. Gere uma chave em **https://aistudio.google.com/apikey** e coloque em `GEMINI_API_KEY`.
2. No plano gratuito, use o modelo que já vem no `.env.example`: `LLM_MODEL=gemini-3.5-flash-lite`.
3. **Tempo da extração:** nos testes, ela levou de 5 a 9 segundos por relato. Com a fila do plano gratuito, pode chegar perto de 1 minuto. O limite por relato é `LLM_ORCAMENTO_S`, de 30 s por padrão. Se ele estourar, a API responde **503**; aumente esse valor, até 300 s.

### Backend

Requer **Python 3.11**, a versão que o CI usa.

**Windows (PowerShell):**

```powershell
cd Lookout\backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
notepad .env        # preencha GEMINI_API_KEY, SUPABASE_URL e SUPABASE_SERVICE_KEY
uvicorn app.main:app --reload
```

**macOS / Linux:**

```bash
cd Lookout/backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
nano .env           # preencha GEMINI_API_KEY, SUPABASE_URL e SUPABASE_SERVICE_KEY
uvicorn app.main:app --reload
```

A API sobe em **http://localhost:8000**. Abra **http://localhost:8000/docs** para ver e testar todas as rotas, e **http://localhost:8000/health** deve responder `{"ok":true}`.

**Sem Supabase (banco em memória):** no `.env`, defina `LOOKOUT_BANCO=memoria` e deixe `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` vazias. O backend sobe com `dados/redes.json` já carregado: as 4 redes, com 24 casos cada. O `POST /casos` continua precisando da `GEMINI_API_KEY`. Os dados somem quando o servidor para.

O backend lê o `.env` da pasta atual, então rode o `uvicorn` de dentro de `backend/`.

### Carregar os dados da demo

**Com Supabase:** com o `.env` preenchido e o ambiente virtual ativo, rode em `backend/`:

```bash
python -m scripts.carregar_base --limpar
```

- **O que carrega:** a base fictícia de `dados/redes.json`, com 4 redes (LK-07, LK-11, LK-19, LK-15), 98 casos e as execuções iniciais que deixam a LK-19 "em contenção" e a LK-15 "contida". As datas são relativas ao dia da carga, então rode no dia da demo.
- **O que aparece no fim:** uma linha por rede, como `LK-07 · Falsa central: 24 casos.`.
- **O que o `--limpar` apaga:** a carga anterior, as execuções e os indicadores órfãos. Os casos criados pela API não são apagados.
- **Aviso sobre embedding:** se aparecer `AVISO: sem embedding do roteiro…`, os casos da base ficaram sem vetor de roteiro. Ligue `LLM_EMBEDDINGS_ATIVO=1` no `.env` e rode de novo, para a [Ana](#ligação-por-roteiro-ana) se ligar aos casos da base.
- **Com `LOOKOUT_BANCO=memoria`:** não precisa desse passo, porque a base já sobe carregada.

**Opcional: 12 relatos sintéticos pela API** (`backend/seed/relatos_demo.json`, diferentes da Maria, do João e da Ana). Com a API rodando, rode em `backend/`:

```bash
python scripts/carregar_demo.py --url http://localhost:8000 --pausa 8
```

O script envia cada relato ao `POST /casos`, imprime as ligações que a API devolveu e termina com `12/12 relatos carregados em http://localhost:8000`. Ele sai com erro se faltar alguma ligação esperada. Leva cerca de 2 minutos, por causa da pausa entre relatos, que respeita a cota do Gemini.

### Ligar o frontend à API

Em `frontend/`, crie o arquivo `.env.local`:

**Windows (PowerShell):**

```powershell
cd Lookout\frontend
Set-Content .env.local "VITE_USE_MOCK=false`nVITE_API_URL=http://localhost:8000"
npm run dev
```

**macOS / Linux:**

```bash
cd Lookout/frontend
printf 'VITE_USE_MOCK=false\nVITE_API_URL=http://localhost:8000\n' > .env.local
npm run dev
```

O Vite só lê o `.env.local` ao iniciar. Se ele já estava rodando, pare com Ctrl+C e rode `npm run dev` de novo. Em seguida:

- O rodapé da aplicação passa a mostrar `casos:http · redes:http · acoes:http · demo:http · alertas:http`.
- O [roteiro de teste](#roteiro-de-teste-guiado) funciona igual, agora com extração real.
- **Login no `/app`:** para exigi-lo também localmente, acrescente `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` ao `.env.local`.
- **CORS:** o backend libera `http://localhost:5173` por padrão. Se o frontend estiver em outra porta, defina no `backend/.env` `FRONTEND_URL=http://localhost:5173,http://localhost:5174` e reinicie o backend.

### Ligação por roteiro (Ana)

A ligação por roteiro usa um embedding que fica **desligado por padrão**. Para ligar, coloque `LLM_EMBEDDINGS_ATIVO=1` no `backend/.env` e reinicie o backend. Com isso:

- a Ana passa a se ligar à Maria e ao João, se eles já tiverem sido enviados;
- com Supabase, ela também se liga aos casos da base, desde que eles tenham sido carregados com o embedding ligado.

O que vai para o embedding é só o fingerprint da ficha, feito de rótulos (canal, tipo de golpe, quem o golpista finge ser e ação pedida), nunca o texto do relato. Detalhes em [`docs/ia.md`](docs/ia.md).

### Agente de Pix suspeito pela API

Na tela, o agente aparece na **Caixa de entrada** (passo 9 do [roteiro](#roteiro-de-teste-guiado)). Para chamar a API direto, coloque `DEMO_RESET_ATIVO=1` no `backend/.env` e use **http://localhost:8000/docs**, que funciona igual em qualquer sistema:

1. `POST /demo/simular`: cada chamada envia uma das 6 transações fictícias. Chame 6 vezes. Três delas geram alerta: dois de risco **alto**, ligados à LK-07, e um **médio**. Na 7ª chamada, a resposta traz `"restantes": 0`.
2. `GET /alertas` com `cliente_id=citibank`: lista os 3 alertas, com `status: "novo"`.
3. `POST /alertas/{alerta_id}/decisao` com o corpo `{"cliente_id": "citibank", "analista": "Seu nome", "decisao": "confirmar"}` (ou `"descartar"`). Confirmar cria um caso sem IA e devolve `status: "confirmado"` e o `caso_id`.
4. `POST /demo/reset` limpa alertas, casos criados pela API e execuções, e reinicia a simulação. **Não use em um banco com dados que importam.**

### O que acontece quando algo falta

| Situação | Resposta do `POST /casos` | O caso fica gravado? |
| :-- | :-- | :-- |
| A extração falha: Gemini fora do ar, cota esgotada, `GEMINI_API_KEY` ausente ou inválida, ou orçamento de tempo estourado | **503** | Não |
| A extração passa, mas falta a configuração do Supabase ou o banco recusa a gravação | **500** | Não |
| O caso é gravado e uma falha acontece depois, ao gravar as ligações | **500** | **Sim**, possivelmente sem as ligações |

Uma falha no embedding do roteiro não derruba a requisição: o caso fica só sem a ligação por roteiro. Contrato completo da API: [`docs/api.md`](docs/api.md). Integração entre frontend e backend: [`docs/integracao.md`](docs/integracao.md). Detalhes do frontend: [`docs/frontend.md`](docs/frontend.md).

---

## Variáveis de ambiente

Nenhuma chave real fica no repositório: `.env` e `.env.local` estão no `.gitignore`, e o CI falha se encontrar um `.env` versionado.

### `backend/.env` (modelo em `backend/.env.example`)

| Variável | Obrigatória? | Exemplo | Para que serve | Onde conseguir |
| :-- | :-- | :-- | :-- | :-- |
| `GEMINI_API_KEY` | Sim, para `POST /casos` | (sua chave) | Extração da ficha, transcrição de prints, embedding e dossiê | https://aistudio.google.com/apikey |
| `SUPABASE_URL` | Sim, exceto com `LOOKOUT_BANCO=memoria` | `https://xxxx.supabase.co` | Banco de dados | Supabase → Project Settings → Project URL |
| `SUPABASE_SERVICE_KEY` | Sim, exceto com `LOOKOUT_BANCO=memoria` | (chave service_role/secret) | Acesso do backend ao banco, ignorando o RLS | Supabase → Project Settings → API Keys |
| `LOOKOUT_BANCO` | Não | `memoria` | Roda sem Supabase, com `dados/redes.json` em memória | — |
| `LOOKOUT_DADOS` | Não | `../dados/redes.json` | Outro arquivo de base para a carga e para o modo em memória | — |
| `FRONTEND_URL` | Não | `http://localhost:5173,http://localhost:5174` | Origens liberadas no CORS, separadas por vírgula. Padrão: `http://localhost:5173` | — |
| `DEMO_RESET_ATIVO` | Não | `1` | Libera `POST /demo/reset` e `POST /demo/simular` (sem ele: 404) | — |
| `LLM_MODEL` | Não | `gemini-3.5-flash-lite` | Modelo da extração | `.env.example` |
| `LLM_MODEL_FALLBACK` | Não | (vazio) | Modelo de reserva, na última tentativa | — |
| `LLM_TIMEOUT_S` | Não | `15` | Timeout de cada chamada, de 1 a 120 s | — |
| `LLM_MAX_CHAMADAS` | Não | `3` | Máximo de chamadas da extração por relato, de 1 a 5 | — |
| `LLM_ORCAMENTO_S` | Não | `30` | Tempo total da extração por relato, de 1 a 300 s | — |
| `LLM_THINKING_LEVEL` | Não | `low` | `minimal`, `low`, `medium`, `high` ou vazio | — |
| `LLM_EMBEDDINGS_ATIVO` | Não | `1` | Liga o embedding do roteiro (padrão: desligado) | — |
| `LLM_EMBEDDING_MODEL` | Não | `gemini-embedding-001` | Modelo do embedding | — |
| `LLM_EMBEDDING_TIMEOUT_S` | Não | `8` | Prazo do embedding, de 1 a 15 s | — |
| `EMBED_DIM` | Não | `768` | Precisa ser 768, como `vector(768)` no SQL | — |
| `ROTEIRO_LIMIAR` | Não | `0.90` | Similaridade mínima para a ligação por roteiro | — |
| `LOOKOUT_API_URL` | Não | `http://localhost:8000` | URL usada pelo `scripts/carregar_demo.py` se não houver `--url` | — |

Um valor inválido nas variáveis `LLM_*` faz o `POST /casos` responder 503 antes de chamar o modelo. Os detalhes de cada uma estão em [`docs/ia.md`](docs/ia.md).

### `frontend/.env.local` (modelo em `frontend/.env.example`)

Sem esse arquivo, o frontend roda no modo simulado e sem login.

| Variável | Obrigatória? | Exemplo | Para que serve | Onde conseguir |
| :-- | :-- | :-- | :-- | :-- |
| `VITE_USE_MOCK` | Não | `false` | `false` usa a API em tudo; qualquer outro valor, ou ausente, usa o modo simulado | — |
| `VITE_API_URL` | Com `VITE_USE_MOCK=false` | `http://localhost:8000` | Endereço da API | URL do backend |
| `VITE_API_HTTP` | Não | `casos,redes` | Com o modo simulado ligado, manda só esses grupos para a API (`casos`, `redes`, `acoes`, `demo`) | — |
| `VITE_SUPABASE_URL` | Não, só para exigir login | `https://xxxx.supabase.co` | Supabase Auth | Supabase → Project Settings → Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Não, só para exigir login | (chave publishable) | Supabase Auth. **Nunca use a service_role aqui** | Supabase → Project Settings → API Keys |
| `VITE_CLIENTE_ID` | Não | `citibank` | Instituição de quem usa a tela | `citibank` (padrão), `inst_b`… |
| `VITE_CLIENTE_NOME` | Não | `Citibank` | Nome mostrado na tela | — |

---

## Testes automatizados

**Backend**, em `backend/`, com o ambiente virtual ativo:

```bash
pytest -q -m "not integracao"           # o mesmo que o CI roda; sem rede, sem chaves
ruff check . --select E9,F63,F7,F82     # erros graves, como no CI
```

- **Integração:** os testes marcados com `integracao` chamam o Gemini de verdade e não rodam no CI. Eles exigem a `GEMINI_API_KEY` exportada no terminal; não basta estar no `.env`. Com ela preenchida no `backend/.env`:

  ```powershell
  # Windows (PowerShell)
  Get-Content .env | ForEach-Object { if ($_ -match '^([A-Z_]+)=(.*)$') { Set-Item "env:$($Matches[1])" $Matches[2] } }
  pytest -m integracao
  ```

  ```bash
  # macOS / Linux
  set -a && . ./.env && set +a && pytest -m integracao
  ```
- **Conflito com o `FRONTEND_URL`:** se o seu `.env` tiver um `FRONTEND_URL` sem `http://localhost:5173`, o teste `test_cors_libera_o_front` falha. Inclua essa origem na lista ou rode os testes sem o `.env`.

**Frontend**, em `frontend/`:

```bash
npm test          # vitest
npm run build     # verificação de tipos (tsc) + build de produção
```

**O que o CI roda** (`.github/workflows/ci.yml`) em cada pull request e push na `main`:

- **backend:** Python 3.11, `pip install -r requirements.txt ruff pytest`, `ruff check . --select E9,F63,F7,F82`, `python -c "import app.main"` e `pytest -q -m "not integracao"`;
- **frontend:** Node 20, `npm ci` e `npm run build`;
- **segredos:** falha se houver `.env` versionado ou algo com cara de chave de API no código.

---

## Como funciona

```text
relato da vítima (texto + até 2 prints)
        │
        ▼
 IA extrai a ficha ─────────── Gemini, JSON em schema fixo; só sugere
        │
        ▼
 normalização ──────────────── telefone em E.164, CPF/CNPJ com dígito verificador,
        │                      UUID canônico; o valor precisa estar escrito no relato
        ▼
 indicadores ───────────────── telefone e chave Pix do golpista
        │
        ▼
 ligações ──────────────────── mesmo telefone ou mesma chave = exata;
        │                      roteiro parecido (embedding ≥ 0,90) = "a revisar"
        ▼
 rede ──────────────────────── casos ligados entre instituições, no mapa e na linha do tempo
        │
        ▼
 ações ─────────────────────── playbooks fixos; o analista marca os passos e registra
```

- **A IA só sugere; o código decide.** Telefone e chave Pix só viram indicador se estiverem escritos no relato e forem do golpista. A normalização é determinística. Nenhuma ação é executada automaticamente: o Lookout só grava o registro das decisões do analista.
- **Privacidade entre instituições.** De um caso de outra instituição, o analista vê só o número do caso, o tipo de golpe, a data, o motivo da ligação e o indicador mascarado (por exemplo, `+55 83 9****-0050`). Relato, valor, idade e nome da vítima ficam com a instituição de origem. Para a ligação por roteiro, só o fingerprint de rótulos é comparado.

Mais detalhes: [`docs/ia.md`](docs/ia.md) (o que a IA faz e quando ela erra) e [`docs/api.md`](docs/api.md) (contrato da API).

---

## Estrutura de pastas

| Pasta | O que tem |
| :-- | :-- |
| `frontend/` | Aplicação web (React + Vite): landing, login e cadastro, e `/app` (caixa de entrada, Pix suspeitos, mapa da rede, ações) |
| `frontend/src/api/mock/` | Modo simulado: gera as respostas da API no navegador |
| `backend/` | API em FastAPI |
| `backend/app/ia/` | Extração com o Gemini, normalização, embedding e leitura de prints |
| `backend/sql/` | SQL do Supabase, em ordem de execução |
| `backend/scripts/` | `carregar_base` (base da demo), `carregar_demo` (12 relatos pela API) e `demo_imagem` (experimento com print) |
| `backend/seed/` | Relatos sintéticos usados pelo `carregar_demo` |
| `backend/tests/` | Testes do backend (pytest) |
| `dados/` | `redes.json` (base fictícia das 4 redes) e `relatos_demo.json` (Maria, João e Ana) |
| `docs/` | Documentação: API, IA, frontend, integração e documento do projeto |
| `.github/workflows/` | CI |

---

## Problemas comuns

| Problema | Solução |
| :-- | :-- |
| **A porta 5173 já está em uso**, ou http://localhost:5173 abre outro programa | `npm run dev -- --port 5174 --strictPort` e abra http://localhost:5174/app. Com a API, inclua essa porta em `FRONTEND_URL` no `backend/.env`. |
| **`npm ci` reclama da versão do Node** (`EBADENGINE`) ou o build falha | Instale o Node 20.19 ou mais novo na série 20, ou o 22.12 ou mais novo, em https://nodejs.org, e confira com `node --version`. |
| **`npm ci` falha com `EPERM` no Windows** | Algum `npm run dev` ainda está rodando na mesma pasta e travando o `esbuild.exe`. Pare com Ctrl+C e rode de novo. |
| **`py -3.11` não encontra o Python no Windows** | Instale o Python 3.11 (https://www.python.org/downloads/ ou `winget install Python.Python.3.11`) e confira com `py -0`. |
| **`Activate.ps1` é bloqueado** ("running scripts is disabled") | Rode `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` no mesmo PowerShell e ative de novo. |
| **Erro de fuso** `No time zone found with key America/Fortaleza` | O Windows não traz a base de fusos. O pacote `tzdata` já está no `requirements.txt`: confira se rodou `pip install -r requirements-dev.txt` com o ambiente virtual ativo. |
| **`POST /casos` responde 503** | A extração falhou: confira a `GEMINI_API_KEY`. No plano gratuito, a cota por minuto acaba rápido, então espere um pouco e tente de novo. Se o tempo estourou, aumente `LLM_ORCAMENTO_S`. |
| **`POST /casos` responde 500** | Falta `SUPABASE_URL` ou `SUPABASE_SERVICE_KEY`, ou os SQL não foram rodados. Para testar sem banco, use `LOOKOUT_BANCO=memoria`. |
| **No cadastro aparece "Algo deu errado do nosso lado"** | Veja em Supabase → **Logs → Auth**. Costuma ser `Email signups are disabled` (ligue **Allow new users to sign up**) ou senha fora da regra (use minúscula, maiúscula, número e símbolo, com 8 ou mais caracteres). |
| **A tela não carrega os dados com a API, e o console mostra erro de CORS** | A origem do frontend precisa estar em `FRONTEND_URL` no `backend/.env`. Reinicie o backend depois de mudar. |
| **A tela continua no modo simulado** mesmo com `.env.local` | O Vite só lê o arquivo ao iniciar: pare o `npm run dev` e rode de novo. Confira se o arquivo está em `frontend/` e se `VITE_API_URL` aponta para a API (`http://localhost:8000`). |
| **A Ana não se liga a nenhum caso no modo completo** | Ligue `LLM_EMBEDDINGS_ATIVO=1` e reinicie o backend. Com Supabase, rode o `carregar_base --limpar` de novo com essa opção ligada. |
| **`test_cors_libera_o_front` falha localmente** | Seu `.env` tem um `FRONTEND_URL` sem `http://localhost:5173`. Inclua essa origem. |

---

## Dados

- **Tudo é fictício.** Os telefones terminam entre 0000 e 0099, os e-mails usam `@exemplo.com` (ou domínios reservados, como `example.com`, no seed do backend) e os nomes são inventados.
- **Nenhum sistema externo é chamado.** O Lookout não chama nenhum sistema do Banco Central (Pix, MED, DICT) nem de outras instituições. As ações são modelos de playbook; executar uma ação só grava o registro da decisão do analista.
- **Instituições da demo:** `citibank` (a instituição de quem usa a tela) e `inst_b` a `inst_e` (as outras).

---

## Equipe

- Roberto Honorato
- Caio Queiroz
- Leonardo Alves
- Pedro Menegon

<!-- PAPÉIS: preencher -->

---

## Envio de casos pelos jurados

Para testar a chegada de novos casos em tempo real, acesse a interface de submissão:

**https://lookout-drab.vercel.app/enviar**

Cole um relato fictício de vítima de golpe de Pix, preencha os campos opcionais (nome, idade, canal) e clique em "Estruturar com IA". O caso vai aparecer na caixa de entrada da demo e, se compartilhar telefone ou chave Pix com casos já existentes, as ligações aparecem na hora.

> Essa interface é intencionalmente simples: ela existe só para que os jurados possam injetar casos de teste durante a apresentação. Na prática, quem envia os relatos é o próprio sistema do banco — pelo chat do app, agência ou central de atendimento —, com uma integração direta à API do Lookout.
