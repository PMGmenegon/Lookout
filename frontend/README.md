# Lookout · frontend

Frontend único em **React + TypeScript + Vite**. A landing em `/` é puramente visual e não usa backend, APIs, variáveis de ambiente ou segredos. A ficha e o grafo são ilustrações com dados fictícios, não integrações funcionais com Pix, MED, DICT ou Banco Central.

As telas de autenticação ficam em `/login`, `/cadastro`, `/recuperar-senha` e `/redefinir-senha`. Os links **Entrar** e **Criar conta** da landing abrem `/login` e `/cadastro`, e o botão **Quero participar do piloto** (herói e seção final) abre `/cadastro`. Nas telas de autenticação, o wordmark e o link **← Voltar ao site** voltam para `/`. Com Supabase Auth configurado, `/app` exige login. Sem as duas variáveis de autenticação, `/app` permanece aberto em modo demo e os formulários não enviam dados. Rotas desconhecidas voltam para `/`.

Todo o código está nesta pasta: landing em `src/features/landing/`, autenticação em `src/features/auth/`, componentes compartilhados em `src/components/`. Os estilos da landing são limitados a `.landing-page` e os das telas de autenticação a `.auth` (tokens `--lk-*`), para uma parte não alterar a outra.

## Rodar localmente

Requer Node.js 20.19+ ou 22.12+ e npm. A partir da raiz do repositório:

```sh
cd frontend
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite (normalmente <http://localhost:5173>). Para verificar o TypeScript e gerar a versão de produção:

```sh
npm run build
npm run preview
```

O resultado está em `dist/`. Diferentemente da especificação original de HTML puro, esta versão segue o pedido atualizado de React, TypeScript e Vite: execute com Vite em vez de abrir o HTML por duplo clique. Google Fonts fornece Inter e JetBrains Mono na landing e IBM Plex Sans nas telas de autenticação, com fontes locais de fallback.

## Publicar na Vercel

1. Em <https://vercel.com/new>, importe `PMGmenegon/Lookout`.
2. Defina **Root Directory: frontend** e **Framework Preset: Vite**.
3. Use **Build Command: npm run build** e **Output Directory: dist**.
4. Para ativar a autenticação, configure as duas variáveis abaixo nas **Environment Variables** do frontend e faça o deploy (ou redeploy, se já publicado).

Não é necessário executar ou publicar o backend. Esta entrega não cria um deployment automaticamente.

## Ativar o Supabase Auth

No Supabase, abra **Connect** ou **Settings → API Keys** para copiar a URL do projeto e a chave pública **Publishable key**. Cole os valores no `frontend/.env.local` e reinicie o Vite. Na Vercel, cadastre essas mesmas duas variáveis separadamente:

```dotenv
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key>
```

Não use a chave secreta ou `service_role`: as variáveis `VITE_*` são públicas no frontend.

- Em **Authentication → Providers → Email**, mantenha o cadastro por e-mail habilitado e **Confirm email** desligado. O cadastro abre `/app` diretamente, sem confirmação.
- Em **Authentication → URL Configuration**, defina **Site URL** como a origem do frontend em produção (não a URL do Supabase). Em **Redirect URLs**, permita a origem do frontend e a URL completa com `/redefinir-senha`, tanto em produção quanto localmente, se for usar ambos (por exemplo, `http://localhost:5173` e `http://localhost:5173/redefinir-senha`).

Essa integração protege a navegação do frontend; não adiciona autorização à API do Lookout.

## Fontes e limites

Os números e ressalvas seguem a especificação. Cada cartão aponta para uma entrada numerada em Fontes, com link externo quando identificado. A referência bibliográfica do caso de treinamento de **2 a 4 minutos** não foi fornecida nem confirmada; o cartão e a fonte 2 deixam isso explícito. A lista documental da RC6 não foi fornecida; o recorte é identificado como pesquisa do time na fonte 12. Não foram inventados títulos ou links.

O mercado estimado está rotulado **Estimativa do time**, não dado observado. O marco de 11/05/2026 do MED 2.0 é contextualizado: ampliação dos grafos, após a obrigatoriedade de 02/02/2026.

Todos os exemplos são fictícios: telefone mascarado com final 0050 e e-mail `@exemplo.com`. O relato incompleto foi preservado literalmente conforme o pedido, não representa telefone utilizável. O CTA principal do piloto leva a `/cadastro`; o link secundário **Vamos conversar sobre um piloto** abre uma issue no repositório público, sem coleta silenciosa ou contato inventado. Não envie dados de vítimas.

## Verificação manual

- Chrome: 1440px, tablet e 390px; console sem erros e sem rolagem horizontal.
- Teclado: pular conteúdo, links, foco visível, menu móvel com Escape e foco de retorno.
- Lighthouse → Accessibility: meta ≥ 90.
- Movimento reduzido: sem orbes animados, entrada, contadores ou rolagem suave.
- Conferir cada número, ressalva e âncora de fonte.

As animações respeitam `prefers-reduced-motion`. O React StrictMode fica ativo em desenvolvimento para verificar limpeza dos efeitos.
