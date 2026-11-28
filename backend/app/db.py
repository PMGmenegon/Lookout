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


_COLUNAS_CASO = "id,cliente_id,relato,registro,idade_vitima,rede_codigo,rede_titulo,criado_em"


class Repo:
    """Acesso ao banco em funções pequenas, para os testes trocarem por uma versão em memória."""

    def inserir_caso(self, cliente_id: str, relato: str, registro: dict, roteiro_resumo: str) -> dict:
        linha = {"cliente_id": cliente_id, "relato": relato, "registro": registro, "roteiro_resumo": roteiro_resumo}
        return get_db().table("casos").insert(linha).execute().data[0]

    def obter_casos(self, ids: list[str]) -> list[dict]:
        if not ids:
            return []
        return get_db().table("casos").select(_COLUNAS_CASO).in_("id", ids).execute().data

    def upsert_indicador(self, tipo: str, valor: str) -> str:
        r = get_db().table("indicadores").upsert({"tipo": tipo, "valor": valor}, on_conflict="tipo,valor").execute()
        return r.data[0]["id"]

    def vincular_indicador(self, caso_id: str, indicador_id: str) -> None:
        linha = {"caso_id": caso_id, "indicador_id": indicador_id}
        get_db().table("caso_indicador").upsert(linha, on_conflict="caso_id,indicador_id").execute()

    def casos_do_indicador(self, indicador_id: str) -> list[str]:
        r = get_db().table("caso_indicador").select("caso_id").eq("indicador_id", indicador_id).execute()
        return [x["caso_id"] for x in r.data]

    def inserir_ligacoes(self, ligacoes: list[dict]) -> None:
        if ligacoes:
            get_db().table("ligacoes").upsert(ligacoes, on_conflict="caso_origem,caso_destino,motivo").execute()

    def ligacoes_do_caso(self, caso_id: str) -> list[dict]:
        filtro = f"caso_origem.eq.{caso_id},caso_destino.eq.{caso_id}"
        return get_db().table("ligacoes").select("caso_origem,caso_destino,motivo,score").or_(filtro).execute().data

    def ligacoes_dos_casos(self, ids: list[str]) -> list[dict]:
        if not ids:
            return []
        lista = ",".join(ids)
        filtro = f"caso_origem.in.({lista}),caso_destino.in.({lista})"
        return get_db().table("ligacoes").select("caso_origem,caso_destino,motivo,score").or_(filtro).execute().data

    def indicadores_por_valor(self, valores: list[str]) -> list[dict]:
        if not valores:
            return []
        return get_db().table("indicadores").select("tipo,valor,conta_cliente_id").in_("valor", valores).execute().data

    def inserir_execucao(self, linha: dict) -> dict:
        return get_db().table("execucoes").insert(linha).execute().data[0]

    def salvar_embedding(self, caso_id: str, embedding: list[float]) -> None:
        get_db().table("casos").update({"roteiro_embedding": str(embedding)}).eq("id", caso_id).execute()

    def roteiros_parecidos(self, embedding: list[float], limiar: float, excluir: str) -> list[dict]:
        """Lista de {id, cliente_id, similaridade} (função de sql/002_roteiro.sql)."""
        params = {"consulta": str(embedding), "limiar": limiar, "excluir": excluir}
        return get_db().rpc("casos_roteiro_parecido", params).execute().data


repo = Repo()
