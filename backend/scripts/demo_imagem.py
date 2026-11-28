"""Demonstra a extração do print sintético: python -m scripts.demo_imagem."""

import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from app.ia.imagem import ErroIA, extrair_de_imagem

PRINT_DEMO = Path(__file__).with_name("print_demo.png")


def main() -> int:
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    if not os.getenv("GEMINI_API_KEY"):
        print("Configure GEMINI_API_KEY no backend/.env para rodar a demo de imagem.", file=sys.stderr)
        return 1

    try:
        registro = extrair_de_imagem(PRINT_DEMO.read_bytes(), "image/png")
    except OSError:
        print("Não foi possível ler o print sintético da demo.", file=sys.stderr)
        return 1
    except ErroIA as erro:
        mensagens = {
            "config": "Verifique a chave e a configuração do Gemini.",
            "provedor": "Gemini indisponível, sem cota ou fora do prazo; use a demo simulada do navegador.",
            "validacao": "O print ou a resposta do Gemini não pôde ser validado.",
        }
        print(mensagens.get(erro.motivo, ErroIA.MENSAGEM), file=sys.stderr)
        return 1
    print(registro.model_dump_json(indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
