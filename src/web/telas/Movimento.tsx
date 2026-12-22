import { useMemo, useState } from 'react'
import { NOME_EIXO } from '../../core/indicadores.ts'
import { comparar, medir, type Mudanca } from '../../core/movimento.ts'
import { classificar, type Posicao } from '../../core/nota.ts'
import { api } from '../kit/api.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Cartao, Dialogo, Tabela, Topo, tentar } from '../kit/ui.tsx'
import { decimos, mesCurto, sinal, useMercado, useTrajetorias, type Favorito } from '../mercado.tsx'
import { Estrela } from '../pecas.tsx'

const Andou = ({ m }: { m: Mudanca | null }) => !m ? <span className="mudo">novo</span>
  : <span className={`andou ${m.posicoes > 0 ? 'tom-bom' : m.posicoes < 0 ? 'tom-ruim' : 'mudo'}`}>{m.posicoes === 0 ? 'igual' : `${m.posicoes > 0 ? '▲' : '▼'} ${Math.abs(m.posicoes)}`}</span>
const motivo = (m: Mudanca | null) => (m && m.posicoes < 0 && m.nota >= 0 ? 'Outras subiram mais' : m && m.posicoes > 0 && m.nota <= 0 ? 'Outras caíram mais' : !m?.motivo ? '' : `${m.motivo.eixo === 'dados' ? 'Dado que falta' : NOME_EIXO[m.motivo.eixo]} ${sinal(m.motivo.decimos, decimos)}`)

export function Movimento() {
  const m = useMercado()
  const [periodo, setPeriodo] = useState(12)
  const [sobre, setSobre] = useState<number | null>(null)
  const [editando, setEditando] = useState<Favorito | null>(null)
  const { meses, linhas } = useTrajetorias(periodo)
  const desde = useDesde()
  const nome = (id: number) => m.categorias.find((c) => c.id === id)!.nome
  const L = 760, topo = 30, passo = 21
  const lugares = Math.max(1, ...[...linhas.values()].flat().map((p) => p?.posicao ?? 0))
  const A = topo + lugares * passo + 6
  const x = (i: number) => 34 + (i * (L - 34 - 196)) / Math.max(1, meses.length - 1)
  const y = (p: Posicao) => topo + (p.posicao! - 0.5) * passo
  const mudancas = [...linhas].map(([id, ps]) => ({ id, m: comparar(ps[0], ps.at(-1)) })).filter((l) => l.m && l.m.posicoes !== 0)
    .sort((a, b) => Math.abs(b.m!.posicoes) - Math.abs(a.m!.posicoes) || Math.abs(b.m!.nota) - Math.abs(a.m!.nota)).slice(0, 8)
  const forte = (id: number) => (sobre === null ? m.favoritos.some((f) => f.categoriaId === id) : sobre === id)
  return <>
    <Topo titulo="Movimento" sub={`Com a lente ${m.lente.nome}${m.alterado ? ' ajustada' : ''}`}>
      <div className="alterna" role="group" aria-label="Período">{[4, 7, 12].map((n) => <button type="button" key={n} aria-pressed={periodo === n} onClick={() => setPeriodo(n)}>{n - 1} meses</button>)}</div>
    </Topo>
    <div className="movimento">
      <Cartao titulo="Posição mês a mês">
        <div className="rolagem"><svg className="subidas" viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Posição de cada categoria mês a mês" onPointerLeave={() => setSobre(null)}>
          {meses.map((mm, i) => (meses.length < 8 || (meses.length - 1 - i) % 2 === 0) && <text key={mm} x={x(i)} y="14" textAnchor="middle">{mesCurto(mm)}</text>)}
          {[...linhas].sort((a, b) => Number(forte(a[0])) - Number(forte(b[0]))).map(([id, ps]) => {
            const fim = ps.at(-1)
            let solto = true
            const d = ps.map((p, i) => { if (!p) { solto = true; return '' } const c = `${solto ? 'M' : 'L'}${x(i)},${y(p)}`; solto = false; return c }).join('')
            return <g key={id} className={forte(id) ? 'forte' : ''} onPointerEnter={() => setSobre(id)} onClick={() => ir(`/categoria/${id}`)}>
              <path className="pega" d={d} /><path className="risco" d={d} />{ps.map((p, i) => p && <circle key={i} cx={x(i)} cy={y(p)} r={forte(id) ? 3.5 : 2} />)}
              {fim && <text x={x(meses.length - 1) + 12} y={y(fim) + 4}><tspan className="lugar">{fim.posicao}</tspan><tspan dx="7">{nome(id)}</tspan></text>}
            </g>
          })}
        </svg></div>
      </Cartao>
      <Cartao titulo="Quem mais andou">
        {mudancas.length ? <ul className="andaram">{mudancas.map((l) => <li key={l.id}><a href={`#/categoria/${l.id}`}>{nome(l.id)}</a><Andou m={l.m} /><small>{motivo(l.m)}</small></li>)}</ul> : <p className="mudo">Ninguém trocou de lugar.</p>}
      </Cartao>
    </div>
    <Cartao titulo="Favoritas">
      <Tabela linhas={m.favoritos} chave={(f) => f.categoriaId} vazio="Marque a estrela de uma categoria para acompanhar" colunas={[
        { titulo: 'Categoria', ver: (f) => <a href={`#/categoria/${f.categoriaId}`}>{nome(f.categoriaId)}</a> },
        { titulo: 'Desde', ver: (f) => mesCurto(f.desde) },
        { titulo: 'Posição', num: true, ver: (f) => desde(f, 'posicao') },
        { titulo: 'Nota', num: true, ver: (f) => desde(f, 'nota') },
        { titulo: 'Motivo', ver: (f) => desde(f, 'motivo') },
        { titulo: 'Anotação', ver: (f) => <button type="button" className="anotar" onClick={() => setEditando(f)}>{f.anotacao || 'Anotar'}</button> },
        { titulo: '', ver: (f) => <Estrela id={f.categoriaId} nome={nome(f.categoriaId)} />, largura: '50px' },
      ]} />
    </Cartao>
    {editando && <Anotar f={editando} titulo={nome(editando.categoriaId)} aoFechar={() => setEditando(null)} />}
  </>
}

