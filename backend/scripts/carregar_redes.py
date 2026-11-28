"""Carga das redes fictícias da demo (Pessoa 2). Reescreve em Python o gerador do protótipo v2.

Uso, dentro de backend/ e com o .env preenchido:
    python -m scripts.carregar_redes            # grava as 4 redes (pode rodar de novo sem duplicar)
    python -m scripts.carregar_redes --limpar   # apaga os casos da carga antes de gravar

Tudo aqui é inventado: telefones terminam em 0050 a 0059, e-mails usam @exemplo.com, valores e idades
são simulados. Cada rede fica com 24 casos antigos; o 25º é o relato que o analista cola na demo, que
usa o telefone e a chave do cenário e por isso se liga aos demais pelo POST /casos.
"""

import random
import sys
import uuid
from datetime import datetime, timedelta

from app.casos import vinculos as vinculos_do_registro
from app.ia.extracao import FUSO
from app.schemas import Confianca, Contato, Dinheiro, RegistroCaso

NAMESPACE = uuid.UUID("6c6f6f6b-6f75-4000-8000-000000000000")
DIA_ZERO = datetime(2026, 11, 10, tzinfo=FUSO)  # o caso da demo acontece no dia 18 (28/11)
CLIENTES = ["fintech_b", "fintech_c", "fintech_d", "fintech_e"]
TROCA_DE_CHAVE = [2, 4, 7, 8, 10, 13, 14, 17]  # dias em que a quadrilha troca de chave
TIPOS_CHAVE = ["email", "celular", "aleatoria", "email", "conta", "aleatoria", "email", "conta", "demo",
               "aleatoria", "aleatoria"]

CENARIOS = [
    dict(codigo="LK-07", titulo="falsa central com “conta segura”", tipologia="falsa_central", canal="ligacao",
         seed=7, telefone="+5584998770055", chave="contato.seguranca@exemplo.com", tipo_chave="email",
         ddds=["83", "83", "83", "84", "81", "84", "83", "82"], prefixos=["suporte", "pagto", "atend"],
         horas=(9, 12), idades=(56, 75), valor_base=1900, cresc=1.4, apresentou="central de segurança do banco",
         roteiro="O golpista liga fingindo ser do setor de segurança do banco, informa uma compra suspeita no cartão "
                 "e orienta a vítima a transferir o saldo para uma “conta segura”."),
    dict(codigo="LK-11", titulo="falso filho com “número novo”", tipologia="falso_parente", canal="whatsapp",
         seed=11, telefone="+5581987650055", chave="pagamentos.rapidos@exemplo.com", tipo_chave="email",
         ddds=["81", "81", "82", "81", "83", "81", "81", "84"], prefixos=["cobranca", "recebe", "financ"],
         horas=(13, 19), idades=(49, 70), valor_base=1500, cresc=0.9, apresentou="filho com número novo",
         roteiro="O golpista finge ser um familiar que trocou de número, alega problema no celular ou no aplicativo "
                 "do banco e pede o pagamento urgente de uma conta por Pix."),
    dict(codigo="LK-15", titulo="tarefas pagas com “taxa de saque”", tipologia="falso_emprego", canal="whatsapp",
         seed=15, telefone="+5583996540055", chave="4f2a9c1e-0000-4c7b-8e21-000000000055", tipo_chave="aleatoria",
         ddds=["83", "11", "83", "21", "83", "83", "81", "11"], prefixos=["tarefa", "bonus", "premio"],
         horas=(18, 23), idades=(19, 34), valor_base=1300, cresc=1.8, apresentou="recrutadora de empresa de avaliação",
         roteiro="Criminosos oferecem falso emprego de tarefas simples, pagam pequenas quantias no início e depois "
                 "exigem depósitos sob o pretexto de liberar saques maiores."),
    dict(codigo="LK-19", titulo="loja falsa de eletrônicos", tipologia="falsa_venda", canal="rede_social",
         seed=19, telefone="+5581991230055", chave="vendas.imports@exemplo.com", tipo_chave="email",
         ddds=["81", "81", "11", "81", "81", "81", "82", "83"], prefixos=["loja", "store", "oferta"],
         horas=(12, 22), idades=(21, 45), valor_base=1800, cresc=1.1, apresentou="vendedor de loja de importados",
         roteiro="Anúncio de produto em rede social com preço abaixo do mercado, negociação por aplicativo de "
                 "mensagens e pagamento via Pix por um produto que não é entregue."),
]


