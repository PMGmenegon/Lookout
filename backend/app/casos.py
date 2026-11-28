"""Criar caso, indicadores, ligações e privacidade entre clientes (Pessoa 2)."""

import base64
import binascii
import hashlib
import logging
import os
import uuid
from collections import Counter, defaultdict
from datetime import datetime

import networkx as nx

from app import db
from app.ia.extracao import FUSO, extrair
from app.ia.normalizacao import chave_de_vinculo, mascarar_telefone, telefone_de_vinculo
from app.schemas import Anexo, CasoDetalhe, ItemCaixa, LigacaoResumo, RegistroCaso

log = logging.getLogger(__name__)

CLIENTES = {"citibank": "Citibank", "inst_b": "Instituição B", "inst_c": "Instituição C",
            "inst_d": "Instituição D", "inst_e": "Instituição E"}
RELATO_MINIMO = 20
MAX_PRINTS = 2  # 2 transcrições + 1 extração cabem no orçamento padrão da IA (LLM_MAX_CHAMADAS=3)
MAX_BYTES_PRINT = 4 * 1024 * 1024  # mesmo limite de app/ia/imagem.py
_ASSINATURAS = {
    "image/png": lambda d: d.startswith(b"\x89PNG\r\n\x1a\n"),
    "image/jpeg": lambda d: d.startswith(b"\xff\xd8\xff"),
    "image/webp": lambda d: d.startswith(b"RIFF") and d[8:12] == b"WEBP",
}
MAX_ROTEIRO = 5  # ligações por roteiro por caso: basta para entrar na rede sem poluir a ficha
LIMIAR_PADRAO = "0.90"  # com 0.80, falso parente ligava com falsa central no teste real da Pessoa 1


class PrintInvalido(Exception):
    """A mensagem pode ir para o usuário (422)."""


def ler_prints(prints: list[dict]) -> list[tuple[bytes, str]]:
    """[{mime, dados em base64}] -> [(bytes, mime)]. Confere quantidade, tipo, tamanho e assinatura do arquivo."""
    if len(prints) > MAX_PRINTS:
        raise PrintInvalido(f"Envie no máximo {MAX_PRINTS} imagens por relato.")
    lidos = []
    for p in prints:
        mime, dados = (p.get("mime") or "").strip().lower(), p.get("dados") or ""
        if dados.startswith("data:") and "," in dados:  # aceita o formato que o navegador gera (data URL)
            dados = dados.split(",", 1)[1]
        try:
            conteudo = base64.b64decode(dados, validate=True)
        except (binascii.Error, ValueError):
            conteudo = b""
        if not conteudo or mime not in _ASSINATURAS or not _ASSINATURAS[mime](conteudo):
            raise PrintInvalido("Imagem inválida. Envie um print em PNG, JPEG ou WebP.")
        if len(conteudo) > MAX_BYTES_PRINT:
            raise PrintInvalido("Imagem grande demais. O limite é 4 MB por print.")
        lidos.append((conteudo, mime))
    return lidos


def _extrair_com_prints(relato: str, prints: list[tuple[bytes, str]]) -> RegistroCaso:
    """Separado para os testes trocarem; a IA transcreve os prints e extrai tudo como um relato só."""
    from app.ia.imagem import extrair_relato_com_prints

    return extrair_relato_com_prints(relato, prints)


def _guardar_prints(caso_id: str, prints: list[tuple[bytes, str]]) -> None:
    """Falha aqui não derruba o caso: a ficha já foi extraída e gravada."""
    try:
        db.repo.inserir_anexos(caso_id, [
            {"ordem": i, "mime": mime, "dados": base64.b64encode(dados).decode()}
            for i, (dados, mime) in enumerate(prints, start=1)
        ])
    except Exception as e:
        log.warning("Print do caso %s não foi guardado: %s", caso_id, type(e).__name__)


class CasoNaoEncontrado(Exception):
    pass


def mascarar_chave(chave: str | None) -> str | None:
    """con***@exemplo.com · +55 83 9****-0050 · ****0055 (nunca a chave inteira)."""
    if not chave:
        return None
    if chave.startswith("conta:") and "-" in chave:
        agencia, conta = chave[6:].split("-", 1)
        return f"Ag {agencia} · ****{conta[-4:]}"
    if "@" in chave:
        usuario, dominio = chave.split("@", 1)
        return f"{usuario[:3]}***@{dominio}"
    if chave.startswith("+55") and (tel := mascarar_telefone(chave)):
        return tel
    return "****" + chave[-4:]


