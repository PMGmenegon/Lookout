# Lookout · documento do projeto

| | |
| :-- | :-- |
| Equipe | Lookout |
| Track | Segurança |
| Integrantes | Roberto Honorato, Caio Queiroz, Leonardo Alves, Pedro Menegon |
| Demo | demo local, percurso no [`README.md`](../README.md#rodar-localmente-sem-chaves-modo-simulado) |
| Código | este repositório (veja o [`README.md`](../README.md)) |

## Proposta

Vítimas de golpe de Pix costumam contar o que aconteceu em texto livre, cada uma do seu jeito, e cada instituição fica só com os relatos dos próprios clientes. O Lookout transforma esse relato numa ficha estruturada (telefone do golpista, chave Pix de destino, valor, data, canal, tipologia e roteiro). Com a ficha, ele liga casos de clientes diferentes que usam o mesmo telefone, a mesma chave Pix ou o mesmo padrão de golpe. O analista de fraude vê a rede, o dossiê e os playbooks de contenção, sem ver os dados que pertencem a outro cliente.

## Impacto

- **Menos trabalho manual:** o analista recebe a ficha pronta e as ligações com outros casos, em vez de ler e cruzar relatos à mão.
- **Visão além do próprio cliente:** o mesmo telefone ou a mesma chave Pix em casos de instituições diferentes aparece como ligação. Do outro cliente, só aparecem id, motivo, tipologia, data e indicador mascarado.
- **Decisão humana:** o Lookout **não bloqueia nem marca ninguém automaticamente**. As ações são playbooks de modelo fixo, preenchidos com os números da rede, e executar uma ação só grava o registro das decisões do analista.

## Inovação

- **A IA só sugere; o código decide.** Telefone e chave Pix só viram indicador se estiverem escritos no relato, como token inteiro, e com evidência positiva de que são do golpista ("Pix para", "ele ligou do", "Destinatário:"). Um número da própria vítima ("meu telefone é…"), uma pista negada ("Não fiz Pix para…") e um indicador de confiança 0 não geram vínculo.
- **Normalização determinística:** telefone em E.164, CPF e CNPJ com dígito verificador, UUID canônico. O tipo da chave vem do formato, nunca do palpite do modelo.
- **Privacidade por construção:** o embedding do roteiro usa só rótulos de uma lista fechada (canal, tipo de golpe, quem o golpista finge ser, ação pedida). Nenhum nome, valor, telefone, chave, CPF, CNPJ, e-mail ou UUID chega à API de embedding. Logs e mensagens de erro nunca levam o texto do relato.
- **Orçamento e falha previsíveis:** a extração faz no máximo 3 chamadas e leva no máximo 30 s. Se a IA falhar, a API responde 503 e nada é gravado.

## Aplicação real

O público são as equipes de prevenção a fraude de instituições que recebem relatos de vítimas de golpe de Pix, por exemplo pelo chat do app ou pela agência. O fluxo pensado é: o relato entra, a ficha e as ligações saem, e o analista revisa a rede e decide a contenção.

**O que a demo usa:**

- **Tela da demo:** é o modo simulado do frontend. Usa **só dados sintéticos locais**, roda inteira no navegador e **não chama o Gemini, o backend nem o Supabase**.
- **API real, opcional:** com `VITE_USE_MOCK=false`, o frontend chama a API configurada em `VITE_API_URL` (padrão `http://localhost:8000`). Quem extrai com o Gemini e lê e grava no Supabase é o backend, com as credenciais configuradas conforme o [README](../README.md#ligar-o-frontend-à-api).

## Como funciona a API

1. **Relato → ficha:** o `POST /casos` recebe o relato. O Gemini devolve JSON num schema fixo, e o relato vai como dado, nunca como instrução.
2. **Conferência:** cada telefone e cada chave precisam estar escritos no relato. A normalização é feita sobre o que a vítima escreveu, e a regra de papel separa o que é do golpista do que é da vítima.
3. **Ligações:** casos com o mesmo telefone ou a mesma chave Pix se ligam (mesmo golpista provável). Com o embedding ligado (desligado por padrão), casos com fingerprint parecido acima de 0,90 se ligam como "mesmo padrão de golpe, a revisar".
4. **Rede, dossiê e ações:** a rede é montada pelas ligações e mostrada em 3D. No dossiê, os números são calculados em Python, e o Gemini só reescreve o texto; se ele mudar algum número, sai o texto fixo. As ações são playbooks fixos, sem LLM.

Mais detalhes: [`docs/ia.md`](ia.md) (o que a IA faz e o que acontece quando ela erra) e [`docs/api.md`](api.md).

## Ferramentas, modelos e APIs

| Parte | O que usa |
| :-- | :-- |
| Extração do relato | Gemini `gemini-3.5-flash-lite` (padrão), SDK `google-genai`, `generate_content` com `response_json_schema` |
| Embedding do fingerprint | Gemini `gemini-embedding-001` (padrão), `embed_content`, 768 dimensões, `SEMANTIC_SIMILARITY` |
| Dossiê da rede | Gemini (modelo de `LLM_MODEL`) só para reescrever o texto |
| Normalização e validação | `phonenumbers`, `validate-docbr`, `pydantic` v2 |
| Backend | Python 3.11, FastAPI, Supabase (Postgres + pgvector), NetworkX |
| Frontend | React, Vite, TypeScript, modo simulado no navegador |
| Qualidade | pytest (468 testes sem rede no CI), ruff, GitHub Actions |

## Limitações e próximos passos

**Limitações** (detalhes em [`docs/ia.md`](ia.md#limitações-conhecidas)):

- **Validação:** o percurso do jurado foi verificado no modo simulado. A [PR #31](https://github.com/PMGmenegon/Lookout/pull/31) relata 53/53 verificações do contrato HTTP com dados sintéticos, Gemini e Supabase reais. Falta validar com relatos reais e analistas.
- **Limiar:** 0,90, medido só com os pares do seed sintético, sem calibração com relatos reais.
- **Ligação por roteiro:** quer dizer mesmo padrão de golpe, não mesmo golpista.
- **Negação:** a regra só cobre não, nunca, nem e jamais ("tampouco" escapa).
- **Prints anexados:** com a configuração padrão, o texto da vítima e até dois prints são lidos como um único relato, com as mesmas verificações de telefone e chave Pix no texto e nas transcrições.

**Próximos passos:**

- Validar o fluxo com relatos reais anonimizados e analistas.
- Calibrar o limiar com relatos reais anonimizados.
- Ampliar a regra de negação.
- Avaliar a extração de prints e comprovantes.