def _indicadores(sc: dict, n: int) -> tuple[list[str], list[dict]]:
    """8 telefones (o 6º é o do relato da demo) e 11 chaves (a 9ª é a do relato da demo)."""
    telefones = [f"+55{ddd}9{n:02d}{i:02d}00{50 + i}" for i, ddd in enumerate(sc["ddds"])]
    telefones[5] = sc["telefone"]
    chaves = []
    for i, tipo in enumerate(TIPOS_CHAVE):
        if tipo == "demo":
            chaves.append({"valor": sc["chave"], "tipo_chave": sc["tipo_chave"], "conta": None})
        elif tipo == "email":
            chaves.append({"valor": f"{sc['prefixos'][i % 3]}{i}@exemplo.com", "tipo_chave": "email", "conta": None})
        elif tipo == "celular":
            chaves.append({"valor": f"+55119{n + 50:02d}{i:02d}00{50 + i}", "tipo_chave": "telefone", "conta": None})
        else:  # aleatória; as do tipo "conta" são contas abertas na Fintech A (laranjas internas)
            valor = f"{n:02d}{i:02d}a9c1-0000-4c7b-8e21-0000000000{60 + i}"
            chaves.append({"valor": valor, "tipo_chave": "aleatoria", "conta": "fintech_a" if tipo == "conta" else None})
    return telefones, chaves


