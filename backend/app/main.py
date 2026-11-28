"""API do Lookout (Pessoa 2). Rodar: uvicorn app.main:app --reload (dentro de backend/)."""

import logging
import os
from datetime import datetime

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

load_dotenv()

from app import acoes, agente, casos, db, dossie, redes  # noqa: E402  (depois do load_dotenv)
from app.ia.extracao import ErroIA, FUSO  # noqa: E402
from app.schemas import (  # noqa: E402
    Acao, Alerta, Anexo, CasoDetalhe, DecisaoEntrada, Dossie, Execucao, ItemCaixa, Rede, RedeResumo, TransacaoEntrada,
)

if os.getenv("LOOKOUT_BANCO") == "memoria":
    from app.repo_memoria import RepoMemoria
    from scripts.carregar_base import gravar, ler_base, montar_carga

    db.repo = RepoMemoria()
    gravar(db.repo, montar_carga(ler_base(), datetime.now(FUSO).date()))

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

log = logging.getLogger(__name__)

app = FastAPI(title="Lookout API", version="0.1.0")

_origens = [o.strip().rstrip("/") for o in os.getenv("FRONTEND_URL", "http://localhost:5173").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origens,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"ok": True}


class NovoCaso(BaseModel):
    cliente_id: str
    relato: str
    nome_vitima: str | None = Field(default=None, max_length=80)
    idade_vitima: int | None = Field(default=None, ge=0, le=120)
    canal_entrada: str | None = Field(default=None, max_length=40)
    prints: list[dict] = Field(default_factory=list)  # opcional: [{"mime": "image/png", "dados": "<base64>"}]


@app.exception_handler(RequestValidationError)
def entrada_invalida(request, exc):
    return JSONResponse(status_code=422, content={"detail": "Dados inválidos. Confira o cliente e o relato."})


@app.exception_handler(Exception)
def erro_inesperado(request, exc):
    log.exception("Erro inesperado em %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Algo deu errado do nosso lado. Tente de novo."})


def _validar_cliente(cliente_id: str) -> None:
    if cliente_id not in casos.CLIENTES:
        raise HTTPException(422, "Cliente inválido. Use citibank, inst_b, inst_c, inst_d ou inst_e.")


@app.post("/casos", status_code=201, response_model=CasoDetalhe)
def criar_caso(entrada: NovoCaso):
    _validar_cliente(entrada.cliente_id)
    relato = entrada.relato.strip()
    try:
        prints = casos.ler_prints(entrada.prints)
    except casos.PrintInvalido as erro:
        raise HTTPException(422, str(erro)) from None
    if len(relato) < casos.RELATO_MINIMO and not prints:  # com print, o texto pode vir curto ou vazio
        raise HTTPException(422, "Escreva um pouco mais sobre o que aconteceu.")
    try:
        return casos.criar_caso(entrada.cliente_id, relato, entrada.nome_vitima, entrada.idade_vitima,
                                entrada.canal_entrada, prints)
    except ErroIA as erro:
        log.warning("POST /casos: IA falhou (motivo=%s)", erro.motivo)  # "config" = chave ou variável errada
        if prints and erro.motivo == "validacao":  # print ilegível ou texto somado grande demais
            raise HTTPException(422, "Não foi possível ler o print. Envie uma imagem mais nítida ou cole o texto.") from None
        raise HTTPException(503, "A IA demorou para responder. Tente de novo.") from None


@app.get("/casos", response_model=list[ItemCaixa])
def listar_casos(cliente_id: str):
    _validar_cliente(cliente_id)
    return casos.listar_casos(cliente_id)


