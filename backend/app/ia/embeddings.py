"""Embeddings do roteiro (Pessoa 1). Interface usada pelo casos.py da Pessoa 2:

    from app.ia.embeddings import gerar_embedding
    embedding = gerar_embedding(texto)   # list[float] de EMBED_DIM posições; ErroIA se falhar

Mesmas regras do extrair(): falha vira ErroIA com mensagem genérica e nada do texto vai para o log.
"""

import logging
import math
import os
import re

from app.ia.extracao import TIMEOUT_MS_MAX, TIMEOUT_MS_MIN, ErroIA, _descrever_erro
from app.ia.normalizacao import limpar_roteiro

log = logging.getLogger(__name__)
MODELO_PADRAO = "gemini-embedding-001"
DIM_MIN, DIM_MAX = 8, 3072


def _config() -> dict:
    def invalida(variavel: str):
        log.error("IA: configuração de embedding inválida: %s", variavel)  # só o nome, nunca o valor
        return ErroIA("config")

    if not os.getenv("GEMINI_API_KEY"):
        raise invalida("GEMINI_API_KEY ausente")
    dim = (os.getenv("EMBED_DIM") or "768").strip()
    if not re.fullmatch(r"[0-9]{1,4}", dim) or not DIM_MIN <= int(dim) <= DIM_MAX:
        raise invalida("EMBED_DIM fora da faixa")
    try:
        timeout_ms = float(os.getenv("LLM_TIMEOUT_S") or "15") * 1000
    except ValueError:
        raise invalida("LLM_TIMEOUT_S não numérico") from None
    if not math.isfinite(timeout_ms) or not TIMEOUT_MS_MIN <= timeout_ms <= TIMEOUT_MS_MAX:
        raise invalida("LLM_TIMEOUT_S fora da faixa de 1 a 120 s")
    return {"modelo": os.getenv("LLM_EMBEDDING_MODEL") or MODELO_PADRAO, "dim": int(dim), "timeout_ms": round(timeout_ms)}


def _novo_cliente(cfg: dict):
    """Separado para os testes trocarem por um cliente falso (sem rede)."""
    from google import genai
    from google.genai import types

    return genai.Client(api_key=os.environ["GEMINI_API_KEY"], http_options=types.HttpOptions(timeout=cfg["timeout_ms"]))


# google.rpc.ErrorInfo.reason de credencial inválida (o Gemini responde chave inválida com 400).
_RAZOES_AUTENTICACAO = frozenset({"API_KEY_INVALID", "API_KEY_EXPIRED", "ACCESS_TOKEN_EXPIRED", "CREDENTIALS_MISSING"})


def _tipo_de_falha(e: Exception) -> str:
    """'autenticacao' | 'definitiva' (400/429: repetir não adianta) | 'transitoria' (timeout, 5xx, rede).
    Autenticação só por código, status ou ErrorInfo.reason estruturado, nunca pelo texto da mensagem."""
    code, status = getattr(e, "code", None), getattr(e, "status", None)
    corpo = getattr(e, "details", None)
    erro = corpo.get("error", corpo) if isinstance(corpo, dict) else {}
    itens = erro.get("details") if isinstance(erro, dict) else None
    razoes = {
        d.get("reason") for d in (itens if isinstance(itens, list) else [])
        if isinstance(d, dict) and str(d.get("@type", "")).endswith("google.rpc.ErrorInfo")
    }
    if code in (401, 403) or status in ("UNAUTHENTICATED", "PERMISSION_DENIED") or razoes & _RAZOES_AUTENTICACAO:
        return "autenticacao"
    if code in (400, 429) or status in ("INVALID_ARGUMENT", "FAILED_PRECONDITION", "RESOURCE_EXHAUSTED"):
        return "definitiva"
    return "transitoria"


def _fechar(cliente) -> None:
    try:
        cliente.close()
    except Exception:  # noqa: BLE001 - fechar é melhor-esforço
        log.warning("IA: falha ao fechar o cliente de embedding")


def _normalizar(vetor: list[float]) -> list[float]:
    """Norma 1 (o Gemini recomenda normalizar quando output_dimensionality < 3072)."""
    norma = math.sqrt(math.fsum(v * v for v in vetor))
    if not norma or not math.isfinite(norma):
        raise ValueError("vetor nulo ou não finito")
    return [v / norma for v in vetor]


def gerar_embedding(texto: str) -> list[float]:
    """Texto do roteiro -> vetor normalizado com EMBED_DIM posições. Texto vazio -> [] (sem chamar a IA).
    O texto passa por limpar_roteiro antes de sair (números/e-mails não vão para o provedor)."""
    texto = limpar_roteiro(texto or "")
    if not any(ch.isalnum() for ch in texto):
        return []
    cfg = _config()
    from google.genai import types

    cliente = _novo_cliente(cfg)
    try:
        for tentativa in (1, 2):
            try:
                resp = cliente.models.embed_content(
                    model=cfg["modelo"],
                    contents=texto,
                    config=types.EmbedContentConfig(output_dimensionality=cfg["dim"], task_type="SEMANTIC_SIMILARITY"),
                )
                vetor = [float(v) for v in resp.embeddings[0].values]
                if len(vetor) != cfg["dim"]:
                    raise ValueError("dimensão inesperada")
                return _normalizar(vetor)
            except Exception as e:  # noqa: BLE001 - qualquer erro do SDK ou resposta fora do formato
                tipo = _tipo_de_falha(e)
                log.warning("IA: falha no embedding %s (tentativa %d, %s): %s", cfg["modelo"], tentativa, tipo,
                            _descrever_erro(e))
                if tipo == "autenticacao":
                    raise ErroIA("config") from None
                if tipo == "definitiva":
                    break  # 400/429: repetir não adianta
    finally:
        _fechar(cliente)
    raise ErroIA("provedor") from None


def similaridade_cosseno(a: list[float], b: list[float]) -> float:
    """Cosseno entre dois vetores, em [-1, 1]. Vetor vazio, nulo, não finito ou tamanhos diferentes -> ValueError."""
    if not a or not b:
        raise ValueError("vetor vazio")
    if len(a) != len(b):
        raise ValueError(f"tamanhos diferentes: {len(a)} e {len(b)}")
    na, nb = math.sqrt(math.fsum(x * x for x in a)), math.sqrt(math.fsum(y * y for y in b))
    if not na or not nb or not math.isfinite(na) or not math.isfinite(nb):
        raise ValueError("vetor nulo ou não finito")
    return max(-1.0, min(1.0, math.fsum(x * y for x, y in zip(a, b, strict=True)) / (na * nb)))
