"""Carga da base fictícia: python -m scripts.carregar_base [--limpar]."""

import argparse
import copy
import json
import os
import uuid
from datetime import date, datetime, time, timedelta
from pathlib import Path

from app import casos, db
from app.ia.extracao import FUSO
from app.repo_memoria import RepoMemoria
from app.schemas import RegistroCaso

NAMESPACE = uuid.UUID("6c6f6f6b-6f75-4000-8000-000000000000")
ARQUIVO = Path(__file__).resolve().parents[2] / "dados" / "redes.json"
ARQUIVO_BACKEND = Path(__file__).resolve().parents[1] / "dados" / "redes.json"


def ler_base():
    caminho = os.getenv("LOOKOUT_DADOS")
    arquivo = Path(caminho) if caminho else (ARQUIVO if ARQUIVO.is_file() else ARQUIVO_BACKEND)
    return json.loads(arquivo.read_text(encoding="utf-8"))


def montar_execucoes(dados: dict, hoje: date) -> list[dict]:
    return [{"rede_codigo": e["rede"], "acao_id": e["acao_id"], "cliente_id": dados["cliente"]["id"],
             "analista": e["analista"], "passos": [],
             "executada_em": datetime.combine(hoje, time(e["hora"], e["minuto"]), FUSO).isoformat()}
            for e in dados["execucoes_iniciais"]]


def montar_carga(dados: dict, hoje: date) -> dict:
    redes = [{**{k: r[k] for k in ("codigo", "nome", "titulo", "tipologia", "roteiro")},
              "ordem": ordem, "extras": {k: r[k] for k in ("horas", "publico", "push", "pix", "telefone_atual")}}
             for ordem, r in enumerate(dados["redes"])]
    linhas, indicadores, vinculos, ligacoes = [], {}, [], []
    por_ref = {c["ref"]: str(uuid.uuid5(NAMESPACE, c["ref"])) for c in dados["casos"]}
    anteriores = {}
    for c in dados["casos"]:
        quando = datetime.combine(hoje - timedelta(days=c["dias_atras"]), time(c["hora"], c["minuto"]), FUSO)
        registro = copy.deepcopy(c["registro"])
        conta = registro["dinheiro"]["tipo_chave"] == "conta"
        if conta:
            registro["dinheiro"]["tipo_chave"] = "aleatoria"
        registro["dinheiro"]["data_hora"] = quando.isoformat()
        caso_id = por_ref[c["ref"]]
        linhas.append({"id": caso_id, "cliente_id": c["cliente_id"], "relato": c["relato"],
                       "registro": registro, "roteiro_resumo": c["roteiro_resumo"],
                       "nome_vitima": c["nome_vitima"], "idade_vitima": c["idade_vitima"],
                       "canal_entrada": c["canal_entrada"], "rede_codigo": c["rede"],
                       "carga_ref": c["ref"], "criado_em": quando.isoformat()})
        for valor, (tipo, bruto) in casos.vinculos(RegistroCaso.model_validate(registro)).items():
            chave = (tipo, valor)
            propria = dados["cliente"]["id"] if conta and bruto == registro["dinheiro"]["chave_pix"] else None
            if chave not in indicadores or propria:
                indicadores[chave] = {"tipo": tipo, "valor": valor, "conta_cliente_id": propria}
            vinculos.append({"caso_id": caso_id, "indicador": chave})
            for anterior in anteriores.get(chave, []):
                ligacoes.append({"caso_origem": caso_id, "caso_destino": anterior, "motivo": tipo, "score": 1.0})
            anteriores.setdefault(chave, []).append(caso_id)
    for l in dados["ligacoes_roteiro"]:
        ligacoes.append({"caso_origem": por_ref[l["a"]], "caso_destino": por_ref[l["b"]],
                         "motivo": "roteiro", "score": l["score"]})
    unicas = {}
    for ligacao in ligacoes:
        chave = (ligacao["caso_origem"], ligacao["caso_destino"], ligacao["motivo"])
        unicas.setdefault(chave, ligacao)
    return {"redes": redes, "casos": linhas, "indicadores": list(indicadores.values()),
            "vinculos": vinculos, "ligacoes": list(unicas.values()), "execucoes": montar_execucoes(dados, hoje)}


