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
