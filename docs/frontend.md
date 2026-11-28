# Frontend · área do analista (P3)

Implementa as fases 4, 5 e 6 da `ESPECIFICACAO_LOOKOUT.md` (caixa de entrada, rede 3D e ações) sobre o projeto que já existia em `frontend/` (React 18 + react-router + CSS com tokens). As telas de login seguem em `/login`.

## Rodar

```bash
cd frontend
npm install
cp .env.example .env.local   # opcional
npm run dev                  # http://localhost:5173/app  (a raiz `/` segue indo para o login)
```

| Rota | Tela |
| :-- | :-- |
| `/app` | Caixa de entrada (fila, registro do caso, ficha, mapa do caso, painel de ligações) |
| `/app/rede/:codigo` | Rede 3D com camadas, linha do tempo e painel (`?revelar=1` revela as 4 camadas em sequência) |
| `/app/acoes/:codigo` | Ações, roteiro de execução e contenção (`?acao=bloqueio` abre uma ação) |

## Mock e back

`src/api/index.ts` é o único ponto de acesso. `src/api/mock/motor.ts` é o porte das seções §3–§7 do protótipo e devolve exatamente o contrato de `src/types/contrato.ts`, já com o filtro de privacidade.

| Variável | Efeito |
| :-- | :-- |
| `VITE_USE_MOCK=true` (padrão) | Demo inteira sem back |
| `VITE_USE_MOCK=false` | Tudo no back (`VITE_API_URL`) |
| `VITE_API_HTTP=casos` | Com mock ligado, manda só esses grupos para o back. Grupos: `casos`, `redes`, `acoes`, `demo` |

Em dev, a barra lateral mostra qual grupo está em mock e qual em http. Mock e back têm bases diferentes: ligue juntos os grupos que trocam ids (por exemplo, `casos,redes`).

## Prints no relato

No relato ainda não estruturado, o botão "Anexar print" aceita até 2 imagens (PNG, JPEG ou WebP, até 4 MB cada).
Elas vão em base64 no campo `prints` do `POST /casos`; com print, o texto pode vir curto ou vazio. Depois de
estruturado, o caso mostra as miniaturas, lidas de `GET /casos/{id}/anexos` (`api.anexosCaso`). No modo mock, os
prints ficam só na memória do navegador e a imagem não é lida: o relato em texto continua obrigatório.

## Página pública para os jurados

`/enviar` não exige login. O jurado cola um relato (ou escolhe um dos três exemplos), clica em "Estruturar com IA"
e vê a ficha extraída, a confiança por campo e até 5 ligações com casos anteriores. Usa só `src/api`, então
funciona inteira no modo simulado (`VITE_USE_MOCK=true`) e, com o back ligado, cria o caso de verdade.

## A combinar com P1/P2 (contrato)

1. **Resolvido:** o back usa `citibank`/`inst_*` e `/redes/{codigo}`.
2. **Celular das ações `pix` e `push`:** o contrato não tem campo para o texto do aviso. O front usa `documento_titulo` (título do push ou valor do Pix) e `documento` (texto do aviso) quando `tela` não é nulo.
3. **Instituições:** `CasoRede` não diz a instituição do caso, então o front não consegue contar instituições. O painel mostra "casos em outras instituições", e o medidor "Instituições avisadas" lê o número no título da ação `rc6`. Sugestão: acrescentar `n_instituicoes` em `Rede`.
4. **Valor perdido:** como `valor` vem `null` para outras instituições (regra 3), o painel da rede mostra "perdidos no Citibank". O total da rede aparece só nos textos das ações, montados no back.

## Dados e verificação do back

- `npm run exportar-dados` gera `dados/redes.json` e `dados/relatos_demo.json` a partir do motor do mock, para o banco ter as mesmas redes do front. Veja `dados/README.md`.
- `npm run verificar-api -- --url <back> --grupos casos,redes,acoes [--reset]` confere o back real contra o contrato e a privacidade. Use para aceitar cada fase da integração.