def _gerar_embedding(texto: str) -> list[float] | None:
    """Embedding do roteiro (Pessoa 1). Enquanto o módulo não existir, segue sem ligação por roteiro."""
    try:
        from app.ia.embeddings import gerar_embedding
    except ImportError:
        return None
    return gerar_embedding(texto)


def _texto_do_roteiro(registro: RegistroCaso) -> str:
    """O fingerprint da Pessoa 1 separa melhor os golpes do que o resumo cru; sem o módulo, vai o resumo."""
    try:
        from app.ia.fingerprint import fingerprint
    except ImportError:
        return registro.contato.roteiro_resumo
    return fingerprint(registro)


def vinculos(registro: RegistroCaso) -> dict[str, tuple[str, str]]:
    """Vínculo -> (motivo, valor). Só o que tem vínculo liga casos (regra da Pessoa 1).

    Chave Pix do tipo telefone gera o mesmo vínculo de um telefone de contato, e a ligação sai como "telefone".
    Chave de tipo desconhecido não gera vínculo.
    """
    saida = {}
    if v := telefone_de_vinculo(registro.contato.telefone):
        saida[v] = ("telefone", registro.contato.telefone)
    if v := chave_de_vinculo(registro.dinheiro.chave_pix, registro.dinheiro.tipo_chave):
        saida.setdefault(v, ("telefone" if v.startswith("telefone:") else "chave_pix", registro.dinheiro.chave_pix))
    return saida


def valor_em_comum(a: RegistroCaso, b: RegistroCaso, motivo: str) -> str | None:
    """O telefone ou a chave que liga os dois casos, para mascarar. None se não houver."""
    de_b = vinculos(b)
    return next((valor for v, (m, valor) in vinculos(a).items() if m == motivo and v in de_b), None)


def mascarar(motivo: str, valor: str | None) -> str | None:
    return mascarar_telefone(valor) if motivo == "telefone" else mascarar_chave(valor)


def _ligar_por_indicadores(caso_id: str, registro: RegistroCaso) -> None:
    indicadores = [(motivo, vinculo) for vinculo, (motivo, _) in vinculos(registro).items()]
    novas = []
    for tipo, valor in indicadores:
        if not valor:
            continue
        indicador_id = db.repo.upsert_indicador(tipo, valor)
        outros = [c for c in db.repo.casos_do_indicador(indicador_id) if c != caso_id]
        db.repo.vincular_indicador(caso_id, indicador_id)
        novas += [{"caso_origem": caso_id, "caso_destino": c, "motivo": tipo, "score": 1.0} for c in outros]
    # Telefone de contato e chave do tipo telefone podem levar ao mesmo caso pelo mesmo motivo.
    db.repo.inserir_ligacoes(list({(l["caso_destino"], l["motivo"]): l for l in novas}.values()))


def _ligar_por_roteiro(caso_id: str, registro: RegistroCaso) -> None:
    """Falha aqui nunca vira erro para o usuário: o caso fica só sem a ligação por roteiro."""
    if not registro.contato.roteiro_resumo:
        return
    try:
        embedding = _gerar_embedding(_texto_do_roteiro(registro))
        if not embedding:
            return
        db.repo.salvar_embedding(caso_id, embedding)
        limiar = float(os.getenv("ROTEIRO_LIMIAR") or LIMIAR_PADRAO)
        # Quem já está ligado por telefone ou chave não ganha uma segunda ligação por roteiro.
        ja_ligados = {l["caso_destino"] for l in db.repo.ligacoes_do_caso(caso_id) if l["caso_origem"] == caso_id}
        parecidos = [p for p in db.repo.roteiros_parecidos(embedding, limiar, caso_id) if p["id"] not in ja_ligados]
        db.repo.inserir_ligacoes(
            [
                {"caso_origem": caso_id, "caso_destino": p["id"], "motivo": "roteiro", "score": p["similaridade"]}
                for p in parecidos[:MAX_ROTEIRO]
            ]
        )
    except Exception as e:
        log.warning("Ligação por roteiro falhou no caso %s: %s", caso_id, type(e).__name__)


