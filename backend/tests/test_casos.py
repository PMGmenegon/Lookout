"""POST /casos e GET /casos/{id} com extrator falso e banco em memória. Só dados fictícios."""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import casos
from app.ia.extracao import ErroIA, registro_vazio
from app.main import app
from app.schemas import RegistroCaso, TipoChave

EXEMPLO = json.loads((Path(__file__).resolve().parents[2] / "docs" / "caso_exemplo.json").read_text())["registro"]
RELATO_MARIA = "me ligaram do (83) 99812-0050 dizendo que eram da central do banco, fiz um pix de 2 mil"
RELATO_JOAO = "ligaram do 83 9 9812 0050 falando de compra estranha, passei 3.500 pra conta segura"
cliente = TestClient(app, raise_server_exceptions=False)


def registro(telefone="+5583998120050", chave="seguranca.central@exemplo.com") -> RegistroCaso:
    r = RegistroCaso.model_validate(EXEMPLO)
    r.contato.telefone, r.dinheiro.chave_pix = telefone, chave
    return r


@pytest.fixture
def extrator(monkeypatch, repo):
    """Fila de registros que o extrair() falso devolve, na ordem."""
    fila = []
    monkeypatch.setattr(casos, "extrair", lambda relato, hoje: fila.pop(0))
    return fila


def criar(cliente_id, relato):
    return cliente.post("/casos", json={"cliente_id": cliente_id, "relato": relato})


def test_caso_novo_sem_ligacoes(extrator, repo):
    extrator.append(registro())
    r = criar("fintech_a", RELATO_MARIA)
    assert r.status_code == 201
    corpo = r.json()
    assert corpo["cliente_id"] == "fintech_a" and corpo["relato"] == RELATO_MARIA
    assert corpo["caso_id_curto"] == corpo["caso_id"][:6]
    assert corpo["registro"]["contato"]["telefone"] == "+5583998120050"
    assert corpo["ligacoes"] == []
    assert len(repo.casos) == 1


def test_mesmo_telefone_em_outro_cliente_liga_sem_vazar_relato(extrator):
    extrator += [registro(chave="um@exemplo.com"), registro(chave="outro@exemplo.com")]
    maria = criar("fintech_a", RELATO_MARIA).json()
    r = criar("fintech_b", RELATO_JOAO)
    joao = r.json()
    assert len(joao["ligacoes"]) == 1
    lig = joao["ligacoes"][0]
    assert lig["caso_id"] == maria["caso_id"]
    assert (lig["motivo"], lig["score"], lig["outro_cliente"]) == ("telefone", 1.0, True)
    assert lig["indicador_mascarado"] == "+55 83 9****-0050"
    assert RELATO_MARIA not in r.text and "um@exemplo.com" not in r.text
    assert set(lig) == {"caso_id", "caso_id_curto", "motivo", "score", "outro_cliente", "tipologia", "criado_em", "indicador_mascarado"}


def test_ligacao_aparece_tambem_no_caso_antigo(extrator):
    extrator += [registro(chave="um@exemplo.com"), registro(chave="outro@exemplo.com")]
    maria = criar("fintech_a", RELATO_MARIA).json()
    joao = criar("fintech_b", RELATO_JOAO).json()
    r = cliente.get(f"/casos/{maria['caso_id']}", params={"cliente_id": "fintech_a"})
    assert r.status_code == 200
    assert [l["caso_id"] for l in r.json()["ligacoes"]] == [joao["caso_id"]]
    assert RELATO_JOAO not in r.text


def test_mesma_chave_liga_com_chave_mascarada(extrator):
    extrator += [registro(telefone="+5583988770051"), registro(telefone="+5583988770052")]
    criar("fintech_a", RELATO_MARIA)
    lig = criar("fintech_a", RELATO_JOAO).json()["ligacoes"]
    assert [(l["motivo"], l["outro_cliente"], l["indicador_mascarado"]) for l in lig] == [("chave_pix", False, "seg***@exemplo.com")]


def test_indicadores_diferentes_nao_ligam(extrator):
    extrator += [registro(), registro(telefone="+5581987650059", chave="avulso@exemplo.com")]
    criar("fintech_a", RELATO_MARIA)
    assert criar("fintech_b", RELATO_JOAO).json()["ligacoes"] == []


def test_ligacao_por_roteiro(extrator, repo, monkeypatch):
    extrator += [registro(), registro(telefone="+5583988770051", chave="outra@exemplo.com")]
    maria = criar("fintech_a", RELATO_MARIA).json()
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": maria["caso_id"], "cliente_id": "fintech_a", "similaridade": 0.93}]
    lig = criar("fintech_b", RELATO_JOAO).json()["ligacoes"]
    assert [(l["motivo"], l["score"], l["indicador_mascarado"]) for l in lig] == [("roteiro", 0.93, None)]


