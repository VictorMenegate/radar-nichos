import { describe, expect, test } from 'vitest'
import { lugarEntreLideres, projetarMercado, simular, type Plano } from '../src/core/entrada.ts'
import { FIM, categoria, serie } from './apoio.ts'

const plano: Plano = { preco: 10_000, custo: 4000, frete: 1000, comissao: 1500, imposto: 500, anuncios: 1000, fixo: 10_000, investimento: 50_000, fatia: 1000, rampa: 1, tendencia: false }
const mercado = Array.from({ length: 12 }, (_, i) => ({ mes: `2027-${String(i + 1).padStart(2, '0')}`, unidades: 100 }))

describe('simular', () => {
  test('conta de uma venda e do ano', () => {
    const s = simular(plano, mercado)
    expect(s.porUnidade).toEqual({ comissao: 1500, imposto: 500, anuncios: 1000, sobra: 2000 })
    expect(s.meses[0]).toMatchObject({ unidades: 10, receita: 100_000, resultado: 10_000, acumulado: -40_000 })
    expect(s.resultado).toBe(120_000)
    expect(s.retorno).toBe(5)
    expect(s.equilibrio).toBe(500)
  })
  test('na fatia de equilíbrio o mês fecha em zero', () => {
    expect(simular({ ...plano, fatia: 500 }, mercado).meses[0]!.resultado).toBe(0)
  })
  test('rampa cresce até a fatia', () => {
    expect(simular({ ...plano, rampa: 4 }, mercado).meses.slice(0, 5).map((m) => m.unidades)).toEqual([3, 5, 8, 10, 10])
  })
  test('venda com prejuízo não tem equilíbrio nem retorno', () => {
    expect(simular({ ...plano, custo: 9000 }, mercado)).toMatchObject({ equilibrio: null, retorno: null })
  })
  test('equilíbrio acima do mercado inteiro não existe', () => expect(simular({ ...plano, fixo: 1_000_000 }, mercado).equilibrio).toBeNull())
  test('retorno só conta quando o acumulado não volta a cair', () => {
    const picos = mercado.map((m, i) => ({ ...m, unidades: i === 0 ? 600 : i < 10 ? 0 : 1000 }))
    const s = simular(plano, picos)
    expect(s.meses[0]!.acumulado).toBeGreaterThan(0)
    expect(s.retorno).toBe(11)
  })
  test('sem investimento e com lucro, paga no primeiro mês', () => expect(simular({ ...plano, investimento: 0 }, mercado).retorno).toBe(1))
  test('caixa máximo é o fundo do poço', () => {
    const s = simular({ ...plano, rampa: 12 }, mercado)
    expect(s.caixaMaximo).toBe(-Math.min(...s.meses.map((m) => m.acumulado)))
    expect(s.caixaMaximo).toBeGreaterThan(plano.investimento)
  })
})

describe('projetarMercado', () => {
  test('repete o mesmo mês do ano anterior', () => {
    const p = projetarMercado(categoria(serie(24, (i) => ({ unidades: 100 + i }))), FIM, false)!
    expect(p[0]).toEqual({ mes: '2026-07', unidades: 112 })
    expect(p).toHaveLength(12)
  })
  test('a tendência é limitada a 30%', () => {
    const h = serie(24, (i) => ({ faturamento: i < 12 ? 1e7 : 5e7, unidades: 100 }))
    expect(projetarMercado(categoria(h), FIM, true)![0]!.unidades).toBe(130)
    expect(projetarMercado(categoria(h), FIM, false)![0]!.unidades).toBe(100)
  })
  test('mês sem dado usa a média; com pouco dado não projeta', () => {
    expect(projetarMercado(categoria(serie(12, (i) => ({ unidades: i === 0 ? null : 200 }))), FIM, false)![0]!.unidades).toBe(200)
    expect(projetarMercado(categoria(serie(5)), FIM, false)).toBeNull()
  })
})

test('lugar entre os líderes', () => {
  const l = [{ nome: 'A', fatia: 2000 }, { nome: 'B', fatia: 1000 }]
  expect([lugarEntreLideres(2500, l), lugarEntreLideres(1500, l), lugarEntreLideres(500, l), lugarEntreLideres(500, [])]).toEqual([1, 2, null, null])
})
