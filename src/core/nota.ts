import type { Indicadores } from './indicadores.ts'
import { EIXOS, type Eixo, type PorEixo } from './tipos.ts'

/** Valor do indicador que vale 0 e que vale 100 pontos. `zero` maior que `cem` inverte o eixo. */
export interface Referencia { zero: number; cem: number }
export interface Criterio {
  /** 0 a 10 por eixo. */
  pesos: PorEixo<number>
  referencias: PorEixo<Referencia>
  /** 0: ignora o dado que falta. 100: conta o que falta como zero. */
  rigor: number
}

export const REFERENCIAS: PorEixo<Referencia> = {
  tamanho: { zero: 10_000_000, cem: 600_000_000 },
  crescimento: { zero: -0.1, cem: 0.4 },
  abertura: { zero: 2500, cem: 100 },
  preco: { zero: 2_000, cem: 30_000 },
  acesso: { zero: 85, cem: 15 },
  dispersao: { zero: 0.2, cem: 1.2 },
}
/** Dinheiro se compara por proporção: de 100 mil para 200 mil pesa como de 1 para 2 milhões. */
export const LOGARITMICO: ReadonlySet<Eixo> = new Set(['tamanho', 'preco'])
/** Abaixo disto a categoria aparece, mas fora da classificação. */
export const COBERTURA_MINIMA = 0.45

export function pontos(eixo: Eixo, valor: number, r: Referencia): number {
  const f = LOGARITMICO.has(eixo) ? (v: number) => Math.log(Math.max(1, v)) : (v: number) => v
  const vao = f(r.cem) - f(r.zero)
  if (vao === 0) return 0
  return Math.min(100, Math.max(0, ((f(valor) - f(r.zero)) / vao) * 100))
}

export interface Parcela { eixo: Eixo; peso: number; valor: number | null; pontos: number | null; cobertura: number; /** décimos de ponto */ soma: number }
export interface Nota {
  nota: number
  cobertura: number
  /** Em décimos de ponto, arredondados de forma que parcelas - penalidade = total. */
  decimos: { total: number; bruta: number; penalidade: number }
  /** Onde a nota poderia estar se o que falta fosse péssimo ou ótimo. */
  faixa: { min: number; max: number }
  parcelas: Parcela[]
}

/** Arredonda mantendo a soma: as sobras vão para as maiores frações. */
export function repartir(valores: number[], total: number): number[] {
  const base = valores.map(Math.floor)
  let falta = total - base.reduce((s, v) => s + v, 0)
  const ordem = valores.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (const [, i] of ordem) { if (falta <= 0) break; base[i]!++; falta-- }
  return base
}

/**
 * Nota absoluta: depende só da categoria e do critério, nunca das outras categorias.
 * Entre ignorar o que falta e contar como zero, o rigor escolhe o ponto.
 */
export function pontuar(ind: Indicadores, c: Criterio): Nota {
  const itens = EIXOS.map((eixo) => {
    const { valor, cobertura } = ind[eixo]
    return { eixo, peso: c.pesos[eixo], valor, cobertura: valor === null ? 0 : Math.min(1, cobertura), pontos: valor === null ? null : pontos(eixo, valor, c.referencias[eixo]) }
  })
  const soma = (f: (i: (typeof itens)[number]) => number) => itens.reduce((s, i) => s + f(i), 0)
  const total = soma((i) => i.peso)
  const conhecido = soma((i) => (i.pontos === null ? 0 : i.peso))
  if (!total || !conhecido) {
    return { nota: 0, cobertura: 0, decimos: { total: 0, bruta: 0, penalidade: 0 }, faixa: { min: 0, max: total ? 100 : 0 }, parcelas: itens.map((i) => ({ ...i, soma: 0 })) }
  }
  const ignora = soma((i) => i.peso * (i.pontos ?? 0)) / conhecido
  const zera = soma((i) => i.peso * (i.pontos ?? 0) * i.cobertura) / total
  const cobertura = soma((i) => i.peso * i.cobertura) / total
  const nota = ignora - (c.rigor / 100) * (ignora - zera)
  const bruta = Math.round(ignora * 10)
  const decimo = Math.round(nota * 10)
  const partes = repartir(itens.map((i) => (i.peso * (i.pontos ?? 0) * 10) / conhecido), bruta)
  return {
    nota, cobertura,
    decimos: { total: decimo, bruta, penalidade: bruta - decimo },
    faixa: { min: zera, max: zera + 100 * (1 - cobertura) },
    parcelas: itens.map((i, n) => ({ ...i, soma: partes[n]! })),
  }
}

export interface Medido { id: number; nome: string; ind: Indicadores }
export interface Posicao extends Nota { id: number; nome: string; /** null: dado insuficiente para classificar */ posicao: number | null }

export function classificar(medidos: Medido[], c: Criterio): Posicao[] {
  const todas = medidos.map((m) => ({ id: m.id, nome: m.nome, ...pontuar(m.ind, c) }))
  const vale = (n: Nota) => n.cobertura >= COBERTURA_MINIMA
  const ordem = (a: Nota & { nome: string }, b: Nota & { nome: string }) => b.nota - a.nota || a.nome.localeCompare(b.nome, 'pt-BR')
  return [
    ...todas.filter(vale).sort(ordem).map((n, i) => ({ ...n, posicao: i + 1 })),
    ...todas.filter((n) => !vale(n)).sort(ordem).map((n) => ({ ...n, posicao: null })),
  ]
}

/** Melhor e pior posição de cada categoria quando cada peso, um por vez, varia 30% para mais ou para menos. */
export function firmeza(medidos: Medido[], c: Criterio): Map<number, { melhor: number; pior: number }> {
  const saida = new Map<number, { melhor: number; pior: number }>()
  const registrar = (criterio: Criterio) => {
    for (const p of classificar(medidos, criterio)) {
      if (p.posicao === null) continue
      const a = saida.get(p.id)
      saida.set(p.id, { melhor: Math.min(a?.melhor ?? p.posicao, p.posicao), pior: Math.max(a?.pior ?? p.posicao, p.posicao) })
    }
  }
  registrar(c)
  for (const e of EIXOS) for (const f of [0.7, 1.3]) registrar({ ...c, pesos: { ...c.pesos, [e]: c.pesos[e] * f } })
  return saida
}
