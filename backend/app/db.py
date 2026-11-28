"""Cliente Supabase (Pessoa 2). Só o backend usa a SUPABASE_SERVICE_KEY."""

import os
import uuid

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


_COLUNAS_CASO = "id,cliente_id,relato,registro,nome_vitima,idade_vitima,canal_entrada,carga_ref,rede_codigo,rede_titulo,criado_em"


def lotes(valores, tamanho=40):
    for i in range(0, len(valores), tamanho):
        yield valores[i:i + tamanho]


class Repo:
    """Acesso ao banco em funções pequenas, para os testes trocarem por uma versão em memória."""

    def inserir_caso(self, cliente_id: str, relato: str, registro: dict, roteiro_resumo: str,
                     nome_vitima=None, idade_vitima=None, canal_entrada=None) -> dict:
        linha = {"cliente_id": cliente_id, "relato": relato, "registro": registro, "roteiro_resumo": roteiro_resumo}
        linha.update(nome_vitima=nome_vitima, idade_vitima=idade_vitima, canal_entrada=canal_entrada)
        return get_db().table("casos").insert(linha).execute().data[0]

    def obter_casos(self, ids: list[str]) -> list[dict]:
        return [c for lote in lotes(ids) for c in
                get_db().table("casos").select(_COLUNAS_CASO).in_("id", lote).execute().data]

    def casos_do_cliente(self, cliente_id: str) -> list[dict]:
        return (get_db().table("casos").select(_COLUNAS_CASO).eq("cliente_id", cliente_id)
                .order("criado_em", desc=True).limit(500).execute().data)

    def casos_da_rede(self, codigo: str) -> list[dict]:
        return get_db().table("casos").select(_COLUNAS_CASO).eq("rede_codigo", codigo).execute().data

    def listar_redes(self) -> list[dict]:
        return get_db().table("redes").select("*").order("ordem").execute().data

    def atualizar_rede(self, caso_id: str, codigo: str) -> None:
        get_db().table("casos").update({"rede_codigo": codigo}).eq("id", caso_id).execute()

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
        unicas = {}
        for lote in lotes(ids):
            for campo in ("caso_origem", "caso_destino"):
                linhas = (get_db().table("ligacoes").select("caso_origem,caso_destino,motivo,score")
                          .in_(campo, lote).execute().data)
                for linha in linhas:
                    unicas[(linha["caso_origem"], linha["caso_destino"], linha["motivo"])] = linha
        return list(unicas.values())

    def indicadores_por_valor(self, valores: list[str]) -> list[dict]:
        if not valores:
            return []
        return [i for lote in lotes(valores) for i in
                get_db().table("indicadores").select("tipo,valor,conta_cliente_id").in_("valor", lote).execute().data]

    def indicador_com_casos(self, tipo: str, valor: str) -> dict | None:
        linhas = (get_db().table("indicadores").select("id,conta_cliente_id")
                  .eq("tipo", tipo).eq("valor", valor).limit(1).execute().data)
        if not linhas:
            return None
        indicador = linhas[0]
        ids = self.casos_do_indicador(indicador["id"])
        indicador["casos"] = [c for lote in lotes(ids) for c in
                              get_db().table("casos").select("id,rede_codigo").in_("id", lote).execute().data]
        return indicador

    def inserir_alerta(self, linha: dict) -> dict:
        return get_db().table("alertas").insert(linha).execute().data[0]

    def listar_alertas(self, cliente_id: str) -> list[dict]:
        tabela = get_db().table("alertas")
        novos = (tabela.select("*").eq("cliente_id", cliente_id).eq("status", "novo")
                 .order("criado_em", desc=True).limit(100).execute().data)
        if len(novos) == 100:
            return novos
        demais = (get_db().table("alertas").select("*").eq("cliente_id", cliente_id).neq("status", "novo")
                  .order("criado_em", desc=True).limit(100 - len(novos)).execute().data)
        return novos + demais

    def obter_alerta(self, alerta_id: str) -> dict | None:
        try:
            uuid.UUID(alerta_id)
        except (ValueError, TypeError):
            return None
        linhas = get_db().table("alertas").select("*").eq("id", alerta_id).limit(1).execute().data
        return linhas[0] if linhas else None

    def atualizar_alerta(self, alerta_id: str, campos: dict) -> dict:
        return get_db().table("alertas").update(campos).eq("id", alerta_id).execute().data[0]

    def apagar_alertas(self) -> None:
        get_db().table("alertas").delete().not_.is_("id", "null").execute()

    def execucoes_da_rede(self, codigo: str, cliente_id: str) -> list[dict]:
        return (get_db().table("execucoes").select("*").eq("rede_codigo", codigo)
                .eq("cliente_id", cliente_id).execute().data)

    def inserir_execucao(self, linha: dict) -> dict:
        return get_db().table("execucoes").insert(linha).execute().data[0]

    def reset_demo(self) -> None:
        banco = get_db()
        banco.table("casos").delete().is_("carga_ref", "null").execute()
        banco.table("execucoes").delete().not_.is_("id", "null").execute()

    def inserir_anexos(self, caso_id: str, anexos: list[dict]) -> None:
        """anexos: [{ordem, mime, dados (base64)}]. Tabela de sql/004_anexos.sql."""
        get_db().table("caso_anexos").insert([{"caso_id": caso_id, **a} for a in anexos]).execute()

    def anexos_do_caso(self, caso_id: str) -> list[dict]:
        return (get_db().table("caso_anexos").select("ordem,mime,dados").eq("caso_id", caso_id)
                .order("ordem").execute().data)

    def salvar_embedding(self, caso_id: str, embedding: list[float]) -> None:
        get_db().table("casos").update({"roteiro_embedding": str(embedding)}).eq("id", caso_id).execute()

    def roteiros_parecidos(self, embedding: list[float], limiar: float, excluir: str) -> list[dict]:
        """Lista de {id, cliente_id, similaridade} (função de sql/002_roteiro.sql)."""
        params = {"consulta": str(embedding), "limiar": limiar, "excluir": excluir}
        return get_db().rpc("casos_roteiro_parecido", params).execute().data


repo = Repo()