def _montar_detalhe(caso: dict) -> CasoDetalhe:
    """Aplica a regra de privacidade: do outro caso sai só id, motivo, tipologia, data e indicador mascarado."""
    registro = RegistroCaso.model_validate(caso["registro"])
    ligacoes = db.repo.ligacoes_do_caso(caso["id"])
    outro_id = lambda l: l["caso_destino"] if l["caso_origem"] == caso["id"] else l["caso_origem"]  # noqa: E731
    outros = {c["id"]: c for c in db.repo.obter_casos(list({outro_id(l) for l in ligacoes}))}
    exatos = {outro_id(l) for l in ligacoes if l["motivo"] != "roteiro"}
    resumos, vistos = [], set()
    for l in ligacoes:
        outro = outros.get(outro_id(l))
        if not outro or (outro["id"], l["motivo"]) in vistos or (l["motivo"] == "roteiro" and outro["id"] in exatos):
            continue
        vistos.add((outro["id"], l["motivo"]))
        do_outro = RegistroCaso.model_validate(outro["registro"])
        resumos.append(
            LigacaoResumo(
                caso_id=outro["id"],
                caso_id_curto=outro["id"][:6],
                motivo=l["motivo"],
                score=l["score"],
                outro_cliente=outro["cliente_id"] != caso["cliente_id"],
                tipologia=do_outro.contato.tipologia,
                criado_em=outro["criado_em"],
                indicador_mascarado=mascarar(l["motivo"], valor_em_comum(registro, do_outro, l["motivo"])),
                nome_vitima=outro.get("nome_vitima") if outro["cliente_id"] == caso["cliente_id"] else None,
                rede=outro.get("rede_codigo"),
            )
        )
    resumos.sort(key=lambda r: (r.motivo == "roteiro", -r.score, r.criado_em))
    return CasoDetalhe(
        caso_id=caso["id"],
        caso_id_curto=caso["id"][:6],
        cliente_id=caso["cliente_id"],
        criado_em=caso["criado_em"],
        relato=caso["relato"],
        nome_vitima=caso.get("nome_vitima"),
        idade_vitima=caso.get("idade_vitima"),
        canal_entrada=caso.get("canal_entrada"),
        registro=registro,
        ligacoes=resumos,
        rede=caso.get("rede_codigo"),
    )


def criar_caso(cliente_id: str, relato: str, nome_vitima=None, idade_vitima=None, canal_entrada=None,
               prints: list[tuple[bytes, str]] | None = None) -> CasoDetalhe:
    """Fluxo do POST /casos (passos 2 a 7). Lança ErroIA se a IA falhar em todas as tentativas."""
    registro = _extrair_com_prints(relato, prints) if prints else extrair(relato, datetime.now(FUSO))
    return criar_caso_de_registro(cliente_id, relato, registro, nome_vitima, idade_vitima, canal_entrada, prints)


def criar_caso_de_registro(cliente_id: str, relato: str, registro: RegistroCaso, nome_vitima=None,
                           idade_vitima=None, canal_entrada=None, prints=None) -> CasoDetalhe:
    caso = db.repo.inserir_caso(cliente_id, relato, registro.model_dump(mode="json"), registro.contato.roteiro_resumo,
                                nome_vitima=nome_vitima, idade_vitima=idade_vitima, canal_entrada=canal_entrada)
    if prints:
        _guardar_prints(caso["id"], prints)
    _ligar_por_indicadores(caso["id"], registro)
    _ligar_por_roteiro(caso["id"], registro)
    detalhe = _montar_detalhe(caso)
    distintos = {}
    for ligacao in detalhe.ligacoes:
        if ligacao.rede:
            distintos.setdefault(ligacao.caso_id, ligacao.rede)
    if distintos:
        codigo = Counter(distintos.values()).most_common(1)[0][0]
        db.repo.atualizar_rede(caso["id"], codigo)
        detalhe.rede = codigo
    from app import redes
    redes._cache.clear()
    return detalhe


