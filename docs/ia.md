# IA do Lookout

O que a IA faz de verdade no Lookout, onde ela para e o que acontece quando erra. O código fica em `backend/app/ia/`: `extracao.py`, `normalizacao.py` e `embeddings.py`.

**Princípio:** o modelo só sugere. A palavra final é de código determinístico, que confere cada indicador contra o texto do relato. Na dúvida, o Lookout prefere perder uma ligação a criar uma ligação falsa entre clientes.

## 1. Extração estruturada com Gemini

`extrair(relato, hoje)` transforma o relato livre da vítima em uma ficha (`RegistroCaso`) com contato (telefone do golpista, canal, tipologia, quem ele fingiu ser, roteiro resumido), dinheiro (chave Pix de destino, tipo da chave, banco, recebedor, valor, data e hora) e uma confiança de 0 a 1 por campo.

- **Saída estruturada.** O modelo responde em JSON seguindo um JSON Schema (`response_json_schema`), com `temperature=0`. Localmente, o Pydantic valida a resposta: todo campo é obrigatório (ausente vem como `null`) e **campo extra é recusado**. A validação **não é estrita quanto aos tipos**: o Pydantic aceita coerção, e `"2000"` (texto) vira `2000.0`, por exemplo. Os limites (confiança de 0 a 1, valores finitos) continuam valendo.
- **Correção do JSON.** Resposta fora do formato aciona **uma** chamada de correção. Ela **reenvia o relato original e a data de referência** (`hoje`), junto com os **caminhos e os tipos de erro** dos campos (ex.: `valor:float_parsing`, `confianca.canal:less_than_equal`), **sem os valores rejeitados**.
- **Relato é dado, não instrução.** O relato vai ao modelo dentro de um JSON `{"hoje": ..., "relato": ...}`. Assim, nada escrito pela vítima (aspas, `</relato>`, "ignore as instruções") consegue sair do campo `relato` ou se passar por metadado.
- **Relato vazio** (sem letra nem número) vira ficha vazia, sem chamar a IA.
- **Data sem hora.** Se o relato não traz hora explícita ("15h", "14:12", "às nove", "nove e meia", "meio-dia"), a confiança da data fica em no máximo 0,5. Sem nem período do dia ("de manhã", "à noite"), a hora vira 12:00.
- **Valores.** `inf`, `nan` e scores fora de 0 a 1 são recusados. Valor só entra na ficha se for finito e positivo.

### Experimento: relato com prints de conversa

`app/ia/imagem.py` oferece `extrair_relato_com_prints(texto, prints)` para relatos já recebidos. Cada anexo é um par `(bytes, mime)`: PNG, JPEG ou WebP de até 4 MiB. O Gemini faz uma tentativa de transcrição por print; a função junta o texto da vítima e as transcrições em seções numeradas e passa tudo pelo mesmo `extrair()`. Sem prints, usa o fluxo de texto sem alterações. `extrair_de_imagem()` continua aceitando um print isolado.

As transcrições e a extração compartilham `LLM_MAX_CHAMADAS` e `LLM_ORCAMENTO_S` (padrão: três chamadas e 30 s). O limite padrão é de dois prints, deixando pelo menos uma chamada para extração, sem garantir espaço para correção. O fluxo rejeita, antes de chamar o Gemini, anexos inválidos ou em número maior que `LLM_MAX_CHAMADAS - 1`. Também rejeita transcrição vazia ou relato combinado acima de 8.000 caracteres, para não extrair de um relato truncado.

O fluxo confere telefone e chave contra o texto e as transcrições, **não contra os pixels**. Um erro de leitura pode persistir; a ficha deve ser revisada. O experimento usa apenas dados sintéticos e não adiciona upload, busca no banco, gravação de casos, rota nem tela nova.

Com as dependências do backend instaladas e `GEMINI_API_KEY` configurada, rode `python -m scripts.demo_imagem` a partir de `backend/`. O script imprime a ficha do relato acompanhado do print sintético e não usa Supabase. O teste automatizado simula o SDK; o experimento depende da disponibilidade e da cota do Gemini para rodar no terminal.

## 2. Evidência obrigatória no relato

Para o telefone e a chave Pix, o modelo devolve também o **trecho literal** do relato de onde os tirou. Depois, `normalizacao.conferir()` procura o valor no relato como **token inteiro**:

| Situação | Efeito |
| :-- | :-- |
| O token está no relato e dentro do trecho citado | Confiança mantida |
| O token está no relato, mas o trecho foi parafraseado | Confiança limitada a 0,5 |
| O token não está escrito no relato | Indicador **descartado** |

