/* Página pública /enviar: o jurado cola um relato e vê a ficha, a confiança e as ligações.
   Não usa nada de features/lookout (área com login e estado próprio); fala só com src/api. */
import { useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, ErroApi } from '../../api'
import { BrandLogo } from '../../components/BrandLogo'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/TextField'
import { RELATOS_DEMO } from '../../dados/relatosDemo'
import { brl, CANAL, CLIENTE, dataHora, fone, TCHAVE, TIPO } from '../../lib/formatos'
import type { CasoDetalhe, CasoEntrada, Confianca, Motivo } from '../../types/contrato'
import './demo.css'

const MINIMO = 20
const MAX_LIGACOES = 5
const MOTIVO_CURTO: Record<Motivo, string> = { telefone: 'telefone', chave_pix: 'chave Pix', roteiro: 'roteiro' }
const CONFIANCAS: [keyof Confianca, string][] = [
  ['telefone', 'Telefone'], ['chave_pix', 'Chave Pix'], ['canal', 'Canal'], ['tipologia', 'Tipologia'], ['valor', 'Valor'],
]
const PASSOS = ['Cole o relato', 'A IA monta a ficha', 'Veja as ligações']
const nivel = (pct: number) => (pct >= 80 ? 'alta' : pct >= 50 ? 'media' : 'baixa')
const FORM_VAZIO = { relato: '', nome: '', idade: '', canal: '' }

function Ficha({ d }: { d: CasoDetalhe }) {
  const { contato: c, dinheiro: m } = d.registro
  const linhas: [string, string | null, string, string?][] = [
    ['Canal de contato', c.canal === 'desconhecido' ? null : CANAL[c.canal], 'não identificado'],
    ['Telefone do golpista', fone(c.telefone), 'não identificado'],
    ['Chave Pix de destino', m.chave_pix, 'não identificada', m.chave_pix && m.tipo_chave !== 'desconhecida' ? TCHAVE[m.tipo_chave] : undefined],
    ['Valor', brl(m.valor), 'não informado'],
  ]
  if (c.se_apresentou_como) linhas.push(['Apresentou-se como', c.se_apresentou_como, ''])
  return (
    <section className="demo__bloco" aria-labelledby="demo-ficha">
      <h2 id="demo-ficha">Ficha extraída</h2>
      <dl className="demo__ficha">
        {linhas.map(([rotulo, valor, vazio, nota]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd className={valor ? '' : 'demo__vazio'}>{valor ?? vazio}{nota && <small>{nota}</small>}</dd>
          </div>
        ))}
      </dl>
      {c.roteiro_resumo && <p className="demo__roteiro"><b>Roteiro:</b> {c.roteiro_resumo}</p>}
    </section>
  )
}

