"""Config do pytest para todo o backend. Fica em backend/ (não em tests/) de propósito:
se a pasta de testes sumir, este arquivo continua aqui e o job do CI falha.

O CI trata o código 5 ("nenhum teste coletado") como sucesso. Aqui distinguimos:
- nenhum teste existe (nada coletado nem antes do filtro -m)  -> falha (código 1);
- testes existem, mas o -m deselecionou todos                 -> segue o pytest (código 5).
`session.testscollected` sozinho não separa os dois: ele já conta depois da deseleção.
"""

import pytest

_deselecionados = 0


def pytest_deselected(items):
    global _deselecionados
    _deselecionados += len(items)


def pytest_sessionfinish(session, exitstatus):
    if session.config.option.collectonly:
        return
    if session.testscollected == 0 and _deselecionados == 0:
        session.exitstatus = pytest.ExitCode.TESTS_FAILED
        reporter = session.config.pluginmanager.get_plugin("terminalreporter")
        if reporter:
            reporter.write_line("ERRO: nenhum teste encontrado no backend (a pasta tests/ sumiu?).", red=True)


@pytest.fixture(autouse=True)
def _sem_rede_de_embedding(request, monkeypatch):
    """Testes unitários nunca chamam o Gemini para embedding (o main.py faz load_dotenv e traria a chave
    real). Sem cliente, gerar_embedding devolve None e o casos.py segue sem ligação por roteiro, como
    antes de o módulo existir. Testes `integracao` e os que instalam um cliente falso não mudam."""
    if request.node.get_closest_marker("integracao"):
        return
    try:
        from app.ia import embeddings, extracao
    except ImportError:
        return

    def bloqueado(cfg):
        raise ConnectionError("rede do Gemini bloqueada em teste unitário")

    monkeypatch.setattr(embeddings, "_novo_cliente", bloqueado)
    # Extração e transcrição de print também: teste que precisa do SDK instala um cliente falso.
    monkeypatch.setattr(extracao, "_novo_cliente", bloqueado)