@app.get("/casos/{caso_id}", response_model=CasoDetalhe)
def obter_caso(caso_id: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return casos.obter_caso(caso_id, cliente_id)
    except casos.CasoNaoEncontrado:
        raise HTTPException(404, "Caso não encontrado.") from None


@app.get("/casos/{caso_id}/anexos", response_model=list[Anexo])
def obter_anexos(caso_id: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return casos.obter_anexos(caso_id, cliente_id)
    except casos.CasoNaoEncontrado:
        raise HTTPException(404, "Caso não encontrado.") from None


@app.get("/casos/{caso_id}/grafo")
def obter_grafo(caso_id: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return casos.montar_grafo(caso_id, cliente_id)
    except casos.CasoNaoEncontrado:
        raise HTTPException(404, "Caso não encontrado.") from None


@app.get("/redes", response_model=list[RedeResumo])
def listar_redes(cliente_id: str):
    _validar_cliente(cliente_id)
    return redes.listar_redes(cliente_id)


@app.get("/redes/{codigo}", response_model=Rede)
def obter_rede(codigo: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return redes.montar_rede(codigo, cliente_id)
    except redes.RedeNaoEncontrada:
        raise HTTPException(404, "Rede não encontrada.") from None


class NovaExecucao(BaseModel):
    rede: str
    cliente_id: str
    analista: str = Field(min_length=1, max_length=80)
    passos: list[bool]

    @field_validator("analista")
    @classmethod
    def validar_analista(cls, valor):
        valor = valor.strip()
        if not valor:
            raise ValueError("Informe o analista.")
        return valor


@app.get("/redes/{codigo}/acoes", response_model=list[Acao])
def obter_acoes(codigo: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return acoes.montar_acoes(codigo, cliente_id)
    except redes.RedeNaoEncontrada:
        raise HTTPException(404, "Rede não encontrada.") from None


@app.post("/acoes/{acao_id}/execucoes", status_code=201, response_model=Execucao)
def executar_acao(acao_id: str, entrada: NovaExecucao):
    _validar_cliente(entrada.cliente_id)
    try:
        return acoes.registrar_execucao(
            acao_id, entrada.rede, entrada.cliente_id, entrada.analista.strip(), entrada.passos
        )
    except redes.RedeNaoEncontrada:
        raise HTTPException(404, "Rede não encontrada.") from None
    except acoes.AcaoInvalida:
        raise HTTPException(422, "Ação inválida para esta rede.") from None
    except acoes.PassosIncompletos:
        raise HTTPException(422, "Marque todos os passos antes de registrar.") from None


@app.get("/redes/{codigo}/dossie", response_model=Dossie)
def obter_dossie(codigo: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return dossie.montar_dossie(codigo, cliente_id)
    except redes.RedeNaoEncontrada:
        raise HTTPException(404, "Rede não encontrada.") from None


@app.post("/transacoes")
def receber_transacao(entrada: TransacaoEntrada):
    _validar_cliente(entrada.cliente_id)
    return {"alerta": agente.processar(entrada)}


@app.get("/alertas", response_model=list[Alerta])
def listar_alertas(cliente_id: str):
    _validar_cliente(cliente_id)
    return agente.listar(cliente_id)


@app.post("/alertas/{alerta_id}/decisao", response_model=Alerta)
def decidir_alerta(alerta_id: str, entrada: DecisaoEntrada):
    _validar_cliente(entrada.cliente_id)
    try:
        return agente.decidir(alerta_id, entrada.cliente_id, entrada.analista, entrada.decisao)
    except agente.AlertaNaoEncontrado:
        raise HTTPException(404, "Alerta não encontrado.") from None


@app.post("/demo/simular")
def simular_demo():
    if os.getenv("DEMO_RESET_ATIVO") != "1":
        raise HTTPException(404, "Não encontrado.")
    return agente.simular(_validar_cliente)


@app.post("/demo/reset")
def reset_demo():
    if os.getenv("DEMO_RESET_ATIVO") != "1":
        raise HTTPException(404, "Não encontrado.")
    from app.repo_memoria import RepoMemoria
    from scripts.carregar_base import inserir_execucoes_iniciais, ler_base, montar_execucoes

    db.repo.reset_demo()
    db.repo.apagar_alertas()
    agente.resetar_simulacao()
    banco = db.repo if isinstance(db.repo, RepoMemoria) else db.get_db()
    inserir_execucoes_iniciais(banco, montar_execucoes(ler_base(), datetime.now(FUSO).date()))
    redes._cache.clear()
    return {"ok": True}
