import { useMemo, useState } from 'react'
import { MEDE, NOME_EIXO } from '../../core/indicadores.ts'
import { pontos } from '../../core/nota.ts'
import { EIXOS, type Eixo } from '../../core/tipos.ts'
import { resumido, decimos, useMercado, valorDoEixo } from '../mercado.tsx'

const L = 720
const A = 600
const CX = L / 2
const CY = A / 2
const R = 274
/** O centro vale 100 e a borda 20. A escala é fixa: não muda com os pesos nem com as outras categorias. */
const raioDaNota = (n: number) => R * (1 - Math.min(1, Math.max(0, (n - 20) / 80)))
const ANEIS = [80, 60, 40]
const polar = (r: number, ang: number) => ({ x: CX + r * Math.cos(ang), y: CY + r * Math.sin(ang) })
const M = { e: 64, d: 24, t: 24, b: 52 }

interface Bolha { id: number; nome: string; x: number; y: number; r: number; nota: number; posicao: number | null; parcial: boolean; fat: number | null }
type Caixa = { x: number; y: number; w: number; h: number }
const cruza = (a: Caixa, b: Caixa) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** Rótulo na primeira posição livre ao redor da bolha, por ordem de prioridade; sem lugar, fica sem nome. */
function rotular(bolhas: Bolha[], primeiro: number | null, reservado: Caixa[]) {
  const ocupado: Caixa[] = reservado.concat(bolhas.map((b) => ({ x: b.x - b.r, y: b.y - b.r, w: 2 * b.r, h: 2 * b.r })))
  const saida = new Map<number, { x: number; y: number; ancora: 'start' | 'middle' | 'end' }>()
  for (const b of [...bolhas].sort((p, q) => Number(q.id === primeiro) - Number(p.id === primeiro))) {
    const w = b.nome.length * 6.3 + 4
    const opcoes = [
      { x: b.x + b.r + 5, y: b.y + 4, ancora: 'start' as const, cx: b.x + b.r + 4 },
      { x: b.x - b.r - 5, y: b.y + 4, ancora: 'end' as const, cx: b.x - b.r - 4 - w },
      ...[1, -1].flatMap((d) => [
        { x: b.x + b.r * 0.75 + 4, y: b.y + d * (b.r * 0.75 + 8) + 4, ancora: 'start' as const, cx: b.x + b.r * 0.75 + 3 },
        { x: b.x - b.r * 0.75 - 4, y: b.y + d * (b.r * 0.75 + 8) + 4, ancora: 'end' as const, cx: b.x - b.r * 0.75 - 3 - w },
      ]),
      { x: b.x, y: b.y + b.r + 14, ancora: 'middle' as const, cx: b.x - w / 2 },
      ...[6, 18].map((d) => ({ x: b.x, y: b.y - b.r - d, ancora: 'middle' as const, cx: b.x - w / 2 })),
    ]
    for (const o of opcoes) {
      const caixa = { x: o.cx, y: o.y - 11, w, h: 14 }
      if (caixa.x < 2 || caixa.x + w > L - 2 || caixa.y < 2 || caixa.y + 14 > A - 2 || ocupado.some((c) => cruza(c, caixa))) continue
      ocupado.push(caixa)
      saida.set(b.id, o)
      break
    }
  }
  return saida
}

