import json
import traceback
from types import SimpleNamespace

import pytest

from app.ia import extracao, imagem

PNG = b"\x89PNG\r\n\x1a\n" + b"dados-do-print-sintetico"
TRANSCRICAO = "Ele ligou do número (11) 91234-5678. Fiz Pix para: suporte@exemplo.invalid."


@pytest.fixture
def sdk(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "chave-falsa")
    monkeypatch.setenv("LLM_MODEL", "principal")
    monkeypatch.delenv("LLM_MODEL_FALLBACK", raising=False)
    monkeypatch.setenv("LLM_THINKING_LEVEL", "")
    monkeypatch.setenv("LLM_TIMEOUT_S", "15")
    monkeypatch.setenv("LLM_ORCAMENTO_S", "30")
    monkeypatch.setenv("LLM_MAX_CHAMADAS", "3")

    def instalar(*resultados):
        chamadas = []
        fechamentos = []
        respostas = iter(resultados)

        def responder(model, contents, config):
            chamadas.append((model, contents, config))
            resultado = next(respostas)
            if isinstance(resultado, Exception):
                raise resultado
            if callable(resultado):
                resultado = resultado()
            return SimpleNamespace(text=resultado)

        cliente = SimpleNamespace(models=SimpleNamespace(generate_content=responder), close=lambda: fechamentos.append(True))
        monkeypatch.setattr(extracao, "_novo_cliente", lambda cfg: cliente)
        return chamadas, fechamentos

    return instalar


@pytest.mark.parametrize("presente", [True, False])
def test_transcreve_e_confere_os_identificadores_no_texto(sdk, presente):
    saida = extracao.SAIDA_VAZIA.model_dump(mode="json")
    saida.update(
        telefone_golpista="(11) 91234-5678", telefone_trecho="ligou do número (11) 91234-5678",
        chave_pix="suporte@exemplo.invalid", chave_pix_trecho="Fiz Pix para: suporte@exemplo.invalid",
        tipo_chave="email",
    )
    saida["confianca"].update(telefone=0.9, chave_pix=0.9)
    texto = TRANSCRICAO if presente else "Uma pessoa ligou e me pediu para transferir dinheiro."
    chamadas, fechamentos = sdk(texto, json.dumps(saida))

    registro = imagem.extrair_de_imagem(PNG, "image/png")

    assert registro.contato.telefone == ("+5511912345678" if presente else None)
    assert registro.dinheiro.chave_pix == ("suporte@exemplo.invalid" if presente else None)
    assert len(chamadas) == 2
    _, partes, config = chamadas[0]
    assert config.response_mime_type == "text/plain"
    assert partes[0].inline_data.mime_type == "image/png"
    assert partes[0].inline_data.data == PNG
    assert json.loads(chamadas[1][1])["relato"] == texto
    assert chamadas[1][2].response_json_schema == extracao.SCHEMA_API
    assert fechamentos == [True]


@pytest.mark.parametrize("dados,mime", [
    (PNG, "application/pdf"), (PNG, "image/jpeg"), (b"", "image/png"),
    (PNG.ljust(imagem.MAX_BYTES + 1, b"x"), "image/png"),
])
def test_imagem_invalida_nao_vai_ao_provedor(sdk, dados, mime):
    chamadas, _ = sdk()
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.transcrever_imagem(dados, mime)
    assert erro.value.motivo == "validacao"
    assert chamadas == []


@pytest.mark.parametrize("dados,mime", [
    (PNG, "image/png"), (b"\xff\xd8\xff\x00", "image/jpeg"), (b"RIFF\x00\x00\x00\x00WEBP", "image/webp"),
])
def test_transcricao_avulsa_aceita_mime_e_fecha_cliente(sdk, dados, mime):
    chamadas, fechamentos = sdk("  Texto legível.\n")
    assert imagem.transcrever_imagem(dados, mime) == "Texto legível."
    assert len(chamadas) == 1
    assert fechamentos == [True]


@pytest.mark.parametrize("texto", [None, "  \n", "…"])
def test_transcricao_vazia_nao_inicia_extracao(sdk, texto):
    chamadas, _ = sdk(texto)
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_de_imagem(PNG, "image/png")
    assert erro.value.motivo == "validacao"
    assert len(chamadas) == 1


@pytest.mark.parametrize("codigo,motivo", [(403, "config"), (429, "provedor")])
def test_erro_do_provedor_sem_conteudo_nos_logs_ou_traceback(sdk, caplog, codigo, motivo):
    segredo = "NOME-SINTETICO-INDEVIDO"
    falha = RuntimeError(segredo)
    falha.code = codigo
    chamadas, fechamentos = sdk(falha)
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_de_imagem(PNG, "image/png")
    assert erro.value.motivo == motivo
    assert segredo not in caplog.text
    assert segredo not in "".join(traceback.format_exception(erro.value))
    assert len(chamadas) == 1
    assert fechamentos == [True]


