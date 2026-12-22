import { indicadores } from './indicadores.ts'
import { classificar, type Criterio, type Medido, type Posicao } from './nota.ts'
import type { Categoria, Eixo } from './tipos.ts'

export const medir = (cs: Categoria[], mes: string): Medido[] => cs.map((c) => ({ id: c.id, nome: c.nome, ind: indicadores(c, mes) }))

/** Classificação de cada mês só com o que se sabia até ele, sempre com o critério de hoje. */
export function trajetorias(medidosPorMes: Medido[][], c: Criterio): Map<number, (Posicao | null)[]> {
  const saida = new Map<number, (Posicao | null)[]>()
  medidosPorMes.forEach((medidos, i) => {
    for (const p of classificar(medidos, c)) {
      const linha = saida.get(p.id) ?? Array.from({ length: medidosPorMes.length }, () => null)
      linha[i] = p.posicao === null ? null : p
      saida.set(p.id, linha)
    }
  })
  return saida
}

export interface Mudanca { posicoes: number; /** décimos */ nota: number; motivo: { eixo: Eixo | 'dados'; decimos: number } | null }

/** Positivo é melhora. O motivo é a maior parcela que andou no mesmo sentido da nota. */
export function comparar(antes: Posicao | null | undefined, agora: Posicao | null | undefined): Mudanca | null {
  if (!antes?.posicao || !agora?.posicao) return null
  const nota = agora.decimos.total - antes.decimos.total
  const deltas = [
    ...agora.parcelas.map((p, i) => ({ eixo: p.eixo as Eixo | 'dados', decimos: p.soma - antes.parcelas[i]!.soma })),
    { eixo: 'dados' as const, decimos: antes.decimos.penalidade - agora.decimos.penalidade },
  ].filter((d) => d.decimos * nota > 0).sort((a, b) => Math.abs(b.decimos) - Math.abs(a.decimos))
  return { posicoes: antes.posicao - agora.posicao, nota, motivo: deltas[0] ?? null }
}
