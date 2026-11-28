"""Rede de casos de uma quadrilha e privacidade entre clientes."""

import hashlib
import time
from collections import Counter, defaultdict, deque
from datetime import datetime

from app import casos, db
from app.ia.extracao import FUSO
from app.ia.normalizacao import chave_de_vinculo, telefone_de_vinculo
from app.schemas import CasoRede, Indicador, LigacaoRoteiro, Rede, RedeResumo, RegistroCaso

CACHE_S = 30
_cache: dict[tuple[str, str], tuple[float, Rede]] = {}


class RedeNaoEncontrada(Exception):
    pass


def metadados(codigo):
    rede = next((r for r in db.repo.listar_redes() if r["codigo"] == codigo), None)
    if rede is None:
        raise RedeNaoEncontrada
    return rede


def _data(valor):
    d = datetime.fromisoformat(str(valor).replace("Z", "+00:00"))
    return d.astimezone(FUSO) if d.tzinfo else d.replace(tzinfo=FUSO)


def _id(vinculo):
    return ("t:" if vinculo.startswith("telefone:") else "k:") + hashlib.sha1(vinculo.encode()).hexdigest()[:12]


def montar_rede(codigo: str, cliente_id: str) -> Rede:
    agora = time.monotonic()
    guardada = _cache.get((codigo, cliente_id))
    if guardada and agora - guardada[0] < CACHE_S:
        return guardada[1]
    rede = _montar(codigo, cliente_id)
    _cache[(codigo, cliente_id)] = (agora, rede)
    return rede


def _montar(codigo, cliente_id):
    meta = metadados(codigo)
    linhas = db.repo.casos_da_rede(codigo)
    por_id = {c["id"]: c for c in linhas}
    ligacoes = [l for l in db.repo.ligacoes_dos_casos(list(por_id))
                if l["caso_origem"] in por_id and l["caso_destino"] in por_id]
    adj = defaultdict(set)
    roteiros = {}
    for l in ligacoes:
        a, b = l["caso_origem"], l["caso_destino"]
        if l["motivo"] == "roteiro":
            par = tuple(sorted((a, b)))
            roteiros[par] = max(l["score"], roteiros.get(par, 0))
        else:
            adj[a].add(b)
            adj[b].add(a)
    proprios_novos = [c for c in linhas if c["cliente_id"] == cliente_id and c.get("carga_ref") is None]
    proprios_exatos = [c for c in proprios_novos if adj[c["id"]]]
    com_ligacao = [c for c in linhas if adj[c["id"]]]
    if proprios_exatos:
        raiz = min(proprios_exatos, key=lambda c: _data(c["criado_em"]))["id"]
    elif proprios_novos:
        raiz = max(proprios_novos, key=lambda c: _data(c["criado_em"]))["id"]
    elif com_ligacao:
        raiz = max(com_ligacao, key=lambda c: _data(c["criado_em"]))["id"]
    elif linhas:
        raiz = max(linhas, key=lambda c: _data(c["criado_em"]))["id"]
    else:
        raiz = ""
    niveis = {raiz: 1} if raiz else {}
    fila = deque([raiz] if raiz else [])
    while fila:
        atual = fila.popleft()
        for outro in sorted(adj[atual]):
            if outro not in niveis:
                niveis[outro] = min(3, niveis[atual] + 1)
                fila.append(outro)
    registros = {i: RegistroCaso.model_validate(c["registro"]) for i, c in por_id.items()}
    vinculos = {i: casos.vinculos(r) for i, r in registros.items()}
    contagem = Counter(v for vs in vinculos.values() for v in vs)
    contas = {i["valor"]: i["conta_cliente_id"] for i in db.repo.indicadores_por_valor(list(contagem))}
    executadas = {e["acao_id"] for e in db.repo.execucoes_da_rede(codigo, cliente_id)}
    indicadores = {}
    for i, vs in vinculos.items():
        for vinculo, (tipo, valor) in vs.items():
            if contagem[vinculo] < 2 and i != raiz:
                continue
            propria = contas.get(vinculo) == cliente_id
            contido = ("tels" if tipo == "telefone" else "bloqueio" if propria else "dict") in executadas
            indicadores[_id(vinculo)] = Indicador(id=_id(vinculo), tipo=tipo,
                                                  rotulo=casos.mascarar(tipo, valor) or "****",
                                                  conta_propria=propria, contido=contido)
    hoje = datetime.now(FUSO).date()
    lista = []
    for c in linhas:
        i, r = c["id"], registros[c["id"]]
        proprio = c["cliente_id"] == cliente_id
        tel = telefone_de_vinculo(r.contato.telefone)
        chave = chave_de_vinculo(r.dinheiro.chave_pix, r.dinheiro.tipo_chave)
        lista.append(CasoRede(id=i, proprio=proprio, dia=max(0, min(18, 18 - (hoje - _data(c["criado_em"]).date()).days)),
                              criado_em=_data(c["criado_em"]), tipologia=r.contato.tipologia, nivel=niveis.get(i, 4),
                              telefone_id=_id(tel) if tel else None, chave_id=_id(chave) if chave else None,
                              valor=r.dinheiro.valor if proprio else None,
                              nome_vitima=c.get("nome_vitima") if proprio else None,
                              idade_vitima=c.get("idade_vitima") if proprio else None))
    lista.sort(key=lambda c: (c.nivel, c.criado_em, c.id))
    status = ("contida" if len(executadas) >= 8 else "em contenção" if len(executadas) >= 5
              else "crescendo" if any(c.dia >= 17 for c in lista) else "ativa")
    return Rede(codigo=codigo, nome=meta["nome"], titulo=meta["titulo"], status=status, caso_raiz=raiz,
                roteiro=meta["roteiro"], casos=lista, indicadores=list(indicadores.values()),
                roteiros=[LigacaoRoteiro(a=a, b=b, score=score) for (a, b), score in roteiros.items()])


def listar_redes(cliente_id):
    resultado = []
    for meta in db.repo.listar_redes():
        rede = montar_rede(meta["codigo"], cliente_id)
        resultado.append(RedeResumo(codigo=rede.codigo, nome=rede.nome, titulo=rede.titulo,
                                    status=rede.status, n_casos=len(rede.casos)))
    return resultado