def test_roteiro_nao_repete_quem_ja_ligou_e_tem_teto(extrator, repo, monkeypatch):
    extrator += [registro()] + [registro(telefone=f"+558398877006{i}", chave=f"k{i}@exemplo.com") for i in range(7)]
    extrator.append(registro())  # o caso novo: mesmo telefone e chave do primeiro
    mesmo = criar("fintech_a", RELATO_MARIA).json()["caso_id"]
    outros = [criar("fintech_b", RELATO_JOAO).json()["caso_id"] for _ in range(7)]
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": i, "cliente_id": "fintech_b", "similaridade": 0.95} for i in [mesmo, *outros]]
    lig = criar("fintech_a", RELATO_MARIA).json()["ligacoes"]
    por_roteiro = [l for l in lig if l["motivo"] == "roteiro"]
    assert len(por_roteiro) == casos.MAX_ROTEIRO
    assert {l["motivo"] for l in lig if l["caso_id"] == mesmo} == {"telefone", "chave_pix"}


def test_falha_no_embedding_nao_derruba_o_caso(extrator, monkeypatch):
    extrator.append(registro())
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: 1 / 0)
    assert criar("fintech_a", RELATO_MARIA).status_code == 201


def test_ficha_vazia_nao_cria_indicador(extrator, repo):
    extrator.append(registro_vazio())
    r = criar("fintech_a", "texto qualquer que não é um golpe de verdade")
    assert r.status_code == 201 and r.json()["ligacoes"] == []
    assert repo.indicadores == {}


def test_caso_de_outro_cliente_responde_404(extrator):
    extrator.append(registro())
    maria = criar("fintech_a", RELATO_MARIA).json()
    r = cliente.get(f"/casos/{maria['caso_id']}", params={"cliente_id": "fintech_b"})
    assert r.status_code == 404 and r.json() == {"detail": "Caso não encontrado."}


@pytest.mark.parametrize("caso_id", ["nao-e-uuid", "00000000-0000-4000-8000-000000000000"])
def test_caso_inexistente_responde_404(repo, caso_id):
    assert cliente.get(f"/casos/{caso_id}", params={"cliente_id": "fintech_a"}).status_code == 404


@pytest.mark.parametrize("relato", ["", "   ", "caí num golpe"])
def test_relato_curto_responde_422(extrator, relato):
    r = criar("fintech_a", relato)
    assert r.status_code == 422 and r.json() == {"detail": "Escreva um pouco mais sobre o que aconteceu."}


def test_cliente_invalido_responde_422(extrator):
    assert criar("fintech_x", RELATO_MARIA).status_code == 422
    assert cliente.get("/casos/abc", params={"cliente_id": "fintech_c"}).status_code == 422


def test_corpo_incompleto_responde_422_com_mensagem(repo):
    r = cliente.post("/casos", json={"cliente_id": "fintech_a"})
    assert r.status_code == 422 and isinstance(r.json()["detail"], str)


def test_ia_fora_do_ar_responde_503(monkeypatch, repo):
    def falha(relato, hoje):
        raise ErroIA("timeout")

    monkeypatch.setattr(casos, "extrair", falha)
    r = criar("fintech_a", RELATO_MARIA)
    assert r.status_code == 503 and r.json() == {"detail": "A IA demorou para responder. Tente de novo."}
    assert repo.casos == {}


def test_erro_inesperado_responde_500_amigavel(extrator, repo, monkeypatch):
    extrator.append(registro())
    monkeypatch.setattr(repo, "inserir_caso", lambda *a: 1 / 0)
    r = criar("fintech_a", RELATO_MARIA)
    assert r.status_code == 500 and "detail" in r.json()


def test_mascarar_chave():
    assert casos.mascarar_chave("contato.seguranca@exemplo.com") == "con***@exemplo.com"
    assert casos.mascarar_chave("+5583998120050") == "+55 83 9****-0050"
    assert casos.mascarar_chave("4f2a9c1e-0000-4c7b-8e21-000000000055") == "****0055"
    assert casos.mascarar_chave(None) is None


# --- GET /casos/{id}/grafo ---
def grafo(caso_id, cliente_id):
    return cliente.get(f"/casos/{caso_id}/grafo", params={"cliente_id": cliente_id})


def por_tipo(g, tipo):
    return [n for n in g["nodes"] if n["type"] == tipo]


def test_caso_sozinho_tem_um_no(extrator):
    extrator.append(registro())
    maria = criar("fintech_a", RELATO_MARIA).json()
    g = grafo(maria["caso_id"], "fintech_a").json()
    assert [n["id"] for n in g["nodes"]] == [maria["caso_id"]]
    assert g["nodes"][0]["proprio"] is True and g["nodes"][0]["label"].endswith("· Fintech A · falsa central")
    assert g["edges"] == []