/** Compara com o mês em que virou favorita, mesmo que o gráfico mostre um período menor. */
function useDesde() {
  const { categorias, criterio, favoritos, mes, ranking } = useMercado()
  const chave = [...new Set(favoritos.map((f) => f.desde))].sort().join()
  const medidos = useMemo(() => new Map(chave.split(',').filter(Boolean).map((d) => [d, medir(categorias, d)])), [chave, categorias])
  const antes = useMemo(() => new Map([...medidos].map(([d, ms]) => [d, classificar(ms, criterio)])), [medidos, criterio])
  return (f: Favorito, parte: 'posicao' | 'nota' | 'motivo') => {
    const era = antes.get(f.desde)?.find((p) => p.id === f.categoriaId)
    const agora = ranking.find((p) => p.id === f.categoriaId)
    const c = comparar(era, agora)
    if (parte === 'motivo') return <span className="mudo">{f.desde === mes ? 'a partir de agora' : motivo(c)}</span>
    if (!agora?.posicao) return <span className="mudo">fora</span>
    if (parte === 'nota') return <>{decimos(agora.decimos.total)}{c && c.nota !== 0 && <small className={c.nota > 0 ? 'tom-bom' : 'tom-ruim'}>{sinal(c.nota, decimos)}</small>}</>
    return <>{era?.posicao ? `${era.posicao}º → ${agora.posicao}º` : `${agora.posicao}º`}<small><Andou m={c} /></small></>
  }
}

function Anotar(p: { f: Favorito; titulo: string; aoFechar: () => void }) {
  const { recarregar } = useMercado()
  const [texto, setTexto] = useState(p.f.anotacao)
  return <Dialogo titulo={p.titulo} aoFechar={p.aoFechar} pe={<><Botao onClick={p.aoFechar}>Cancelar</Botao><Botao tipo="primario" onClick={async () => {
    if (await tentar(() => api(`/api/favoritos/${p.f.categoriaId}`, 'PUT', { anotacao: texto }), 'Anotação salva')) { await recarregar(); p.aoFechar() }
  }}>Salvar</Botao></>}><Campo rotulo="Anotação">{(id) => <textarea id={id} rows={3} maxLength={200} value={texto} onChange={(e) => setTexto(e.target.value)} />}</Campo></Dialogo>
}
