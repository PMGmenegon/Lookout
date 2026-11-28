"""Embeddings do roteiro (Pessoa 1). Contrato usado por app/casos.py (_ligar_por_roteiro):

    from app.ia.embeddings import gerar_embedding
    embedding = gerar_embedding(registro.contato.roteiro_resumo)   # list[float] (768) ou None

None = sem ligação por roteiro (o casos.py segue em silêncio). Nunca lança erro do SDK: o casos.py
logaria str(e), que traz o corpo da resposta. Nada do texto nem do corpo do erro vai para o log.
"""

import logging
import math
import os
import re

from app.ia.extracao import TIMEOUT_MS_MAX, TIMEOUT_MS_MIN, _descrever_erro

log = logging.getLogger(__name__)
MODELO_PADRAO = "gemini-embedding-001"
DIM_BANCO = 768  # backend/sql/001_schema.sql: roteiro_embedding vector(768)


def _config() -> dict | None:
    """Config validada, ou None (com o NOME da variável no log, nunca o valor)."""
    def invalida(motivo: str) -> None:
        log.error("IA: embedding desligado, configuração inválida: %s", motivo)

    if not os.getenv("GEMINI_API_KEY"):
        return invalida("GEMINI_API_KEY ausente")
    dim = (os.getenv("EMBED_DIM") or str(DIM_BANCO)).strip()
    if not re.fullmatch(r"[0-9]{1,4}", dim) or int(dim) != DIM_BANCO:
        return invalida(f"EMBED_DIM diferente de {DIM_BANCO} (vector({DIM_BANCO}) no banco)")
    try:
        timeout_ms = float(os.getenv("LLM_TIMEOUT_S") or "15") * 1000
    except ValueError:
        return invalida("LLM_TIMEOUT_S não numérico")
    if not math.isfinite(timeout_ms) or not TIMEOUT_MS_MIN <= timeout_ms <= TIMEOUT_MS_MAX:
        return invalida("LLM_TIMEOUT_S fora da faixa de 1 a 120 s")
    return {"modelo": os.getenv("LLM_EMBEDDING_MODEL") or MODELO_PADRAO, "timeout_ms": round(timeout_ms)}


def _novo_cliente(cfg: dict):
    """Separado para os testes trocarem por um cliente falso (sem rede)."""
    from google import genai
    from google.genai import types

    return genai.Client(api_key=os.environ["GEMINI_API_KEY"], http_options=types.HttpOptions(timeout=cfg["timeout_ms"]))


def _validar_e_normalizar(valores) -> list[float]:
    """Exatamente DIM_BANCO valores finitos, não todos zero -> vetor com norma 1."""
    vetor = [float(v) for v in valores]
    if len(vetor) != DIM_BANCO:
        raise ValueError("dimensão diferente da do banco")
    if not all(math.isfinite(v) for v in vetor):
        raise ValueError("valor não finito no vetor")
    norma = math.sqrt(math.fsum(v * v for v in vetor))
    if not norma or not math.isfinite(norma):
        raise ValueError("vetor nulo")
    return [v / norma for v in vetor]


def _transitoria(e: Exception) -> bool:
    """Vale repetir? Só timeout/rede/5xx. 4xx (chave, cota, requisição) não melhora repetindo."""
    code = getattr(e, "code", None)
    return not (isinstance(code, int) and 400 <= code < 500)


def gerar_embedding(texto: str) -> list[float] | None:
    """Roteiro -> vetor normalizado de 768 posições, ou None (texto vazio, config inválida ou falha)."""
    if not texto or not texto.strip():
        return None
    cfg = _config()
    if cfg is None:
        return None
    try:
        from google.genai import types

        cliente = _novo_cliente(cfg)
    except Exception as e:  # noqa: BLE001 - qualquer falha ao montar o cliente
        log.warning("IA: embedding indisponível: %s", _descrever_erro(e))
        return None
    try:
        for tentativa in (1, 2):
            try:
                resp = cliente.models.embed_content(
                    model=cfg["modelo"],
                    contents=texto.strip(),
                    config=types.EmbedContentConfig(output_dimensionality=DIM_BANCO, task_type="SEMANTIC_SIMILARITY"),
                )
                return _validar_e_normalizar(resp.embeddings[0].values)
            except Exception as e:  # noqa: BLE001 - SDK, rede ou resposta fora do formato
                # Só classe + código/status de lista fechada; nunca a mensagem (corpo da resposta) nem o texto.
                log.warning("IA: falha no embedding %s (tentativa %d): %s", cfg["modelo"], tentativa, _descrever_erro(e))
                if not _transitoria(e):
                    break
        return None
    finally:
        try:
            cliente.close()
        except Exception as e:  # noqa: BLE001 - fechar é melhor-esforço
            log.warning("IA: falha ao fechar o cliente de embedding: %s", type(e).__name__)