def listar_casos(cliente_id: str) -> list[ItemCaixa]:
    linhas = db.repo.casos_do_cliente(cliente_id)
    ids = [c["id"] for c in linhas]
    ligados = defaultdict(set)
    for lig in db.repo.ligacoes_dos_casos(ids):
        a, b = lig["caso_origem"], lig["caso_destino"]
        ligados[a].add(b)
        ligados[b].add(a)
    return [ItemCaixa(caso_id=c["id"], caso_id_curto=c["id"][:6], nome_vitima=c.get("nome_vitima"),
                      canal_entrada=c.get("canal_entrada"), criado_em=c["criado_em"],
                      tipologia=RegistroCaso.model_validate(c["registro"]).contato.tipologia,
                      valor=RegistroCaso.model_validate(c["registro"]).dinheiro.valor,
                      n_ligacoes=len(ligados[c["id"]]), rede=c.get("rede_codigo")) for c in linhas]


def conferir_dono(caso_id: str, cliente_id: str) -> dict:
    """Linha do caso, se for do cliente. Caso de outro cliente responde igual a caso inexistente."""
    try:
        uuid.UUID(caso_id)
    except ValueError:
        raise CasoNaoEncontrado from None
    casos = db.repo.obter_casos([caso_id])
    if not casos or casos[0]["cliente_id"] != cliente_id:
        raise CasoNaoEncontrado
    return casos[0]


def obter_caso(caso_id: str, cliente_id: str) -> CasoDetalhe:
    return _montar_detalhe(conferir_dono(caso_id, cliente_id))


def obter_anexos(caso_id: str, cliente_id: str) -> list[Anexo]:
    """Prints do caso, só para o dono. Caso de outro cliente responde igual a caso inexistente."""
    conferir_dono(caso_id, cliente_id)
    return [Anexo(**a) for a in db.repo.anexos_do_caso(caso_id)]


def _no_indicador(tipo: str, valor: str) -> dict:
    """Nó de telefone ou chave. O id é um hash para o valor completo nunca sair da API."""
    mascara = mascarar(tipo, valor)
    return {
        "id": f"{tipo}-{hashlib.sha1(valor.encode()).hexdigest()[:10]}",
        "type": tipo,
        "label": mascara or "****",
        "proprio": False,
    }


def montar_grafo(caso_id: str, cliente_id: str, profundidade: int = 2) -> dict:
    """Fluxo do GET /casos/{id}/grafo: casos ligados até a profundidade dada e os indicadores em comum."""
    obter_caso(caso_id, cliente_id)

    ligacoes, distancia, fronteira = {}, {caso_id: 0}, [caso_id]
    for nivel in range(1, profundidade + 1):
        proxima = []
        for atual in fronteira:
            for l in db.repo.ligacoes_do_caso(atual):
                par = tuple(sorted((l["caso_origem"], l["caso_destino"])))
                ligacoes[(par, l["motivo"])] = l
                outro = par[0] if par[1] == atual else par[1]
                if outro not in distancia:
                    distancia[outro] = nivel
                    proxima.append(outro)
        fronteira = proxima

    casos = {c["id"]: c for c in db.repo.obter_casos(list(distancia))}
    registros = {i: RegistroCaso.model_validate(c["registro"]) for i, c in casos.items()}

    g = nx.Graph()
    for i, c in casos.items():
        proprio = c["cliente_id"] == cliente_id
        dono = CLIENTES.get(c["cliente_id"], "Outra instituição") if proprio else "Outra instituição"
        tipologia = registros[i].contato.tipologia.value.replace("_", " ")
        g.add_node(i, type="caso", label=f"#{i[:6]} · {dono} · {tipologia}", proprio=proprio)

    for (par, motivo), _ in ligacoes.items():
        if par[0] not in casos or par[1] not in casos:
            continue
        if motivo == "roteiro":
            g.add_edge(par[0], par[1], label="roteiro")
            continue
        valor = valor_em_comum(registros[par[0]], registros[par[1]], motivo)
        if not valor:
            continue
        no = _no_indicador(motivo, valor)
        g.add_node(no["id"], **{k: v for k, v in no.items() if k != "id"})
        for c in par:
            g.add_edge(c, no["id"], label="telefone" if motivo == "telefone" else "chave")

    componente = g.subgraph(nx.node_connected_component(g, caso_id))
    nodes = [{"id": n, **d} for n, d in componente.nodes(data=True)]
    edges = [
        {"id": f"{min(a, b)}--{max(a, b)}", "source": a, "target": b, "label": d["label"]}
        for a, b, d in componente.edges(data=True)
    ]
    return {"nodes": nodes, "edges": edges}