- Números comparam por igualdade com **cada número escrito separadamente**. CPF, CNPJ, data e valor são blocos atômicos, então um telefone inventado não "aparece" no meio de um CPF.
- E-mail e UUID comparam pela forma canônica do token inteiro: `ana@example.com` não confere com `joana@example.com`.
- Número com prefixo internacional (`+1`, `00 1`, `00351`) nunca confere com um número nacional.
- **O que se normaliza é o token escrito no relato, não a grafia do modelo.** Por isso a máscara de documento e o prefixo internacional escritos pela vítima valem.

## 3. Normalização determinística

Feita sem IA, em `normalizacao.py`:

- **Telefone:** E.164 com `phonenumbers` (`+5583998120000`). O token é validado antes de tirar a máscara. Máscara de CPF/CNPJ nunca vira telefone.
- **CPF/CNPJ:** dígito verificador com `validate-docbr`. Máscara inequívoca manda: CPF mascarado com DV inválido fica "desconhecida". Sequência de 11 dígitos que é ao mesmo tempo CPF e celular válidos só é decidida por contexto escrito ("cpf", "celular"); sem contexto, fica desconhecida.
- **E-mail:** minúsculas. **Chave aleatória:** UUID canônico (minúsculo, com hífens). Texto que não é UUID válido nunca é "aleatória".
- **O tipo da chave vem do formato, nunca do palpite do modelo.**
- **Chave de vínculo:** `chave_de_vinculo()` e `telefone_de_vinculo()` geram `tipo:valor` (ex.: `cpf:52998224725`). Tipo desconhecido não gera vínculo.

## 4. Vínculo só com papel de golpista

Um identificador só pode ligar casos quando há **evidência positiva** perto dele de que é do golpista ou do recebedor. Exemplos: "Pix para", "chave", "conta de", "ele ligou do", "a chamada veio de", "Destinatário:", "número dele". O papel é avaliado em cada ocorrência no relato:

| Papel | Quando | Resultado |
| :-- | :-- | :-- |
| `vitima` | Posse da vítima: "meu telefone é…", "meu CPF:…", "… é o meu número", "meu WhatsApp novo é…" | Descartado |
| `incerto` | Sem evidência positiva, ou mistura de ocorrências da vítima e de outro | Descartado (sem vínculo) |
| `outro` | Evidência positiva e nenhuma ocorrência da vítima | Pode gerar vínculo |

A troca de falante só vale com **discurso direto real**: aspas, travessão ou "disse:". Assim, `Ele disse: "meu CPF é …, faça o Pix aqui"` é do golpista. Já "ele pediu meu CPF" e "falei: 'meu CPF é …'" continuam sendo da vítima.

- **Negação:** uma pista positiva precedida de "não", "nunca", "nem" ou "jamais" **na mesma oração** não conta. "Não fiz Pix para esse e-mail: …" fica com papel incerto e não gera vínculo. Vírgula, ponto e vírgula, dois-pontos e conectivos como "e" e "mas" separam orações, então "Não reconheci a compra e fiz Pix para …" continua ligando.
- **Confiança 0:** um indicador cuja confiança final é 0 é descartado na montagem do registro. Assim, `chave_de_vinculo()` e `telefone_de_vinculo()`, que o `casos.py` usa para ligar casos com score 1,0, nunca recebem algo em que a própria IA não confia.

## 5. Orçamento da extração: 3 chamadas e 30 s por relato

- No máximo `LLM_MAX_CHAMADAS=3` **requisições ao SDK** e `LLM_ORCAMENTO_S=30` segundos **na extração** de cada relato. A conta soma a correção do JSON, a repetição sem *thinking* (quando o modelo recusa o nível de raciocínio) e a reserva.
- **O limite vale para a extração, não para o `POST /casos` inteiro.** Com o embedding ligado (`LLM_EMBEDDINGS_ATIVO`), o `POST /casos` faz **mais uma chamada**, ao `embed_content`, com prazo próprio de até `LLM_EMBEDDING_TIMEOUT_S=8` s. No pior caso, são 3 + 1 chamadas e cerca de 30 + 8 s.
- Cada requisição usa o menor entre `LLM_TIMEOUT_S=15` e o que sobra do orçamento. Nenhuma começa com menos de 500 ms restantes.
- O prazo é **total**: a requisição roda numa thread e, se estourar, o cliente HTTP do relato é fechado, cancelando a operação. Uma resposta que chega depois do prazo é descartada.
- A sequência é principal → principal (repetição ou correção) → reserva. A reserva (`LLM_MODEL_FALLBACK`) fica sempre com a última vaga.
- Erros por tipo:

