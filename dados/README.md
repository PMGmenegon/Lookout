# dados/

| Arquivo | O que é | Quem gera |
| :-- | :-- | :-- |
| `redes.json` | Base pré-carregada: 4 redes (LK-07, LK-11, LK-19, LK-15) com 24 casos cada + 2 avulsos = **98 casos**, ligações por roteiro da base e execuções iniciais | `cd frontend && npm run exportar-dados` |
| `relatos_demo.json` | Relatos do palco (Maria, João, Ana) com o resultado esperado de cada um | idem |
| `backend/scripts/carregar_base.py` | Carrega a base na API | P2/P4 |
| `POST /demo/reset` | Remove os casos da demo e restaura as execuções iniciais | P2/P4 |
| `avaliar.py` | A fazer (P4, ESPECIFICACAO §10) | — |

Os dois JSON saem do mesmo motor que o front usa no modo mock (`frontend/src/api/mock/motor.ts`). Com isso, o que aparece na tela com `VITE_USE_MOCK=true` é o que vai para o Supabase. **Não edite à mão:** mude o motor e rode o script de novo.

## Como `scripts/carregar_base.py` usa `redes.json`

- **Datas são relativas:** `criado_em = hoje - dias_atras`, às `hora:minuto` (America/Fortaleza). Rode a carga no dia da demo para a LK-07 continuar "crescendo".
- **`registro` já vem pronto:** não chame o Gemini. Preencha `dinheiro.data_hora` com o `criado_em`.
- **`ref` (ex.: `LK-07#03`) identifica cada caso da carga:** o UUID é determinístico, para não duplicar ao recarregar.
- **Ligações exatas:** saem dos indicadores em comum (telefone e chave), como no `POST /casos`.
- **Ligações por roteiro:** use as de `ligacoes_roteiro`. Todos os casos de uma rede têm o mesmo `roteiro_resumo`, então **não** crie ligações por roteiro entre eles a partir dos embeddings. A carga tenta gravar embeddings por padrão; ative `LLM_EMBEDDINGS_ATIVO=1` para os relatos novos (Ana) acharem a rede.
- **`execucoes_iniciais`:** deixam a LK-19 "em contenção" (5 ações) e a LK-15 "contida" (8 ações).

## Conferir o back

Com o back no ar e a base carregada:

```bash
cd frontend
npm run verificar-api -- --url http://localhost:8000 --grupos casos          # fase 2
npm run verificar-api -- --url http://localhost:8000 --grupos casos,redes    # fase 3
npm run verificar-api -- --url http://localhost:8000 --reset                 # tudo (T1, T2, T7–T10)
```

O script cria o caso da Maria, então rode com `--reset` (ou `POST /demo/reset` antes) para não acumular casos. Ele confere o formato de cada resposta contra `frontend/src/types/contrato.ts` e a regra de privacidade em todo o JSON. Sai com código 1 se algo falhar.