def inserir_execucoes_iniciais(banco, execucoes):
    if isinstance(banco, RepoMemoria):
        for linha in execucoes:
            existentes = banco.execucoes_da_rede(linha["rede_codigo"], linha["cliente_id"])
            existente = next((e for e in existentes if e["acao_id"] == linha["acao_id"]), None)
            if existente:
                existente.update(linha)
            else:
                banco.inserir_execucao(linha)
        return
    for linha in execucoes:
        tabela = banco.table("execucoes")
        existentes = (tabela.select("id").eq("cliente_id", linha["cliente_id"]).eq("rede_codigo", linha["rede_codigo"])
                      .eq("acao_id", linha["acao_id"]).execute().data)
        if existentes:
            banco.table("execucoes").update(linha).eq("id", existentes[0]["id"]).execute()
        else:
            banco.table("execucoes").insert(linha).execute()


def gravar(banco, carga):
    if isinstance(banco, RepoMemoria):
        banco.redes.update({r["codigo"]: r for r in carga["redes"]})
        banco.casos.update({c["id"]: copy.deepcopy(c) for c in carga["casos"]})
        for i in carga["indicadores"]:
            banco.upsert_indicador(i["tipo"], i["valor"])
            if i["conta_cliente_id"]:
                banco.contas[i["valor"]] = i["conta_cliente_id"]
        for v in carga["vinculos"]:
            banco.vincular_indicador(v["caso_id"], banco.indicadores[v["indicador"]])
        ids = {c["id"] for c in carga["casos"]}
        banco.ligacoes = [l for l in banco.ligacoes if l["caso_origem"] not in ids]
        banco.inserir_ligacoes(carga["ligacoes"])
        inserir_execucoes_iniciais(banco, carga["execucoes"])
        return
    for lote in db.lotes(carga["redes"]):
        banco.table("redes").upsert(lote).execute()
    for lote in db.lotes(carga["casos"]):
        banco.table("casos").upsert(lote).execute()
    por_valor = {}
    for lote in db.lotes(carga["indicadores"]):
        linhas = banco.table("indicadores").upsert(lote, on_conflict="tipo,valor").execute().data
        por_valor.update({(i["tipo"], i["valor"]): i["id"] for i in linhas})
    vinculos = [{"caso_id": v["caso_id"], "indicador_id": por_valor[v["indicador"]]} for v in carga["vinculos"]]
    for lote in db.lotes(vinculos):
        banco.table("caso_indicador").upsert(lote, on_conflict="caso_id,indicador_id").execute()
    for lote in db.lotes([c["id"] for c in carga["casos"]]):
        banco.table("ligacoes").delete().in_("caso_origem", lote).execute()
    for lote in db.lotes(carga["ligacoes"]):
        banco.table("ligacoes").insert(lote).execute()
    inserir_execucoes_iniciais(banco, carga["execucoes"])


def salvar_embeddings(carga, repositorio):
    cache, sem_vetor = {}, set()
    for linha in carga["casos"]:
        texto = casos._texto_do_roteiro(RegistroCaso.model_validate(linha["registro"]))
        if texto not in cache:
            cache[texto] = casos._gerar_embedding(texto)
        if cache[texto] is not None:
            repositorio.salvar_embedding(linha["id"], cache[texto])
        elif linha["rede_codigo"]:
            sem_vetor.add(linha["rede_codigo"])
    return [r["codigo"] for r in carga["redes"] if r["codigo"] in sem_vetor]


def main():
    from dotenv import load_dotenv

    load_dotenv()
    parser = argparse.ArgumentParser()
    parser.add_argument("--limpar", action="store_true")
    args = parser.parse_args()
    banco = db.get_db()
    if args.limpar:
        banco.table("casos").delete().not_.is_("carga_ref", "null").execute()
        sobras = banco.table("indicadores").select("id,caso_indicador(caso_id)").execute().data
        for lote in db.lotes([i["id"] for i in sobras if not i["caso_indicador"]]):
            banco.table("indicadores").delete().in_("id", lote).execute()
        banco.table("execucoes").delete().not_.is_("id", "null").execute()
    carga = montar_carga(ler_base(), datetime.now(FUSO).date())
    gravar(banco, carga)
    sem_vetor = salvar_embeddings(carga, db.repo)
    for rede in carga["redes"]:
        n = sum(c["rede_codigo"] == rede["codigo"] for c in carga["casos"])
        print(f"{rede['codigo']} · {rede['nome']}: {n} casos.")
    if sem_vetor:
        print(f"AVISO: sem embedding do roteiro em {', '.join(sem_vetor)}. "
              "Ligue LLM_EMBEDDINGS_ATIVO=1 no .env e rode de novo.")


if __name__ == "__main__":
    main()