function Confiancas({ c }: { c: Confianca }) {
  return (
    <section className="demo__bloco" aria-labelledby="demo-confianca">
      <h2 id="demo-confianca">Confiança por campo</h2>
      <ul className="demo__barras">
        {CONFIANCAS.map(([campo, rotulo]) => {
          const pct = Math.round(Math.max(0, Math.min(1, c[campo])) * 100)
          return (
            <li key={campo}>
              <span>{rotulo}</span>
              <div className={`demo__barra demo__barra--${nivel(pct)}`} role="progressbar" aria-label={`Confiança em ${rotulo}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <i style={{ width: `${pct}%` }} />
              </div>
              <b>{pct}%</b>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Resumo({ d }: { d: CasoDetalhe }) {
  const n = d.ligacoes.length
  const outras = d.ligacoes.filter((l) => l.outro_cliente).length
  const itens: [string, string, string][] = [
    ['Tipo de golpe', TIPO[d.registro.contato.tipologia], ''],
    ['Ligações', String(n), n === 0 ? 'nenhum caso anterior' : `${outras} em outra instituição`],
    ['Rede', d.rede ?? '—', d.rede ? 'golpista já mapeado' : 'sem rede conhecida'],
  ]
  return (
    <ul className="demo__resumo" aria-label="Resumo do caso">
      {itens.map(([rotulo, valor, nota]) => (
        <li key={rotulo}>
          <span>{rotulo}</span>
          <b>{valor}</b>
          {nota && <small>{nota}</small>}
        </li>
      ))}
    </ul>
  )
}

function Ligacoes({ d }: { d: CasoDetalhe }) {
  const n = d.ligacoes.length
  return (
    <section className="demo__bloco" aria-labelledby="demo-ligacoes">
      <h2 id="demo-ligacoes">Ligações encontradas</h2>
      {n === 0 ? (
        <p className="demo__vazio">Nenhuma ligação encontrada com casos anteriores.</p>
      ) : (
        <>
          <p className="demo__total">
            <b>{n}</b> {n === 1 ? 'ligação' : 'ligações'} com casos anteriores
            {d.rede && <span className="demo__badge demo__badge--rede">Rede {d.rede}</span>}
          </p>
          <ul className="demo__ligacoes">
            {d.ligacoes.slice(0, MAX_LIGACOES).map((l, i) => (
              <li key={`${l.caso_id}-${l.motivo}-${i}`}>
                <span className={`demo__badge demo__badge--${l.motivo}`}>{MOTIVO_CURTO[l.motivo]}</span>
                {l.indicador_mascarado && <span className="demo__mono">{l.indicador_mascarado}</span>}
                <span>{TIPO[l.tipologia]}</span>
                <span className="demo__data">{dataHora(l.criado_em)}</span>
                {l.outro_cliente && <span className="demo__badge demo__badge--outra">outra instituição</span>}
              </li>
            ))}
          </ul>
          {n > MAX_LIGACOES && <p className="demo__mais">e mais {n - MAX_LIGACOES} no app completo</p>}
        </>
      )}
    </section>
  )
}

export function DemoSubmissaoPage() {
  const [form, setForm] = useState(FORM_VAZIO)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<CasoDetalhe | null>(null)
  const relatoId = useId()
  const topo = useRef<HTMLHeadingElement>(null)
  const caracteres = form.relato.trim().length
  const curto = caracteres < MINIMO

  const enviar = async (e?: FormEvent) => {
    e?.preventDefault()
    if (curto || enviando) return
    setEnviando(true)
    setErro(null)
    const idade = form.idade.trim() === '' ? null : Number(form.idade)
    const entrada: CasoEntrada = {
      cliente_id: CLIENTE.id,
      relato: form.relato.trim(),
      nome_vitima: form.nome.trim() || null,
      idade_vitima: idade != null && Number.isInteger(idade) && idade >= 0 && idade <= 120 ? idade : null,
      canal_entrada: form.canal.trim() || null,
    }
    try {
      setResultado(await api.criarCaso(entrada))
      requestAnimationFrame(() => topo.current?.focus())
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Algo deu errado. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const outro = () => {
    setResultado(null)
    setErro(null)
    setForm(FORM_VAZIO)
  }

  return (
    <main className="auth demo">
      <div className="auth-backdrop" aria-hidden="true" />
      <header className="demo__topo">
        <Link to="/" aria-label="Lookout: página inicial"><BrandLogo className="demo__logo" /></Link>
        <span className="demo__selo">Demonstração · só dados fictícios</span>
      </header>

      {resultado ? (
        <div className="demo__conteudo demo__entra">
          <p className="demo__olho">Resultado da extração</p>
          <h1 ref={topo} tabIndex={-1}>Relato estruturado</h1>
          <p className="demo__sub">
            Caso <span className="demo__mono">#{resultado.caso_id_curto}</span>
            {resultado.nome_vitima ? ` · ${resultado.nome_vitima}` : ''} · {dataHora(resultado.criado_em)}
          </p>
          <Resumo d={resultado} />
          <div className="demo__grade">
            <Ficha d={resultado} />
            <Confiancas c={resultado.registro.confianca} />
            <Ligacoes d={resultado} />
          </div>
          <footer className="demo__rodape">
            <Button type="button" onClick={outro}>Enviar outro relato</Button>
            <Link to="/app" className="demo__link">Ver app completo →</Link>
          </footer>
        </div>
      ) : (
        <div className="demo__conteudo demo__conteudo--form">
          <div className="demo__hero">
            <p className="demo__olho">Demonstração pública</p>
            <h1>Teste o Lookout</h1>
            <p className="demo__sub">
              Cole o relato de uma vítima fictícia de golpe de Pix. Em segundos, o Lookout monta a ficha e mostra
              se o mesmo golpista já apareceu em outros casos.
            </p>
            <ol className="demo__passos">
              {PASSOS.map((passo, i) => <li key={passo}><i aria-hidden="true">{i + 1}</i>{passo}</li>)}
            </ol>
          </div>
          <form onSubmit={enviar} noValidate>
            <div className="field">
              <label className="field__label" htmlFor={relatoId}>Relato da vítima</label>
              <textarea
                id={relatoId} className="field__input demo__relato" rows={7} value={form.relato} disabled={enviando}
                placeholder="Me ligaram do número (83) 99812-0050 dizendo ser do banco…"
                aria-describedby={`${relatoId}-conta`}
                onChange={(e) => setForm((f) => ({ ...f, relato: e.target.value }))}
              />
              <p id={`${relatoId}-conta`} className="field__hint demo__conta">
                {caracteres} {caracteres === 1 ? 'caractere' : 'caracteres'}{curto ? ` · mínimo de ${MINIMO}` : ''}
              </p>
            </div>
            <div className="demo__campos">
              <TextField label="Nome da vítima" value={form.nome} maxLength={80} disabled={enviando} autoComplete="off"
                onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))} />
              <TextField label="Idade" type="number" inputMode="numeric" min={0} max={120} value={form.idade} disabled={enviando}
                onChange={(e) => setForm((f) => ({ ...f, idade: e.target.value }))} />
              <TextField label="Canal de entrada" placeholder="Chat do app, Agência…" value={form.canal} maxLength={40} disabled={enviando}
                autoComplete="off" onChange={(e) => setForm((f) => ({ ...f, canal: e.target.value }))} />
            </div>
            {erro && (
              <div className="demo__erro" role="alert">
                <span>{erro}</span>
                <button type="button" onClick={() => void enviar()} disabled={curto || enviando}>Tentar novamente</button>
              </div>
            )}
            <Button type="submit" disabled={curto} loading={enviando} loadingText="Estruturando relato…">Estruturar com IA</Button>
            {enviando && <p className="demo__sr" role="status">Estruturando relato…</p>}
          </form>

          <section className="demo__exemplos" aria-labelledby="demo-exemplos">
            <h2 id="demo-exemplos">Ou use um relato de exemplo</h2>
            <div>
              {RELATOS_DEMO.map((r) => (
                <button key={r.id} type="button" disabled={enviando}
                  onClick={() => { setErro(null); setForm({ relato: r.relato, nome: r.nome, idade: String(r.idade), canal: r.canal }) }}>
                  <b>{r.nome}, {r.idade}</b>
                  <span>{r.canal}</span>
                  <small>{r.relato.slice(0, 96)}…</small>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
