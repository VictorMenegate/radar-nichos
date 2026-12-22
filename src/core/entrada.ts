import { crescimento, sazonalidade } from './indicadores.ts'
import { janela, mesDoAno, somarMeses } from './meses.ts'
import type { Categoria, Lider } from './tipos.ts'

/** Dinheiro em centavos, percentuais em pontos-base. */
export interface Plano {
  preco: number
  custo: number
  frete: number
  comissao: number
  imposto: number
  anuncios: number
  fixo: number
  investimento: number
  /** Parte das unidades do mercado ao fim da rampa. */
  fatia: number
  rampa: number
  tendencia: boolean
}
export interface MesProjetado { mes: string; mercado: number; unidades: number; receita: number; resultado: number; acumulado: number }
export interface Simulacao {
  porUnidade: { comissao: number; imposto: number; anuncios: number; sobra: number }
  meses: MesProjetado[]
  receita: number
  resultado: number
  /** 1 a 12: primeiro mês a partir do qual o acumulado não volta a ficar negativo. */
  retorno: number | null
  /** Fatia em que um mês médio empata, em pontos-base. null: cada venda já dá prejuízo ou só passa de 100%. */
  equilibrio: number | null
  /** Maior dinheiro empatado ao longo do ano. */
  caixaMaximo: number
}

/** Tendência de um ano não se repete para sempre: além de 30% para cada lado, não é projetada. */
const TETO = 0.3

/** Unidades do mercado nos próximos 12 meses: o mesmo mês do último ano, corrigido pela tendência. */
export function projetarMercado(c: Categoria, fim: string, tendencia: boolean): { mes: string; unidades: number }[] | null {
  const porMes = new Map(c.historico.map((m) => [m.mes, m.unidades]))
  const conhecidos = janela(fim, 12).flatMap((m) => porMes.get(m) ?? [])
  if (conhecidos.length < 6) return null
  const media = conhecidos.reduce((s, v) => s + v, 0) / conhecidos.length
  const indices = sazonalidade(c.historico, fim, 'unidades')
  const taxa = tendencia ? Math.min(TETO, Math.max(-TETO, crescimento(c.historico, fim).taxa ?? 0)) : 0
  return Array.from({ length: 12 }, (_, i) => {
    const mes = somarMeses(fim, i + 1)
    const base = porMes.get(somarMeses(mes, -12)) ?? media * (indices?.[mesDoAno(mes)] ?? 1)
    return { mes, unidades: Math.round(base * (1 + taxa)) }
  })
}

const parte = (valor: number, pb: number) => Math.round((valor * pb) / 10_000)

export function simular(p: Plano, mercado: { mes: string; unidades: number }[]): Simulacao {
  const comissao = parte(p.preco, p.comissao)
  const imposto = parte(p.preco, p.imposto)
  const anuncios = parte(p.preco, p.anuncios)
  const sobra = p.preco - p.custo - p.frete - comissao - imposto - anuncios
  let acumulado = -p.investimento
  let caixaMaximo = p.investimento
  const meses = mercado.map((m, i) => {
    const fatia = p.fatia * Math.min(1, (i + 1) / Math.max(1, p.rampa))
    const unidades = parte(m.unidades, fatia)
    const resultado = unidades * sobra - p.fixo
    acumulado += resultado
    caixaMaximo = Math.max(caixaMaximo, -acumulado)
    return { mes: m.mes, mercado: m.unidades, unidades, receita: unidades * p.preco, resultado, acumulado }
  })
  const ultimoNegativo = meses.findLastIndex((m) => m.acumulado < 0)
  const medio = mercado.reduce((s, m) => s + m.unidades, 0) / Math.max(1, mercado.length)
  const equilibrio = sobra > 0 && medio > 0 ? Math.ceil((p.fixo / sobra / medio) * 10_000) : null
  return {
    porUnidade: { comissao, imposto, anuncios, sobra }, meses,
    receita: meses.reduce((s, m) => s + m.receita, 0),
    resultado: meses.reduce((s, m) => s + m.resultado, 0),
    retorno: ultimoNegativo === meses.length - 1 ? null : ultimoNegativo + 2,
    equilibrio: equilibrio !== null && equilibrio <= 10_000 ? equilibrio : null,
    caixaMaximo,
  }
}

/** Em que lugar entre os líderes conhecidos essa fatia ficaria. null: abaixo de todos eles. */
export function lugarEntreLideres(fatia: number, lideres: Lider[]): number | null {
  const acima = lideres.filter((l) => l.fatia >= fatia).length
  return lideres.length && acima < lideres.length ? acima + 1 : null
}