def gerar(sc: dict) -> dict:
    """Uma rede: linhas de casos, indicadores, vínculos e ligações, prontas para o banco. Sem acesso a rede."""
    r, n = random.Random(sc["seed"]), sc["seed"]
    telefones, chaves = _indicadores(sc, n)
    casos = []

    def caso(i, cliente, dia, hora, valor, telefone, chave, idade):
        quando = DIA_ZERO + timedelta(days=dia, hours=hora, minutes=r.randrange(60))
        registro = RegistroCaso(
            contato=Contato(telefone=telefone, telefone_bruto=telefone, canal=sc["canal"], tipologia=sc["tipologia"],
                            se_apresentou_como=sc["apresentou"], roteiro_resumo=sc["roteiro"]),
            dinheiro=Dinheiro(chave_pix=chave["valor"], tipo_chave=chave["tipo_chave"], valor=valor, data_hora=quando),
            confianca=Confianca(telefone=0.9, canal=0.9, tipologia=0.9, chave_pix=0.9, valor=0.9, data_hora=0.8),
        )
        casos.append({
            "id": str(uuid.uuid5(NAMESPACE, f"{sc['codigo']}-{i}")), "cliente_id": cliente,
            "relato": f"[Relato fictício da carga da demo] {sc['roteiro']} Pix de R$ {valor} em {quando:%d/%m}.",
            "registro": registro.model_dump(mode="json"), "roteiro_resumo": sc["roteiro"], "idade_vitima": idade,
            "rede_codigo": sc["codigo"], "rede_titulo": sc["titulo"], "criado_em": quando.isoformat(),
            "_dia": dia, "_telefone": telefone, "_chave": chave,
        })

    def valor_do_dia(dia, fator=1.0):
        return round(sc["valor_base"] * (1 + sc["cresc"] * dia / 18) * fator / 100) * 100

    hora = lambda: sc["horas"][0] + r.randrange(sc["horas"][1] - sc["horas"][0])  # noqa: E731
    for i in range(22):
        dia = round(i * 17 / 21)
        proprio = i % 4 == 2 or r.random() < 0.1
        caso(i, "fintech_a" if proprio else r.choice(CLIENTES), dia, hora(), valor_do_dia(dia, 0.75 + 0.5 * r.random()),
             telefones[min(5, dia * 6 // 18)], chaves[len([t for t in TROCA_DE_CHAVE if t <= dia])],
             sc["idades"][0] + r.randrange(sc["idades"][1] - sc["idades"][0]) if proprio else None)

    # Dois casos com telefone e chave próprios, que só entram na rede pelo roteiro parecido (nível 4).
    ligacoes = []
    for i, (dia, cliente, t, k, sim) in enumerate([(11, "fintech_c", 6, 9, 0.93), (14, "fintech_d", 7, 10, 0.91)], 22):
        alvo = min(casos[:22], key=lambda c: abs(c["_dia"] - dia))
        caso(i, cliente, dia, sc["horas"][0] + 1, valor_do_dia(dia), telefones[t], chaves[k], None)
        ligacoes.append({"caso_origem": casos[-1]["id"], "caso_destino": alvo["id"], "motivo": "roteiro", "score": sim})

    indicadores, vinculos = {}, []
    for c in casos:
        chave, conta = c.pop("_chave"), None
        c.pop("_telefone")
        # Mesma regra do POST /casos: o indicador guarda o vínculo ("telefone:+55...", "email:...").
        for valor, (tipo, _) in vinculos_do_registro(RegistroCaso.model_validate(c["registro"])).items():
            conta = chave["conta"] if tipo == "chave_pix" else None
            # Igual ao POST /casos: o caso novo se liga a todos os anteriores com o mesmo indicador.
            anteriores = [v["caso_id"] for v in vinculos if v["indicador"] == (tipo, valor)]
            ligacoes += [{"caso_origem": c["id"], "caso_destino": a, "motivo": tipo, "score": 1.0} for a in anteriores]
            indicadores[(tipo, valor)] = {"tipo": tipo, "valor": valor, "conta_cliente_id": conta}
            vinculos.append({"caso_id": c["id"], "indicador": (tipo, valor)})
        del c["_dia"]
    ligacoes = list({(l["caso_origem"], l["caso_destino"], l["motivo"]): l for l in ligacoes}.values())
    return {"casos": casos, "indicadores": list(indicadores.values()), "vinculos": vinculos, "ligacoes": ligacoes}


def gravar(banco, rede: dict) -> None:
    ids = [c["id"] for c in rede["casos"]]
    banco.table("casos").upsert(rede["casos"]).execute()
    linhas = banco.table("indicadores").upsert(rede["indicadores"], on_conflict="tipo,valor").execute().data
    por_valor = {(l["tipo"], l["valor"]): l["id"] for l in linhas}
    vinculos = [{"caso_id": v["caso_id"], "indicador_id": por_valor[v["indicador"]]} for v in rede["vinculos"]]
    banco.table("caso_indicador").upsert(vinculos, on_conflict="caso_id,indicador_id").execute()
    banco.table("ligacoes").delete().in_("caso_origem", ids).execute()  # rodar de novo não duplica ligações
    banco.table("ligacoes").insert(rede["ligacoes"]).execute()


def main() -> None:
    from dotenv import load_dotenv

    load_dotenv(".env")
    from app.db import get_db

    banco = get_db()
    if "--limpar" in sys.argv:
        banco.table("casos").delete().not_.is_("rede_codigo", "null").execute()
        sobras = banco.table("indicadores").select("id,caso_indicador(caso_id)").execute().data
        orfaos = [i["id"] for i in sobras if not i["caso_indicador"]]
        if orfaos:
            banco.table("indicadores").delete().in_("id", orfaos).execute()
        print("Casos da carga anterior apagados.")
    from app.ia.embeddings import gerar_embedding

    sem_vetor = []
    for sc in CENARIOS:
        rede = gerar(sc)
        # O roteiro é o mesmo em toda a rede: um embedding por cenário. Sem ele (LLM_EMBEDDINGS_ATIVO
        # desligado ou Gemini fora), a rede carrega igual, mas relato novo não se liga a ela pelo roteiro.
        vetor = gerar_embedding(sc["roteiro"])
        if vetor:
            for c in rede["casos"]:
                c["roteiro_embedding"] = str(vetor)
        else:
            sem_vetor.append(sc["codigo"])
        gravar(banco, rede)
        print(f"{sc['codigo']} · {sc['titulo']}: {len(rede['casos'])} casos, {len(rede['ligacoes'])} ligações. "
              f"Relato da demo: telefone {sc['telefone']}, chave {sc['chave']}")
    if sem_vetor:
        print(f"AVISO: sem embedding do roteiro em {', '.join(sem_vetor)}. Ligue LLM_EMBEDDINGS_ATIVO=1 no .env e rode de novo.")


if __name__ == "__main__":
    main()
