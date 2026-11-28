"""Banco em memória para a demo e os testes."""

import math
import uuid
from datetime import datetime, timezone


class RepoMemoria:
    def __init__(self):
        self.casos, self.indicadores, self.vinculos, self.ligacoes = {}, {}, set(), []
        self.embeddings, self.parecidos, self.contas = {}, None, {}
        self.execucoes, self.redes, self.anexos = [], {}, {}
        self.alertas = {}

    def inserir_caso(self, cliente_id, relato, registro, roteiro_resumo, nome_vitima=None,
                     idade_vitima=None, canal_entrada=None):
        caso = {"id": str(uuid.uuid4()), "cliente_id": cliente_id, "relato": relato, "registro": registro,
                "roteiro_resumo": roteiro_resumo, "nome_vitima": nome_vitima, "idade_vitima": idade_vitima,
                "canal_entrada": canal_entrada, "carga_ref": None, "rede_codigo": None,
                "rede_titulo": None, "criado_em": datetime.now(timezone.utc).isoformat()}
        self.casos[caso["id"]] = caso
        return caso

    def obter_casos(self, ids):
        return [self.casos[i] for i in ids if i in self.casos]

    def casos_do_cliente(self, cliente_id):
        return sorted((c for c in self.casos.values() if c["cliente_id"] == cliente_id),
                      key=lambda c: datetime.fromisoformat(str(c["criado_em"]).replace("Z", "+00:00")),
                      reverse=True)[:500]

    def casos_da_rede(self, codigo):
        return [c for c in self.casos.values() if c.get("rede_codigo") == codigo]

    def listar_redes(self):
        return sorted(self.redes.values(), key=lambda r: r["ordem"])

    def atualizar_rede(self, caso_id, codigo):
        self.casos[caso_id]["rede_codigo"] = codigo

    def upsert_indicador(self, tipo, valor):
        return self.indicadores.setdefault((tipo, valor), str(uuid.uuid4()))

    def vincular_indicador(self, caso_id, indicador_id):
        self.vinculos.add((caso_id, indicador_id))

    def casos_do_indicador(self, indicador_id):
        return [c for c, i in self.vinculos if i == indicador_id]

    def inserir_ligacoes(self, ligacoes):
        existentes = {(l["caso_origem"], l["caso_destino"], l["motivo"]) for l in self.ligacoes}
        for ligacao in ligacoes:
            chave = (ligacao["caso_origem"], ligacao["caso_destino"], ligacao["motivo"])
            if chave not in existentes:
                self.ligacoes.append(ligacao)
                existentes.add(chave)

    def ligacoes_do_caso(self, caso_id):
        return self.ligacoes_dos_casos([caso_id])

    def ligacoes_dos_casos(self, ids):
        ids = set(ids)
        return [l for l in self.ligacoes if l["caso_origem"] in ids or l["caso_destino"] in ids]

    def indicadores_por_valor(self, valores):
        return [{"tipo": t, "valor": v, "conta_cliente_id": self.contas.get(v)}
                for t, v in self.indicadores if v in valores]

    def indicador_com_casos(self, tipo, valor):
        indicador_id = self.indicadores.get((tipo, valor))
        if indicador_id is None:
            return None
        return {"id": indicador_id, "conta_cliente_id": self.contas.get(valor),
                "casos": [self.casos[i] for i in self.casos_do_indicador(indicador_id) if i in self.casos]}

    def inserir_alerta(self, linha):
        alerta = {"id": str(uuid.uuid4()), "criado_em": datetime.now(timezone.utc).isoformat(), "status": "novo",
                  "analista": None, "decidido_em": None, "caso_id": None, **linha}
        self.alertas[alerta["id"]] = alerta
        return alerta

    def listar_alertas(self, cliente_id):
        linhas = [a for a in self.alertas.values() if a["cliente_id"] == cliente_id]
        linhas.sort(key=lambda a: (a["status"] != "novo",
                                  -datetime.fromisoformat(str(a["criado_em"]).replace("Z", "+00:00")).timestamp()))
        return linhas[:100]

    def obter_alerta(self, alerta_id):
        return self.alertas.get(alerta_id)

    def atualizar_alerta(self, alerta_id, campos):
        self.alertas[alerta_id].update(campos)
        return self.alertas[alerta_id]

    def apagar_alertas(self):
        self.alertas.clear()

    def execucoes_da_rede(self, codigo, cliente_id):
        return [e for e in self.execucoes if e.get("rede_codigo") == codigo and e["cliente_id"] == cliente_id]

    def inserir_execucao(self, linha):
        nova = {"id": str(uuid.uuid4()), "executada_em": datetime.now(timezone.utc).isoformat(), **linha}
        self.execucoes.append(nova)
        return nova

    def inserir_anexos(self, caso_id, anexos):
        self.anexos.setdefault(caso_id, []).extend(anexos)

    def anexos_do_caso(self, caso_id):
        return sorted(self.anexos.get(caso_id, []), key=lambda a: a["ordem"])

    def salvar_embedding(self, caso_id, embedding):
        self.embeddings[caso_id] = embedding

    def roteiros_parecidos(self, embedding, limiar, excluir):
        if self.parecidos is not None:
            return [p for p in self.parecidos if p["id"] != excluir and p["similaridade"] >= limiar]
        norma = math.sqrt(sum(x * x for x in embedding))
        resultado = []
        for caso_id, vetor in self.embeddings.items():
            n = math.sqrt(sum(x * x for x in vetor))
            if caso_id != excluir and n and norma and len(vetor) == len(embedding):
                score = sum(a * b for a, b in zip(embedding, vetor)) / (norma * n)
                if score >= limiar:
                    resultado.append({"id": caso_id, "cliente_id": self.casos[caso_id]["cliente_id"],
                                      "similaridade": score})
        return sorted(resultado, key=lambda p: p["similaridade"], reverse=True)[:20]

    def reset_demo(self):
        removidos = {i for i, c in self.casos.items() if c.get("carga_ref") is None}
        self.casos = {i: c for i, c in self.casos.items() if i not in removidos}
        self.vinculos = {(c, i) for c, i in self.vinculos if c not in removidos}
        self.ligacoes = [l for l in self.ligacoes if l["caso_origem"] not in removidos
                         and l["caso_destino"] not in removidos]
        self.embeddings = {i: e for i, e in self.embeddings.items() if i not in removidos}
        self.anexos = {i: a for i, a in self.anexos.items() if i not in removidos}
        self.execucoes.clear()
