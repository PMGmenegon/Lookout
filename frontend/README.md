# Lookout · frontend

Landing page puramente visual, em **React + TypeScript + Vite**. Não usa backend, APIs, variáveis de ambiente ou segredos. A ficha e o grafo são ilustrações com dados fictícios, não integrações funcionais com Pix, MED, DICT ou Banco Central.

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

O resultado está em `dist/`. Diferentemente da especificação original de HTML puro, esta versão segue o pedido atualizado de React, TypeScript e Vite: execute com Vite em vez de abrir o HTML por duplo clique. Google Fonts fornece Inter e JetBrains Mono, com fontes locais de fallback.

## Publicar na Vercel

1. Em <https://vercel.com/new>, importe `PMGmenegon/Lookout`.
2. Defina **Root Directory: frontend** e **Framework Preset: Vite**.
3. Use **Build Command: npm run build** e **Output Directory: dist**.
4. Não configure variáveis de ambiente. Clique em **Deploy**.

Não é necessário executar ou publicar o backend. Esta entrega não cria um deployment automaticamente.

## Fontes e limites

Os números e ressalvas seguem a especificação. Cada cartão aponta para uma entrada numerada em Fontes, com link externo quando identificado. A referência bibliográfica do caso de treinamento de **2 a 4 minutos** não foi fornecida nem confirmada; o cartão e a fonte 2 deixam isso explícito. A lista documental da RC6 não foi fornecida; o recorte é identificado como pesquisa do time na fonte 12. Não foram inventados títulos ou links.

O mercado estimado está rotulado **Estimativa do time**, não dado observado. O marco de 11/05/2026 do MED 2.0 é contextualizado: ampliação dos grafos, após a obrigatoriedade de 02/02/2026.

Todos os exemplos são fictícios: telefone mascarado com final 0050 e e-mail `@exemplo.com`. O relato incompleto foi preservado literalmente conforme o pedido, não representa telefone utilizável. O CTA de piloto abre uma issue no repositório público, sem formulário, coleta silenciosa ou contato inventado. Não envie dados de vítimas.

## Verificação manual

- Chrome: 1440px, tablet e 390px; console sem erros e sem rolagem horizontal.
- Teclado: pular conteúdo, links, foco visível, menu móvel com Escape e foco de retorno.
- Lighthouse → Accessibility: meta ≥ 90.
- Movimento reduzido: sem orbes animados, entrada, contadores ou rolagem suave.
- Conferir cada número, ressalva e âncora de fonte.

As animações respeitam `prefers-reduced-motion`. O React StrictMode fica ativo em desenvolvimento para verificar limpeza dos efeitos.
