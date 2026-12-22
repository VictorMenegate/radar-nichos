import { mediana } from './indicadores.ts'

export interface Anuncio { id: number; titulo: string; /** centavos */ preco: number; /** unidades no mês */ vendas: number }

const VAZIAS = new Set(('a o as os um uma de da do das dos e em no na nos nas com sem para pra por ao p c ou que ate mais '
  + 'kit original novo nova premium profissional promocao oferta envio rapido frete gratis pronta entrega nf garantia melhor super top linha loja oficial').split(' '))

/** Plural simples do português. Só precisa juntar as formas, não acertar o singular. */
export function radical(t: string): string {
  if (t.length < 4 || /\d/.test(t)) return t
  if (/(oes|aes)$/.test(t)) return `${t.slice(0, -3)}ao`
  if (/ais$/.test(t)) return `${t.slice(0, -2)}l`
  if (/[eo]is$/.test(t)) return `${t.slice(0, -2)}l`
  if (/ns$/.test(t)) return `${t.slice(0, -2)}m`
  if (/(res|zes)$/.test(t)) return t.slice(0, -2)
  return /[^s]s$/.test(t) ? t.slice(0, -1) : t
}

/** Termos do título: sem acento, sem palavra de enfeite, medida colada na unidade ("500 g" vira "500g"). */
export function termos(titulo: string): { termo: string; forma: string }[] {
  const limpo = titulo.toLowerCase().replace(/(\d)[.,](\d)/g, '$1_$2').replace(/(\d)\s+(mm|cm|m|g|kg|ml|l|v|w|un)\b/g, '$1$2')
  const vistos = new Set<string>()
  return (limpo.match(/[\p{L}\d_]+/gu) ?? []).flatMap((bruta) => {
    const forma = bruta.replaceAll('_', ',')
    const semAcento = forma.normalize('NFD').replace(/\p{M}/gu, '')
    if (VAZIAS.has(semAcento) || (semAcento.length < 2 && !/\d/.test(semAcento))) return []
    const termo = radical(semAcento)
    if (vistos.has(termo)) return []
    vistos.add(termo)
    return [{ termo, forma }]
  })
}

export type Vetor = Map<string, number>
/** TF-IDF binário com vetores de norma 1. Termo presente em todos os títulos pesa zero. */
export function vetores(titulos: string[]): Vetor[] {
  const docs = titulos.map((t) => termos(t).map((x) => x.termo))
  const em = new Map<string, number>()
  for (const d of docs) for (const t of d) em.set(t, (em.get(t) ?? 0) + 1)
  return docs.map((d) => {
    const v: Vetor = new Map()
    for (const t of d) { const w = Math.log(docs.length / em.get(t)!); if (w > 0) v.set(t, w) }
    const norma = Math.hypot(...v.values())
    for (const [t, w] of v) v.set(t, w / norma)
    return v
  })
}
export function semelhanca(a: Vetor, b: Vetor): number {
  const [menor, maior] = a.size <= b.size ? [a, b] : [b, a]
  let s = 0
  for (const [t, w] of menor) s += w * (maior.get(t) ?? 0)
  return s
}

/**
 * Junta sempre o par de grupos com maior semelhança média, até nenhum par passar do corte.
 * Não pede o número de grupos e dá o mesmo resultado para a mesma lista.
 */
export function agrupar(vs: Vetor[], corte: number): number[][] {
  const grupos: (number[] | null)[] = vs.map((_, i) => [i])
  const sim = vs.map((a, i) => vs.map((b, j) => (i === j ? -1 : semelhanca(a, b))))
  for (;;) {
    let melhor = Math.max(corte, 1e-9)
    let par: [number, number] | null = null
    for (let i = 0; i < vs.length; i++) {
      if (!grupos[i]) continue
      for (let j = i + 1; j < vs.length; j++) if (grupos[j] && sim[i]![j]! >= melhor && (par === null || sim[i]![j]! > melhor)) { melhor = sim[i]![j]!; par = [i, j] }
    }
    if (!par) return grupos.filter((g) => g !== null)
    const [i, j] = par
    const a = grupos[i]!, b = grupos[j]!
    for (let k = 0; k < vs.length; k++) {
      if (!grupos[k] || k === i || k === j) continue
      sim[i]![k] = sim[k]![i] = (sim[i]![k]! * a.length + sim[j]![k]! * b.length) / (a.length + b.length)
    }
    grupos[i] = [...a, ...b]
    grupos[j] = null
  }
}

export interface Subnicho {
  nome: string
  anuncios: Anuncio[]
  vendas: number
  faturamento: number
  precoMediano: number
  /** Vendas por anúncio em relação à média da categoria. */
  procura: number
  /** Parte das vendas que fica com o anúncio mais vendido. */
  domina: number
  /** Procura acima da média, sem um dono só. */
  promissor: boolean
}

/** Os termos mais próprios do grupo, na ordem em que costumam aparecer nos títulos. */
function nomear(titulos: string[], vs: Vetor[]): string {
  const peso = new Map<string, { peso: number; vezes: number; ordem: number; formas: Map<string, number> }>()
  titulos.forEach((t, i) => termos(t).forEach(({ termo, forma }, n) => {
    const p = peso.get(termo) ?? { peso: 0, vezes: 0, ordem: 0, formas: new Map() }
    p.peso += vs[i]!.get(termo) ?? 0
    p.vezes++
    p.ordem += n
    p.formas.set(forma, (p.formas.get(forma) ?? 0) + 1)
    peso.set(termo, p)
  }))
  const escolhidos = [...peso.values()].filter((p) => p.vezes * 2 >= titulos.length && p.peso > 0)
    .sort((a, b) => b.peso - a.peso).slice(0, 3).sort((a, b) => a.ordem / a.vezes - b.ordem / b.vezes)
  const nome = escolhidos.map((p) => [...p.formas].sort((a, b) => b[1] - a[1])[0]![0]).join(' ')
  return nome ? nome[0]!.toUpperCase() + nome.slice(1) : 'Sem termo próprio'
}

export function subnichos(anuncios: Anuncio[], corte: number): Subnicho[] {
  if (!anuncios.length) return []
  const vs = vetores(anuncios.map((a) => a.titulo))
  const total = anuncios.reduce((s, a) => s + a.vendas, 0)
  const porAnuncio = total / anuncios.length
  return agrupar(vs, corte).map((g) => {
    const lista = g.map((i) => anuncios[i]!).sort((a, b) => b.vendas - a.vendas || a.id - b.id)
    const vendas = lista.reduce((s, a) => s + a.vendas, 0)
    const procura = porAnuncio ? vendas / lista.length / porAnuncio : 0
    const domina = vendas ? lista[0]!.vendas / vendas : 0
    return {
      nome: nomear(g.map((i) => anuncios[i]!.titulo), g.map((i) => vs[i]!)),
      anuncios: lista, vendas, procura, domina,
      faturamento: lista.reduce((s, a) => s + a.vendas * a.preco, 0),
      precoMediano: Math.round(mediana(lista.map((a) => a.preco))!),
      promissor: lista.length >= 3 && procura >= 1.25 && domina < 0.5,
    }
  }).sort((a, b) => b.faturamento - a.faturamento || a.nome.localeCompare(b.nome, 'pt-BR'))
}
