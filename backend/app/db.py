"""Cliente Supabase (Pessoa 2). Só o backend usa a SUPABASE_SERVICE_KEY."""

import os

_cliente = None


def _url_base(url: str) -> str:
    """Aceita a URL do projeto com ou sem o sufixo /rest/v1."""
    url = url.strip().rstrip("/")
    return url[: -len("/rest/v1")] if url.endswith("/rest/v1") else url


def get_db():
    """Cliente criado na primeira chamada, para o app importar sem banco (CI, testes)."""
    global _cliente
    if _cliente is None:
        from supabase import create_client

        url, chave = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_KEY")
        if not url or not chave:
            raise RuntimeError("SUPABASE_URL e SUPABASE_SERVICE_KEY precisam estar no .env")
        _cliente = create_client(_url_base(url), chave)
    return _cliente