| Erro | Comportamento |
| :-- | :-- |
| Autenticação (401/403, `UNAUTHENTICATED`, `PERMISSION_DENIED` ou `google.rpc.ErrorInfo.reason` de credencial) | `ErroIA("config")`, sem nova tentativa |
| Outro 400, ou 429 | Vai direto para a reserva |
| Timeout ou 5xx | Repete |

  A autenticação nunca é detectada pelo texto da mensagem.

## 6. Embedding do roteiro: só rótulos, desligado por padrão

O texto enviado ao embedding é o **fingerprint** da ficha (`app/ia/fingerprint.py`), e **não o resumo livre**. O `casos.py` chama `fingerprint(registro)` e passa o resultado para `embeddings.gerar_embedding`.

- **O que entra no fingerprint:** só rótulos de uma lista fechada: canal, tipo de golpe, quem o golpista finge ser e ação pedida. Exemplo: `canal: ligação telefônica | golpe: falsa central de banco | finge ser: funcionário de banco | pede: fazer pix, transferir para conta segura`.
- **O que nunca entra:** texto livre (`roteiro_resumo`, `se_apresentou_como`), nome, valor, telefone, chave, CPF, CNPJ, e-mail ou UUID. Nada disso chega à API de embedding. Um teste pelo `POST /casos`, com SDK falso, confere isso no `embed_content`.
- Campo desconhecido é omitido, e a mesma ficha gera sempre o mesmo texto.

`gerar_embedding` gera um vetor de 768 posições, com norma 1, pelo `embed_content` (`task_type=SEMANTIC_SIMILARITY`). O `casos.py` usa esse vetor para buscar casos com roteiro parecido (função SQL `casos_roteiro_parecido`, limiar `ROTEIRO_LIMIAR=0.90`).

**Continua desligado por padrão (`LLM_EMBEDDINGS_ATIVO`).** Ligado, ele acrescenta uma chamada ao `POST /casos`, fora do orçamento da extração. Além disso, o limiar só foi medido com dados sintéticos (veja as limitações abaixo).

- Desligado, não cria cliente nem chama a API.
- Ligado, faz **uma tentativa só**, com prazo total de `LLM_EMBEDDING_TIMEOUT_S=8` s. Qualquer falha devolve `None`, e o caso segue sem ligação por roteiro.

**Calibração** (Gemini real, pares do seed sintético, embedding do fingerprint):

| Par | Tipo | Similaridade |
| :-- | :-- | :-- |
| parente-1 × parente-2 | parecido | 1,000 |
| central-1 × central-2 | parecido | 0,987 |
| central-1 × emprego-telegram | sem relação | 0,853 |
| parente-1 × venda-instagram | sem relação | 0,876 |

Com 0,90, os parecidos ligam e os sem relação não; com o limiar antigo de 0,80, os sem relação também ligariam.

## O que acontece quando a IA erra

| Erro da IA | O que o Lookout faz |
| :-- | :-- |
| Inventa um telefone ou uma chave que não está no relato | Descarta: sem evidência no relato, não há indicador |
| Devolve o telefone, CPF ou e-mail **da vítima** como se fosse do golpista | Descarta pela regra de papel (posse da vítima) |
| Cita um trecho parafraseado | Mantém o indicador com confiança no máximo 0,5 |
| Erra o tipo da chave (diz "cpf" para um celular) | Ignora o palpite: o tipo vem do formato. Se for ambíguo, fica "desconhecida" e não gera vínculo |
| Tira o prefixo internacional ou a máscara do documento | Normaliza o token escrito no relato, não a grafia do modelo |
| Responde JSON quebrado ou fora do schema | Uma chamada de correção, que **reenvia o relato original e a data de referência**, com os **caminhos e os tipos de erro** dos campos, **sem os valores rejeitados**. Se não resolver, vai para a reserva; se tudo falhar, `ErroIA` |
| Escreve "Pix para" numa frase negada ("Não fiz Pix para …") | A pista negada na mesma oração não conta: sem vínculo |
| Devolve um indicador com confiança 0 | O indicador é descartado e não gera vínculo |
| Obedece uma instrução escondida no relato | O relato vai como dado JSON, e o indicador inventado não tem evidência e é descartado |
| Inventa hora para uma data sem hora | Hora vira 12:00 e confiança no máximo 0,5 |
| Devolve valor `inf`/`nan` ou score fora de 0 a 1 | Recusado na validação, o que aciona a correção |
| Provedor fora do ar, cota estourada ou chave do Gemini errada (**falha da IA**) | `ErroIA` com mensagem genérica, o `POST /casos` responde **503** e **nada é gravado** |
| Falha no embedding | `None`: o caso é salvo normalmente, só sem a ligação por roteiro |

