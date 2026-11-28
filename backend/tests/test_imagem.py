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
