import { useEffect, useState } from 'react'
import { NOME_EIXO } from '../core/indicadores.ts'
import type { Posicao } from '../core/nota.ts'
import { numero } from './kit/formato.ts'
import { decimos, favoritar, useMercado, valorDoEixo } from './mercado.tsx'

/** Número digitado em português. `escala` converte para o inteiro guardado (centavos, pontos-base). */
export function Numero(p: { id?: string; valor: number; escala?: number; casas?: number; min?: number; max?: number; antes?: string; depois?: string; rotulo?: string; aoMudar: (v: number) => void }) {
  const { valor, escala = 1, casas = 0, min = 0, max = 1e11 } = p
  const escrever = (v: number) => (v / escala).toLocaleString('pt-BR', { minimumFractionDigits: p.antes ? casas : 0, maximumFractionDigits: casas })
  const [texto, setTexto] = useState(escrever(valor))
  const [foco, setFoco] = useState(false)
  useEffect(() => { if (!foco) setTexto(escrever(valor)) }, [valor, foco])
  const ler = (t: string) => {
    if (!/^-?(\d{1,3}(\.\d{3})+|\d+)(,\d*)?$/.test(t.trim())) return null
    const v = Number(t.trim().replaceAll('.', '').replace(',', '.')) * escala
    const pronto = escala === 1 ? v : Math.round(v)
    return pronto >= min && pronto <= max && (casas > 0 || escala > 1 || Number.isInteger(pronto)) ? pronto : null
  }
  return (
    <span className="numero" data-invalido={ler(texto) === null || undefined}>
      {p.antes && <i>{p.antes}</i>}
      <input id={p.id} aria-label={p.rotulo} aria-invalid={ler(texto) === null || undefined} inputMode="decimal" value={texto} onFocus={() => setFoco(true)} onBlur={() => setFoco(false)}
        onChange={(e) => { setTexto(e.target.value); const v = ler(e.target.value); if (v !== null) p.aoMudar(v) }} />
      {p.depois && <i>{p.depois}</i>}
    </span>
  )
}

export function Estrela(p: { id: number; nome: string }) {
  const m = useMercado()
  const tem = m.favoritos.some((f) => f.categoriaId === p.id)
  return (
    <button type="button" className="estrela" aria-pressed={tem} aria-label={`Favoritar ${p.nome}`} title="Favoritar" onClick={() => void favoritar(m, p.id)}>
      <svg viewBox="0 0 20 20" width="18" aria-hidden="true"><path d="m10 2.2 2.4 5 5.4.7-4 3.8 1 5.5-4.8-2.7-4.8 2.7 1-5.5-4-3.8 5.4-.7z" /></svg>
    </button>
  )
}

/** Cascata da nota: cada eixo começa onde o anterior parou. */
export function PorQue({ p }: { p: Posicao }) {
  const { firmes } = useMercado()
  const f = firmes.get(p.id)
  let antes = 0
  return (
    <div className="porque">
      <ul>
        {p.parcelas.map((x) => {
          const inicio = antes
          antes += x.soma
          return (
            <li key={x.eixo} className={x.peso ? '' : 'apagado'}>
              <span>{NOME_EIXO[x.eixo]}<small className={x.cobertura < 1 ? 'tom-aviso' : ''}>{valorDoEixo(x.eixo, x.valor)}{x.valor !== null && x.cobertura < 1 && ', parcial'}</small></span>
              <div title={x.pontos === null ? 'Sem dado' : `${numero(x.pontos)} de 100 pontos, peso ${x.peso.toLocaleString('pt-BR')}`}>
                <i className={x.pontos === null ? 'falta' : ''} style={{ left: `${inicio / 10}%`, width: `${x.soma / 10}%` }} />
              </div>
              <b>{decimos(x.soma)}</b>
            </li>
          )
        })}
        {p.decimos.penalidade > 0 && (
          <li><span>Dado que falta<small>{numero(p.cobertura * 100)}% coberto</small></span><div><i className="menos" style={{ left: `${p.decimos.total / 10}%`, width: `${p.decimos.penalidade / 10}%` }} /></div><b className="tom-ruim">−{decimos(p.decimos.penalidade)}</b></li>
        )}
        <li className="total"><span>Nota</span><div><i style={{ left: 0, width: `${p.decimos.total / 10}%` }} /></div><b>{decimos(p.decimos.total)}</b></li>
      </ul>
      <p className="mudo">
        {p.posicao === null ? 'Dados insuficientes para classificar.' : f && (f.melhor === f.pior ? `Segue em ${f.melhor}º` : `Fica entre ${f.melhor}º e ${f.pior}º`) + ' se um peso mudar 30%.'}
        {p.cobertura < 0.995 && ` Completa, a nota ficaria entre ${numero(p.faixa.min)} e ${numero(p.faixa.max)}.`}
      </p>
    </div>
  )
}
