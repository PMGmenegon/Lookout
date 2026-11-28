"""Gerador das redes da demo: o relato da demo, criado pela API, precisa cair na rede carregada."""

import pytest
from test_casos import RELATO_MARIA, cliente, criar, extrator, registro  # noqa: F401

from scripts.carregar_redes import CENARIOS, gerar


def carregar(repo, rede):
    for c in rede["casos"]:
        repo.casos[c["id"]] = c
    for i in rede["indicadores"]:
        repo.contas[i["valor"]] = i["conta_cliente_id"]
    for v in rede["vinculos"]:
        repo.vincular_indicador(v["caso_id"], repo.upsert_indicador(*v["indicador"]))
    repo.inserir_ligacoes(rede["ligacoes"])


@pytest.mark.parametrize("sc", CENARIOS, ids=lambda sc: sc["codigo"])
def test_relato_da_demo_entra_na_rede(sc, extrator, repo):  # noqa: F811
    carregar(repo, gerar(sc))
    extrator.append(registro(telefone=sc["telefone"], chave=sc["chave"]))
    caso = criar("fintech_a", RELATO_MARIA).json()["caso_id"]

    params = {"cliente_id": "fintech_a"}
    rede = cliente.get(f"/redes/{caso}", params=params).json()
    assert (rede["id"], rede["titulo"]) == (sc["codigo"], sc["titulo"])
    assert len(rede["casos"]) == 25
    niveis = [c["nivel"] for c in rede["casos"]]
    assert niveis.count(1) == 1 and niveis.count(4) == 2 and niveis.count(2) >= 1 and niveis.count(3) >= 1
    assert len([i for i in rede["indicadores"] if i["conta_propria"]]) == 2
    assert all(c["valor"] is None and c["idade_vitima"] is None for c in rede["casos"] if not c["proprio"])
    assert len({c["instituicao"] for c in rede["casos"]}) == 2

    ids = [a["id"] for a in cliente.get(f"/redes/{caso}/acoes", params=params).json()]
    assert ids == ["bloqueio", "med", "pix", "push", "dict", "rc6", "coaf", "policia", "operadora"]
    assert len(cliente.get(f"/redes/{caso}/dossie", params=params).json()["insights"]) >= 4


def test_carga_so_tem_dados_ficticios_e_e_deterministica():
    for sc in CENARIOS:
        rede = gerar(sc)
        assert rede == gerar(sc)
        for i in rede["indicadores"]:
            tipo, valor = i["valor"].split(":", 1)  # o indicador guarda o vínculo, ex.: "telefone:+55..."
            if tipo == "telefone":
                assert i["tipo"] == "telefone" and valor.startswith("+55") and "0050" <= valor[-4:] <= "0059"
            elif tipo == "email":
                assert valor.endswith("@exemplo.com")
    todos = [i["valor"] for sc in CENARIOS for i in gerar(sc)["indicadores"]]
    assert len(todos) == len(set(todos))  # nenhuma rede encosta na outra
