import { MEDE, NOME_EIXO } from '../../core/indicadores.ts'
import { janela } from '../../core/meses.ts'
import { EIXOS } from '../../core/tipos.ts'
import { Linhas } from '../kit/graficos.tsx'
import { numero } from '../kit/formato.ts'
import { ir, useRota } from '../kit/rota.ts'
import { Cartao, Topo, Vazio } from '../kit/ui.tsx'
import { decimos, mesCurto, useMercado, valorDoEixo } from '../mercado.tsx'

const cor = (i: number) => `var(--serie-${i + 1})`

export function Comparar() {
  const { categorias, ranking, mes } = useMercado()
  const { busca } = useRota()
  const pedidas = busca.has('ids') ? [...new Set((busca.get('ids') ?? '').split(',').map(Number))] : ranking.slice(0, 3).map((r) => r.id)
  const lado = pedidas.flatMap((id) => ranking.find((r) => r.id === id) ?? []).slice(0, 4)
  const definir = (ids: number[]) => ir(`/comparar?ids=${ids.join(',')}`)
  const ids = lado.map((r) => r.id)
  const meses = janela(mes, 25)
  // A soma móvel de 12 meses tem sempre um de cada mês do ano, então não carrega sazonalidade.
  const series = lado.map((r, i) => {
    const por = new Map(categorias.find((c) => c.id === r.id)!.historico.map((m) => [m.mes, m.faturamento]))
    const somas = meses.map((m) => { const vs = janela(m, 12).map((x) => por.get(x) ?? null); return vs.some((v) => v === null) ? null : vs.reduce<number>((s, v) => s + v!, 0) })
    const base = somas.find((v) => v !== null)
    return { nome: r.nome, cor: cor(i), valores: somas.map((v) => (v === null || !base ? null : (v / base) * 100)) }
  })
  return <>
    <Topo titulo="Comparar">
      {lado.length < 4 && <select aria-label="Incluir categoria" value="" onChange={(e) => definir([...ids, Number(e.target.value)])}><option value="" disabled>Incluir categoria</option>
        {[...categorias].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).filter((c) => !ids.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>}
    </Topo>
    {!lado.length ? <Cartao><Vazio>Escolha as categorias</Vazio></Cartao> : <>
      <div className="lado-a-lado" style={{ gridTemplateColumns: `repeat(${lado.length}, minmax(150px, 1fr))` }}>{lado.map((r, i) => (
        <div key={r.id} style={{ borderTopColor: cor(i) }}><header><a href={`#/categoria/${r.id}`}>{r.nome}</a><button type="button" aria-label={`Tirar ${r.nome}`} onClick={() => definir(ids.filter((x) => x !== r.id))}>×</button></header>
          <b>{decimos(r.decimos.total)}</b><span className="mudo">{r.posicao ? `${r.posicao}º lugar` : 'fora do ranking'}</span></div>
      ))}</div>
      <Cartao titulo="Eixo por eixo" acao={<span className="mudo">0 a 100 pontos</span>}>
        <div className="eixos">{EIXOS.map((e, n) => {
          const xs = lado.map((r) => r.parcelas[n]!)
          const melhor = Math.max(...xs.map((x) => x.pontos ?? -1))
          return <div key={e} className="eixo"><span>{NOME_EIXO[e]}<small>{MEDE[e]}</small></span>
            <div className="regua">{xs.map((x, i) => x.pontos !== null && <i key={i} title={`${lado[i]!.nome}: ${numero(x.pontos)} pontos`} style={{ left: `${x.pontos}%`, background: cor(i) }} />)}</div>
            <ul>{xs.map((x, i) => <li key={i} className={x.pontos !== null && x.pontos === melhor && lado.length > 1 ? 'melhor' : ''}><i style={{ background: cor(i) }} />{valorDoEixo(e, x.valor)}</li>)}</ul></div>
        })}</div>
      </Cartao>
      <Cartao titulo="Faturamento em 12 meses" acao={<span className="mudo">início = 100</span>}><Linhas altura={190} rotulos={meses.map(mesCurto)} series={series} formato={numero} /></Cartao>
    </>}
  </>
}
