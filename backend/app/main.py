"""API do Lookout (Pessoa 2). Rodar: uvicorn app.main:app --reload (dentro de backend/)."""

import logging
import os

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

load_dotenv()

from app import casos, redes  # noqa: E402  (depois do load_dotenv)
from app.ia.extracao import ErroIA  # noqa: E402
from app.schemas import CasoDetalhe, Rede  # noqa: E402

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


@app.exception_handler(RequestValidationError)
def entrada_invalida(request, exc):
    return JSONResponse(status_code=422, content={"detail": "Dados inválidos. Confira o cliente e o relato."})


@app.exception_handler(Exception)
def erro_inesperado(request, exc):
    log.exception("Erro inesperado em %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Algo deu errado do nosso lado. Tente de novo."})


def _validar_cliente(cliente_id: str) -> None:
    if cliente_id not in casos.CLIENTES:
        raise HTTPException(422, "Cliente inválido. Use fintech_a ou fintech_b.")


@app.post("/casos", status_code=201, response_model=CasoDetalhe)
def criar_caso(entrada: NovoCaso):
    _validar_cliente(entrada.cliente_id)
    relato = entrada.relato.strip()
    if len(relato) < casos.RELATO_MINIMO:
        raise HTTPException(422, "Escreva um pouco mais sobre o que aconteceu.")
    try:
        return casos.criar_caso(entrada.cliente_id, relato)
    except ErroIA:
        raise HTTPException(503, "A IA demorou para responder. Tente de novo.") from None


@app.get("/casos/{caso_id}", response_model=CasoDetalhe)
def obter_caso(caso_id: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return casos.obter_caso(caso_id, cliente_id)
    except casos.CasoNaoEncontrado:
        raise HTTPException(404, "Caso não encontrado.") from None


@app.get("/casos/{caso_id}/grafo")
def obter_grafo(caso_id: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return casos.montar_grafo(caso_id, cliente_id)
    except casos.CasoNaoEncontrado:
        raise HTTPException(404, "Caso não encontrado.") from None


@app.get("/redes/{caso_id}", response_model=Rede)
def obter_rede(caso_id: str, cliente_id: str):
    _validar_cliente(cliente_id)
    try:
        return redes.montar_rede(caso_id, cliente_id)
    except casos.CasoNaoEncontrado:
        raise HTTPException(404, "Caso não encontrado.") from None
