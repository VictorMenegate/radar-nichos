import { janela, mesDoAno, somarMeses } from './meses.ts'
import type { Categoria, Eixo, Lider, Mes, PorEixo } from './tipos.ts'

/** Valor na unidade do próprio indicador e quanto do dado necessário existe (0 a 1). */
export interface Medida { valor: number | null; cobertura: number }

export function mediana(vs: number[]): number | null {
  if (!vs.length) return null
  const o = [...vs].sort((a, b) => a - b)
  const m = o.length >> 1
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2
}
const media = (vs: number[]) => vs.reduce((s, v) => s + v, 0) / vs.length
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * HHI (0 a 10.000) conhecendo só os líderes. O resto do mercado é desconhecido, então há uma faixa:
 * no mínimo, está dividido por igual; no máximo, empilhado em vendedores do tamanho do menor líder.
 */
export function hhi(lideres: Lider[], vendedores: number | null): { valor: number; min: number; max: number } | null {
  if (!lideres.length) return null
  const fatias = lideres.map((l) => l.fatia / 100)
  const conhecido = fatias.reduce((s, f) => s + f * f, 0)
  const resto = Math.max(0, 100 - fatias.reduce((s, f) => s + f, 0))
  const outros = vendedores === null ? 0 : Math.max(0, vendedores - lideres.length)
  const min = conhecido + (outros > 0 ? (resto * resto) / outros : 0)
  const teto = Math.min(...fatias)
  const cheios = teto > 0 ? Math.floor(resto / teto) : 0
  const sobra = resto - cheios * teto
  return { valor: min, min, max: Math.max(min, conhecido + cheios * teto * teto + sobra * sobra) }
}

type Busca = (mes: string) => Mes | undefined
const buscar = (historico: Mes[]): Busca => {
  const mapa = new Map(historico.map((m) => [m.mes, m]))
  return (mes) => mapa.get(mes)
}

const variacoes = (h: Busca, meses: string[]) => meses.flatMap((m) => {
  const agora = h(m)?.faturamento
  const antes = h(somarMeses(m, -12))?.faturamento
  return agora && antes ? [Math.log(agora / antes)] : []
})
const paraTaxa = (log: number) => Math.exp(log) - 1

/**
 * Mediana das variações de cada mês contra o mesmo mês do ano anterior. A sazonalidade se cancela
 * no par, e a mediana ignora um mês atípico. Com menos de 6 pares não há resposta.
 */
export function crescimento(historico: Mes[], fim: string) {
  const h = buscar(historico)
  const meses = janela(fim, 12)
  const pares = variacoes(h, meses)
  const antes = variacoes(h, meses.slice(0, 6))
  const depois = variacoes(h, meses.slice(6))
  return {
    taxa: pares.length >= 6 ? paraTaxa(mediana(pares)!) : null,
    pares: pares.length,
    /** Taxa do semestre recente menos a do anterior. */
    aceleracao: antes.length >= 3 && depois.length >= 3 ? paraTaxa(mediana(depois)!) - paraTaxa(mediana(antes)!) : null,
  }
}

/** Índice de cada mês do ano (média 1), já sem a tendência. Exige os 12 meses do ano representados. */
export function sazonalidade(historico: Mes[], fim: string, campo: 'faturamento' | 'unidades' = 'faturamento'): number[] | null {
  const h = buscar(historico)
  const taxa = crescimento(historico, fim).taxa ?? 0
  const porMes: number[][] = Array.from({ length: 12 }, () => [])
  janela(fim, 36).forEach((m, i) => {
    const v = h(m)?.[campo]
    if (v) porMes[mesDoAno(m)]!.push(v / (1 + taxa) ** ((i - 35) / 12))
  })
  if (porMes.some((v) => !v.length)) return null
  const medias = porMes.map(media)
  const geral = media(medias)
  return medias.map((v) => v / geral)
}

/** 0 (livre) a 100 (fechada): exigência legal, avaliações a alcançar e permanência dos líderes em 12 meses. */
export function barreira(c: Categoria, fim: string): Medida & { partes: { exigencia: number; avaliacoes: number | null; permanencia: number | null } } {
  const h = buscar(c.historico)
  const recentes = janela(fim, 3).flatMap((m) => h(m)?.avaliacoes ?? [])
  // 10 avaliações é quase nada; 10 mil, muito difícil de alcançar. No meio, escala logarítmica.
  const avaliacoes = recentes.length ? limitar((Math.log10(Math.max(1, media(recentes))) - 1) / 3, 0, 1) * 100 : null
  const hoje = h(fim)?.lideres ?? []
  const antes = h(somarMeses(fim, -12))?.lideres ?? []
  const nomes = new Set(antes.map((l) => l.nome))
  const permanencia = hoje.length && antes.length
    ? (hoje.filter((l) => nomes.has(l.nome)).length / Math.min(hoje.length, antes.length)) * 100
    : null
  const partes = { exigencia: c.exigencia * 50, avaliacoes, permanencia }
  const tem = Object.values(partes).filter((v) => v !== null)
  return { valor: media(tem), cobertura: tem.length / 3, partes }
}

export type Indicadores = PorEixo<Medida>

export function indicadores(c: Categoria, fim: string): Indicadores {
  const h = buscar(c.historico)
  const ano = janela(fim, 12).flatMap((m) => h(m) ?? [])
  const trimestre = janela(fim, 3).flatMap((m) => h(m) ?? [])

  const faturados = ano.flatMap((m) => m.faturamento ?? [])
  const cresc = crescimento(c.historico, fim)
  const comPreco = ano.filter((m) => m.faturamento !== null && m.unidades)
  const hhis = trimestre.flatMap((m) => {
    const r = hhi(m.lideres, m.vendedores)
    // Sem o total de vendedores o resto do mercado fica de fora: vale meio dado.
    return r ? [{ valor: r.valor, peso: m.vendedores === null ? 0.5 : 1 }] : []
  })
  const amplitudes = trimestre.flatMap((m) => (m.p25 !== null && m.p75 !== null && m.p50 ? [(m.p75 - m.p25) / m.p50] : []))
  const { valor, cobertura } = barreira(c, fim)

  const minimo = (n: number, exigido: number, de: number, v: () => number | null): Medida =>
    n >= exigido ? { valor: v(), cobertura: n / de } : { valor: null, cobertura: 0 }

  return {
    tamanho: minimo(faturados.length, 6, 12, () => media(faturados)),
    crescimento: minimo(cresc.pares, 6, 12, () => cresc.taxa),
    abertura: { valor: hhis.length ? media(hhis.map((x) => x.valor)) : null, cobertura: hhis.reduce((s, x) => s + x.peso, 0) / 3 },
    preco: minimo(comPreco.length, 3, 12, () => comPreco.reduce((s, m) => s + m.faturamento!, 0) / comPreco.reduce((s, m) => s + m.unidades!, 0)),
    acesso: { valor, cobertura },
    dispersao: minimo(amplitudes.length, 1, 3, () => media(amplitudes)),
  }
}

export const NOME_EIXO: PorEixo<string> = {
  tamanho: 'Tamanho', crescimento: 'Crescimento', abertura: 'Abertura', preco: 'Preço', acesso: 'Acesso', dispersao: 'Dispersão',
}
/** O que cada eixo mede, na unidade em que as referências são digitadas. */
export const MEDE: Record<Eixo, string> = {
  tamanho: 'Faturamento por mês', crescimento: 'Ano contra ano', abertura: 'Concentração (HHI)',
  preco: 'Preço médio', acesso: 'Barreira (0 a 100)', dispersao: 'Faixa de preço ÷ mediana',
}