def test_tres_casos_telefone_e_roteiro(extrator, repo, monkeypatch):
    """Cenário da demo: Maria e João pelo telefone; o terceiro só pelo roteiro."""
    extrator += [
        registro(chave="um@exemplo.com"),
        registro(chave="dois@exemplo.com"),
        registro(telefone="+5583998120051", chave="tres@exemplo.com"),
    ]
    maria = criar("fintech_a", RELATO_MARIA).json()
    joao = criar("fintech_b", RELATO_JOAO).json()
    monkeypatch.setattr(casos, "_gerar_embedding", lambda texto: [0.1] * 768)
    repo.parecidos = [{"id": joao["caso_id"], "cliente_id": "fintech_b", "similaridade": 0.9}]
    terceiro = criar("fintech_a", RELATO_MARIA + " de novo").json()

    r = grafo(terceiro["caso_id"], "fintech_a")
    assert r.status_code == 200
    g = r.json()
    assert {n["id"] for n in por_tipo(g, "caso")} == {maria["caso_id"], joao["caso_id"], terceiro["caso_id"]}
    assert [n["label"] for n in por_tipo(g, "telefone")] == ["+55 83 9****-0050"]
    assert sorted(e["label"] for e in g["edges"]) == ["roteiro", "telefone", "telefone"]
    ids = {n["id"] for n in g["nodes"]}
    assert all(e["source"] in ids and e["target"] in ids for e in g["edges"])
    assert len({e["id"] for e in g["edges"]}) == len(g["edges"])
    no_joao = next(n for n in g["nodes"] if n["id"] == joao["caso_id"])
    assert no_joao["proprio"] is False and "Outra instituição" in no_joao["label"]


def test_grafo_nao_vaza_dados(extrator):
    extrator += [registro(chave="um@exemplo.com"), registro(chave="um@exemplo.com")]
    criar("fintech_a", RELATO_MARIA)
    joao = criar("fintech_b", RELATO_JOAO).json()
    r = grafo(joao["caso_id"], "fintech_b")
    assert sorted(e["label"] for e in r.json()["edges"]) == ["chave", "chave", "telefone", "telefone"]
    for proibido in (RELATO_MARIA, "+5583998120050", "um@exemplo.com", "83998120050"):
        assert proibido not in r.text


def test_profundidade_maxima_dois(extrator):
    """Cadeia A-B-C-D por chaves e telefones alternados: D fica fora do grafo de A."""
    extrator += [
        registro(telefone="+5583998120051", chave="a@exemplo.com"),
        registro(telefone="+5583998120051", chave="b@exemplo.com"),
        registro(telefone="+5583998120052", chave="b@exemplo.com"),
        registro(telefone="+5583998120052", chave="d@exemplo.com"),
    ]
    ids = [criar("fintech_a", RELATO_MARIA).json()["caso_id"] for _ in range(4)]
    g = grafo(ids[0], "fintech_a").json()
    assert {n["id"] for n in por_tipo(g, "caso")} == set(ids[:3])


def test_grafo_de_outro_cliente_e_404(extrator):
    extrator.append(registro())
    maria = criar("fintech_a", RELATO_MARIA).json()
    assert grafo(maria["caso_id"], "fintech_b").status_code == 404
    assert grafo("nao-e-uuid", "fintech_a").status_code == 404
    assert grafo(maria["caso_id"], "banco_x").status_code == 422


def test_chave_pix_que_e_telefone_liga_com_telefone_de_contato(extrator):
    """Regra da Pessoa 1: telefone de contato e chave Pix do tipo telefone geram o mesmo vínculo."""
    com_chave = registro(telefone="+5583998120051", chave="+5583998120057")
    com_chave.dinheiro.tipo_chave = TipoChave.telefone
    extrator += [com_chave, registro(telefone="+5583998120057", chave="outra@exemplo.com")]
    criar("fintech_a", RELATO_MARIA)
    ligacoes = criar("fintech_b", RELATO_JOAO).json()["ligacoes"]
    assert [(l["motivo"], l["indicador_mascarado"]) for l in ligacoes] == [("telefone", "+55 83 9****-0057")]


def test_chave_de_tipo_desconhecido_nao_liga(extrator):
    for _ in range(2):
        r = registro(telefone=None, chave="12345678")
        r.dinheiro.tipo_chave = TipoChave.desconhecida
        extrator.append(r)
    criar("fintech_a", RELATO_MARIA)
    assert criar("fintech_b", RELATO_JOAO).json()["ligacoes"] == []


def test_dois_telefones_em_comum_viram_uma_ligacao_so(extrator, repo):
    for _ in range(2):
        r = registro(telefone="+5583998120051", chave="+5583998120057")
        r.dinheiro.tipo_chave = TipoChave.telefone
        extrator.append(r)
    criar("fintech_a", RELATO_MARIA)
    assert len(criar("fintech_b", RELATO_JOAO).json()["ligacoes"]) == 1
    assert len(repo.ligacoes) == 1