**Falha no banco não é falha da IA.** Se a extração passar, mas faltar `SUPABASE_URL` ou `SUPABASE_SERVICE_KEY`, ou se o banco recusar a inserção, o `POST /casos` responde **500** sem gravar o caso. Se a falha ocorrer depois da inserção, ao gravar as ligações por telefone ou chave Pix, a resposta também pode ser **500**, mas o caso já está gravado, possivelmente sem essas ligações.

**Privacidade nos erros da extração:** o pedido de correção reenvia o relato original e a data de referência, com os caminhos e tipos de erro, sem copiar os valores rejeitados nem o corpo da resposta anterior. Os logs da extração e as mensagens de `ErroIA` não incluem o relato, os valores rejeitados ou o corpo da resposta do provedor. Sobre erros do provedor, só entram no log a classe do erro, o código HTTP e um status de uma lista fechada.

## Limitações conhecidas

- **Negação:** a regra só reconhece "não", "nunca", "nem" e "jamais".
  - "Tampouco mandei Pix…" ainda pode gerar vínculo.
  - Sem vírgula, "Não só fiz Pix…" e "Não reconheci a compra por isso fiz Pix…" perdem o vínculo. É um erro para o lado seguro: perde-se uma ligação, mas nenhuma é criada por engano.
- **A regra de papel é heurística:** usa expressões em português e é conservadora, então pode deixar de ligar um caso verdadeiro.
- **Fingerprint só de rótulos:** ele tem quatro rótulos (canal, tipo de golpe, quem o golpista finge ser e ação pedida). Mesmo canal e mesmo tipo de golpe não garantem similaridade 1,0, porque a persona e a ação pedida também entram. A similaridade é 1,0 quando **os quatro rótulos coincidem**, o que acontece com golpes de padrão idêntico mesmo vindos de golpistas diferentes. Por isso a ligação por roteiro significa "mesmo padrão de golpe, a revisar", **nunca "mesmo golpista"**. Quem aponta o mesmo golpista é o telefone ou a chave Pix.
- **Limiar 0,90:** medido só com os pares do seed (parecidos em 0,987 e 1,000; sem relação em 0,853 e 0,876). **Não foi calibrado com relatos reais.**
- **`ROTEIRO_LIMIAR` não tem validação de faixa:** o `casos.py` só converte o valor para número.
- **Demo e API opcional:** no [percurso do jurado](../README.md#rodar-localmente-sem-chaves-modo-simulado), o frontend usa só dados sintéticos locais, sem chamar o backend, o Gemini ou o Supabase. Com `VITE_USE_MOCK=false`, ele chama a API em `VITE_API_URL` (padrão `http://localhost:8000`); o backend usa Gemini e Supabase na configuração descrita no [README](../README.md#ligar-o-frontend-à-api). A [PR #31](https://github.com/PMGmenegon/Lookout/pull/31) relata 53/53 verificações do contrato HTTP com dados sintéticos e os serviços reais. Isso não valida a demo visual no modo integrado nem a extração de relatos reais.
- **Custo do embedding:** está desligado por padrão. Ligado, o `POST /casos` faz uma chamada a mais, fora do orçamento de 3 chamadas e 30 s da extração.
- **Escopo:** só há um experimento de terminal para prints de conversa; comprovantes Pix e upload pelo produto ficam de fora.

## Modelos e APIs usados

| Uso | Modelo / API | Onde |
| :-- | :-- | :-- |
| Extração do relato | `gemini-3.5-flash-lite` (padrão de `LLM_MODEL`) via `models.generate_content` do SDK `google-genai`, com `response_json_schema` e `thinking_level` | `app/ia/extracao.py` |
| Reserva da extração (opcional) | `LLM_MODEL_FALLBACK` (sem padrão) | `app/ia/extracao.py` |
| Embedding do roteiro | `gemini-embedding-001` (padrão de `LLM_EMBEDDING_MODEL`) via `models.embed_content`, `output_dimensionality=768`, `task_type=SEMANTIC_SIMILARITY` | `app/ia/embeddings.py` |
| Busca por roteiro parecido | pgvector no Supabase, função `casos_roteiro_parecido` | `backend/sql/002_roteiro.sql` (chamada em `app/db.py`) |
| Normalização | `phonenumbers` (telefone), `validate-docbr` (CPF/CNPJ), `uuid` da biblioteca padrão | `app/ia/normalizacao.py` |
| Validação | `pydantic` v2 | `app/ia/extracao.py`, `app/schemas.py` |

O dossiê da rede (`app/dossie.py`, da Pessoa 2) também usa o modelo de `LLM_MODEL`.

## Documento de submissão

Este texto também está no documento de submissão do hackathon: [docs/submissao.md](submissao.md).
