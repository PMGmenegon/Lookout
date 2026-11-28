"""Rede de casos de uma quadrilha: busca em largura nas ligações e privacidade (Pessoa 2)."""

import time
from datetime import datetime

from app import casos, db
from app.ia.extracao import FUSO
from app.schemas import CasoRede, Indicador, Rede, RegistroCaso

MAX_CASOS = 200
CACHE_S = 30
_cache: dict[tuple[str, str], tuple[float, Rede]] = {}
OUTRA = "Outra instituição"


def _outro(ligacao: dict, caso_id: str) -> str:
    return ligacao["caso_destino"] if ligacao["caso_origem"] == caso_id else ligacao["caso_origem"]


def _niveis(origem: str) -> tuple[dict[str, int], dict[str, tuple[str, float]]]:
    """Nível 1 a 3 pela distância nas ligações exatas; nível 4 para quem só entra pelo roteiro (e a cadeia dele)."""
    nivel, fronteira, roteiros = {origem: 1}, [origem], []
    while fronteira and len(nivel) < MAX_CASOS:
        proxima = []
        ligacoes = db.repo.ligacoes_dos_casos(fronteira)
        for atual in fronteira:
            for l in ligacoes:
                if atual not in (l["caso_origem"], l["caso_destino"]):
                    continue
                if l["motivo"] == "roteiro":
                    roteiros.append((atual, _outro(l, atual), l["score"]))
                elif _outro(l, atual) not in nivel:
                    nivel[_outro(l, atual)] = min(nivel[atual] + 1, 3)
                    proxima.append(_outro(l, atual))
        fronteira = proxima
    similar = {}
    for dentro, fora, score in roteiros:
        if fora not in nivel and score > similar.get(fora, ("", 0.0))[1]:
            similar[fora] = (dentro, score)
    # Quem entrou só pelo roteiro traz junto os casos dos seus telefones e chaves (também nível 4):
    # um relato com telefone novo e roteiro conhecido mostra a rede inteira. Roteiro de roteiro não conta.
    fronteira = list(similar)
    for i in fronteira:
        nivel[i] = 4
    while fronteira and len(nivel) < MAX_CASOS:
        proxima = []
        for l in db.repo.ligacoes_dos_casos(fronteira):
            for a, b in ((l["caso_origem"], l["caso_destino"]), (l["caso_destino"], l["caso_origem"])):
                if l["motivo"] != "roteiro" and a in fronteira and b not in nivel:
                    nivel[b] = 4
                    proxima.append(b)
        fronteira = proxima
    return nivel, similar


def _momento(caso: dict, registro: RegistroCaso) -> datetime:
    quando = registro.dinheiro.data_hora or datetime.fromisoformat(str(caso["criado_em"]).replace("Z", "+00:00"))
    return quando.astimezone(FUSO) if quando.tzinfo else quando


def montar_rede(caso_id: str, cliente_id: str) -> Rede:
    """Fluxo do GET /redes/{caso_id}. Lança CasoNaoEncontrado se o caso não for do cliente.

    A tela pede rede, dossiê e ações em sequência; o cache curto evita refazer a busca a cada uma.
    """
    agora = time.monotonic()
    guardada = _cache.get((caso_id, cliente_id))
    if guardada and agora - guardada[0] < CACHE_S:
        return guardada[1]
    rede = _montar(caso_id, cliente_id)
    _cache[(caso_id, cliente_id)] = (agora, rede)
    return rede


def _montar(caso_id: str, cliente_id: str) -> Rede:
    casos.conferir_dono(caso_id, cliente_id)
    nivel, similar = _niveis(caso_id)
    linhas = {c["id"]: c for c in db.repo.obter_casos([*nivel, *similar])}
    registros = {i: RegistroCaso.model_validate(c["registro"]) for i, c in linhas.items()}

    de_cada = {i: casos.vinculos(r) for i, r in registros.items()}
    contas = {
        i["valor"]: i["conta_cliente_id"]
        for i in db.repo.indicadores_por_valor(list({v for d in de_cada.values() for v in d}))
    }
    indicadores: dict[str, Indicador] = {}

    def indicador(caso: str, valor: str | None, tipo: str) -> str | None:
        """Chave Pix que é telefone vira o mesmo nó do telefone de contato, como na ligação."""
        if not valor:
            return None
        vinculo, tipo = next(((v, m) for v, (m, bruto) in de_cada[caso].items() if bruto == valor), (None, tipo))
        no = casos._no_indicador(tipo, valor)
        propria = tipo == "chave_pix" and contas.get(vinculo) == cliente_id
        label = f"Conta na {casos.CLIENTES[cliente_id]} · {casos.mascarar_chave(valor)}" if propria else no["label"]
        indicadores.setdefault(no["id"], Indicador(id=no["id"], tipo=tipo, label=label, conta_propria=propria))
        return no["id"]

    lista = []
    for i, c in linhas.items():
        r, proprio = registros[i], c["cliente_id"] == cliente_id
        quando = _momento(c, r)
        lista.append(
            CasoRede(
                id=i,
                proprio=proprio,
                dia=quando.date(),
                hora=quando.hour,
                tipologia=r.contato.tipologia,
                valor=r.dinheiro.valor if proprio else None,
                idade_vitima=c.get("idade_vitima") if proprio else None,
                telefone_id=indicador(i, r.contato.telefone, "telefone"),
                chave_id=indicador(i, r.dinheiro.chave_pix, "chave_pix"),
                nivel=nivel.get(i, 4),
                roteiro_similar_a=similar[i][0] if i in similar else None,
                similaridade=similar[i][1] if i in similar else None,
                instituicao=casos.CLIENTES[cliente_id] if proprio else OUTRA,
            )
        )
    lista.sort(key=lambda c: (c.nivel, c.dia, c.hora, c.id))

    # O caso criado pela API não tem código; herda o da rede em que entrou.
    origem = next((c for c in [linhas[caso_id], *linhas.values()] if c.get("rede_codigo")), linhas[caso_id])
    tipologia = registros[caso_id].contato.tipologia.value.replace("_", " ")
    return Rede(
        id=origem.get("rede_codigo") or f"LK-{caso_id[:4].upper()}",
        titulo=origem.get("rede_titulo") or tipologia,
        caso_origem=caso_id,
        casos=lista,
        indicadores=list(indicadores.values()),
        roteiro_resumo=registros[caso_id].contato.roteiro_resumo,
    )
