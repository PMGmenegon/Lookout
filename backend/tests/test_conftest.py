"""O conftest.py do backend falha o job quando não há teste nenhum, mas não quando o -m deseleciona tudo."""

from pathlib import Path

import pytest

pytest_plugins = ["pytester"]

CONFTEST = (Path(__file__).resolve().parents[1] / "conftest.py").read_text(encoding="utf-8")
INI = "[pytest]\nmarkers =\n    integracao: x\n"


@pytest.fixture
def projeto(pytester):
    pytester.makeconftest(CONFTEST)
    pytester.makeini(INI)
    return pytester


def test_sem_nenhum_teste_falha(projeto):
    r = projeto.runpytest("-q", "-m", "not integracao")
    assert r.ret == pytest.ExitCode.TESTS_FAILED
    r.stdout.fnmatch_lines(["*nenhum teste encontrado*"])


def test_tudo_deselecionado_pelo_filtro_nao_e_falha(projeto):
    projeto.makepyfile(test_a="import pytest\n@pytest.mark.integracao\ndef test_a():\n    pass\n")
    r = projeto.runpytest("-q", "-m", "not integracao")
    assert r.ret == pytest.ExitCode.NO_TESTS_COLLECTED


def test_com_testes_segue_normal(projeto):
    projeto.makepyfile(test_a="def test_a():\n    pass\n", test_b="def test_b():\n    assert False\n")
    assert projeto.runpytest("-q", "test_a.py").ret == pytest.ExitCode.OK
    assert projeto.runpytest("-q", "test_b.py").ret == pytest.ExitCode.TESTS_FAILED


def test_collect_only_vazio_nao_e_afetado(projeto):
    assert projeto.runpytest("-q", "--collect-only").ret == pytest.ExitCode.NO_TESTS_COLLECTED