def test_transcricao_consumiu_vaga_do_orcamento(sdk, monkeypatch):
    monkeypatch.setenv("LLM_MAX_CHAMADAS", "2")
    chamadas, fechamentos = sdk(TRANSCRICAO, "JSON inválido")
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_de_imagem(PNG, "image/png")
    assert erro.value.motivo == "validacao"
    assert len(chamadas) == 2
    assert fechamentos == [True]


def test_transcricao_consumiu_tempo_do_orcamento(sdk, monkeypatch):
    agora = [0]
    monkeypatch.setattr(extracao, "_agora", lambda: agora[0])
    monkeypatch.setenv("LLM_ORCAMENTO_S", "3")

    def transcrever():
        agora[0] += 2
        return TRANSCRICAO

    chamadas, _ = sdk(transcrever, extracao.SAIDA_VAZIA.model_dump_json())
    imagem.extrair_de_imagem(PNG, "image/png")
    assert [cfg.http_options.timeout for _, _, cfg in chamadas] == [3000, 1000]


def test_relato_sem_prints_usa_fluxo_textual_sem_mudar_o_relato(sdk):
    chamadas, _ = sdk(extracao.SAIDA_VAZIA.model_dump_json())
    imagem.extrair_relato_com_prints(TRANSCRICAO, [])
    assert len(chamadas) == 1
    assert json.loads(chamadas[0][1])["relato"] == TRANSCRICAO


@pytest.mark.parametrize("chave_no_print", [True, False])
def test_extracao_confere_indicadores_no_relato_e_no_print(sdk, chave_no_print):
    texto = "O golpista ligou do número (11) 91234-5678."
    transcricao = "Fiz Pix para: suporte@exemplo.invalid." if chave_no_print else "Fiz a transferência."
    saida = extracao.SAIDA_VAZIA.model_dump(mode="json")
    saida.update(
        telefone_golpista="(11) 91234-5678", telefone_trecho=texto,
        chave_pix="suporte@exemplo.invalid", chave_pix_trecho="Fiz Pix para: suporte@exemplo.invalid.",
    )
    saida["confianca"].update(telefone=0.9, chave_pix=0.9)
    chamadas, fechamentos = sdk(transcricao, json.dumps(saida))

    registro = imagem.extrair_relato_com_prints(texto, [(PNG, "image/png")])

    assert registro.contato.telefone == "+5511912345678"
    assert registro.dinheiro.chave_pix == ("suporte@exemplo.invalid" if chave_no_print else None)
    assert len(chamadas) == 2
    assert json.loads(chamadas[1][1])["relato"] == f"Relato da vítima:\n{texto}\n\nPrint 1:\n{transcricao}"
    assert fechamentos == [True]


def test_dois_prints_preservam_a_ordem_e_deixam_uma_chamada_para_extracao(sdk):
    chamadas, fechamentos = sdk("Primeira conversa.", "Segunda conversa.", extracao.SAIDA_VAZIA.model_dump_json())
    imagem.extrair_relato_com_prints(TRANSCRICAO, [(PNG, "image/png"), (PNG, "image/png")])
    assert len(chamadas) == 3
    assert json.loads(chamadas[2][1])["relato"].endswith("Print 1:\nPrimeira conversa.\n\nPrint 2:\nSegunda conversa.")
    assert fechamentos == [True]


@pytest.mark.parametrize("limite,quantidade", [(3, 3), (2, 2), (1, 1)])
def test_prints_acima_do_orcamento_nao_chamam_provedor(sdk, monkeypatch, limite, quantidade):
    monkeypatch.setenv("LLM_MAX_CHAMADAS", str(limite))
    chamadas, _ = sdk()
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_relato_com_prints(TRANSCRICAO, [(PNG, "image/png")] * quantidade)
    assert erro.value.motivo == "validacao"
    assert chamadas == []


def test_todos_os_prints_sao_validados_antes_da_primeira_chamada(sdk):
    chamadas, _ = sdk()
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_relato_com_prints(TRANSCRICAO, [(PNG, "image/png"), (PNG, "image/jpeg")])
    assert erro.value.motivo == "validacao"
    assert chamadas == []


def test_relato_combinado_nao_e_truncado(sdk):
    chamadas, _ = sdk("Texto do print.")
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_relato_com_prints("x" * extracao.MAX_RELATO_CARACTERES, [(PNG, "image/png")])
    assert erro.value.motivo == "validacao"
    assert len(chamadas) == 1


def test_falha_no_segundo_print_nao_expoe_relato_nem_resposta(sdk, caplog):
    sigilo = "TEXTO-SINTETICO-SIGILOSO"
    chamadas, fechamentos = sdk(sigilo, RuntimeError(sigilo))
    with pytest.raises(extracao.ErroIA) as erro:
        imagem.extrair_relato_com_prints(sigilo, [(PNG, "image/png"), (PNG, "image/png")])
    assert erro.value.motivo == "provedor"
    assert sigilo not in caplog.text
    assert sigilo not in "".join(traceback.format_exception(erro.value))
    assert len(chamadas) == 2
    assert fechamentos == [True]