export function Mapa(p: { modo: 'radar' | 'plano'; escolhida: number | null; aoEscolher: (id: number) => void }) {
  const { categorias, ranking, criterio, favoritos } = useMercado()
  const [eixoX, setX] = useState<Eixo>('abertura')
  const [eixoY, setY] = useState<Eixo>('crescimento')
  const [sobre, setSobre] = useState<number | null>(null)
  const segmentos = useMemo(() => [...new Set(categorias.map((c) => c.segmento))], [categorias])
  // O ângulo depende só do cadastro: ao mexer nos pesos, a bolha anda em linha reta para o centro ou para fora.
  const angulos = useMemo(() => {
    const saida = new Map<number, number>()
    segmentos.forEach((s, i) => {
      const lista = categorias.filter((c) => c.segmento === s)
      lista.forEach((c, k) => saida.set(c.id, -Math.PI / 2 + ((i + (k + 0.5) / lista.length) * 2 * Math.PI) / segmentos.length))
    })
    return saida
  }, [categorias, segmentos])
  const valor = (id: number, e: Eixo) => ranking.find((r) => r.id === id)!.parcelas.find((x) => x.eixo === e)!.valor
  const maior = Math.max(1, ...ranking.map((r) => valor(r.id, 'tamanho') ?? 0))
  const px = (v: number) => M.e + (v / 100) * (L - M.e - M.d)
  const py = (v: number) => A - M.b - (v / 100) * (A - M.t - M.b)

  const bolhas = ranking.flatMap((n): Bolha[] => {
    const fat = valor(n.id, 'tamanho')
    const vx = valor(n.id, eixoX), vy = valor(n.id, eixoY)
    if (p.modo === 'plano' && (vx === null || vy === null)) return []
    const lugar = p.modo === 'radar' ? polar(raioDaNota(n.nota), angulos.get(n.id)!)
      : { x: px(pontos(eixoX, vx!, criterio.referencias[eixoX])), y: py(pontos(eixoY, vy!, criterio.referencias[eixoY])) }
    return [{ id: n.id, nome: n.nome, ...lugar, r: fat === null ? 9 : 9 + 19 * Math.sqrt(fat / maior), nota: n.nota, posicao: n.posicao, parcial: n.cobertura < 0.995, fat }]
  })
  const rotulos = rotular(bolhas, p.escolhida, p.modo === 'radar' ? ANEIS.map((n) => ({ x: CX - 9, y: CY - raioDaNota(n) - 7, w: 18, h: 14 })) : [])
  const ativa = bolhas.find((b) => b.id === sobre)
  const foraDoPlano = ranking.length - bolhas.length
  const escolha = (e: Eixo, set: (e: Eixo) => void, nome: string) => (
    <label>{nome}<select value={e} onChange={(ev) => set(ev.target.value as Eixo)}>{EIXOS.map((x) => <option key={x} value={x}>{NOME_EIXO[x]}</option>)}</select></label>
  )

  return (
    <div className="mapa">
      {p.modo === 'plano' && <div className="mapa-eixos">{escolha(eixoY, setY, 'Vertical')}{escolha(eixoX, setX, 'Horizontal')}{foraDoPlano > 0 && <span className="mudo">{foraDoPlano} sem dado</span>}</div>}
      <svg viewBox={`0 0 ${L} ${A}`} role="group" aria-label={p.modo === 'radar' ? 'Radar: mais perto do centro, maior a nota' : `${NOME_EIXO[eixoY]} por ${NOME_EIXO[eixoX]}`}>
        {p.modo === 'radar' ? <>
          <circle className="disco" cx={CX} cy={CY} r={R} />
          {ANEIS.map((n) => <circle key={n} className="anel" cx={CX} cy={CY} r={raioDaNota(n)} />)}
          {segmentos.map((s, i) => {
            const a = -Math.PI / 2 + (i * 2 * Math.PI) / segmentos.length
            const meio = a + Math.PI / segmentos.length
            const fim = polar(R, a)
            const t = polar(R + 16, meio)
            return <g key={s}>{segmentos.length > 1 && <line className="raio" x1={CX} y1={CY} x2={fim.x} y2={fim.y} />}
              <text className="setor" x={t.x} y={t.y + 4} textAnchor={Math.abs(Math.cos(meio)) < 0.2 ? 'middle' : Math.cos(meio) > 0 ? 'start' : 'end'}>{s}</text></g>
          })}
          {ANEIS.map((n) => <text key={n} className="escala" x={CX} y={CY - raioDaNota(n) + 4} textAnchor="middle">{n}</text>)}
          <path className="alvo" d={`M${CX - 7},${CY}h14M${CX},${CY - 7}v14`} />
        </> : <>
          {[0, 25, 50, 75, 100].map((v) => <g key={v}><line className="raio" x1={px(v)} x2={px(v)} y1={py(0)} y2={py(100)} /><line className="raio" x1={px(0)} x2={px(100)} y1={py(v)} y2={py(v)} /></g>)}
          {[0, 100].map((v) => { const k = v ? 'cem' : 'zero'; return <g key={v} className="escala">
            <text x={px(v)} y={A - M.b + 18} textAnchor={v ? 'end' : 'start'}>{valorDoEixo(eixoX, criterio.referencias[eixoX][k])}</text>
            <text x={M.e - 8} y={py(v) + 4} textAnchor="end">{valorDoEixo(eixoY, criterio.referencias[eixoY][k])}</text></g> })}
          <text className="setor" x={(px(0) + px(100)) / 2} y={A - 12} textAnchor="middle">{NOME_EIXO[eixoX]} · {MEDE[eixoX]}</text>
          <text className="setor" transform={`translate(16 ${(py(0) + py(100)) / 2}) rotate(-90)`} textAnchor="middle">{NOME_EIXO[eixoY]} · {MEDE[eixoY]}</text>
        </>}
        {[...bolhas].sort((a, b) => Number(a.id === p.escolhida) - Number(b.id === p.escolhida) || b.r - a.r).map((b) => {
          const forca = Math.round(14 + 86 * Math.min(1, Math.max(0, (b.nota - 25) / 50)))
          const rot = rotulos.get(b.id)
          return (
            <g key={b.id} role="button" tabIndex={0} aria-label={`${b.nome}, nota ${decimos(Math.round(b.nota * 10))}`} aria-pressed={b.id === p.escolhida}
              className={`bolha ${b.parcial ? 'parcial' : ''} ${favoritos.some((f) => f.categoriaId === b.id) ? 'favorita' : ''}`}
              style={{ transform: `translate(${b.x}px, ${b.y}px)` }}
              onClick={() => p.aoEscolher(b.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.aoEscolher(b.id) } }}
              onPointerEnter={() => setSobre(b.id)} onPointerLeave={() => setSobre(null)} onFocus={() => setSobre(b.id)} onBlur={() => setSobre(null)}>
              {b.id === p.escolhida && <circle className="halo" r={b.r + 5} />}
              <circle className="corpo" r={b.r} style={{ fill: `color-mix(in oklab, var(--marca) ${forca}%, var(--face))` }} />
              <text className={forca > 62 ? 'claro' : ''} y="4" textAnchor="middle">{b.posicao ?? '?'}</text>
              {rot && <text className="nome" x={rot.x - b.x} y={rot.y - b.y} textAnchor={rot.ancora}>{b.nome}</text>}
            </g>
          )
        })}
        {ativa && (() => {
          const w = Math.max(ativa.nome.length * 7.2, 150) + 20
          const x = Math.min(L - w - 4, Math.max(4, ativa.x - w / 2))
          const y = ativa.y - ativa.r - 54 < 4 ? ativa.y + ativa.r + 8 : ativa.y - ativa.r - 54
          return <g className="dica" transform={`translate(${x} ${y})`}><rect width={w} height="46" rx="7" /><text x="10" y="19">{ativa.nome}</text><text x="10" y="36" className="fraco">Nota {decimos(Math.round(ativa.nota * 10))} · {ativa.fat === null ? 'sem faturamento' : `${resumido(ativa.fat)}/mês`}</text></g>
        })()}
      </svg>
      <p className="legenda"><span><i className="l-tam" />Área: faturamento</span><span><i className="l-par" />Dado incompleto</span><span><i className="l-fav" />Favorita</span></p>
    </div>
  )
}
