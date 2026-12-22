import { describe, expect, test } from 'vitest'
import { barreira, crescimento, hhi, indicadores, mediana, sazonalidade } from '../src/core/indicadores.ts'
import { janela, mesDoAno, mesValido, somarMeses, ultimoFechado } from '../src/core/meses.ts'
import { FIM, categoria, serie } from './apoio.ts'

test('meses atravessam o ano nos dois sentidos', () => {
  expect(somarMeses('2026-01', -1)).toBe('2025-12')
  expect(somarMeses('2025-12', 13)).toBe('2027-01')
  expect(janela('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02'])
  expect(ultimoFechado(new Date(2026, 0, 31))).toBe('2025-12')
  expect(mesValido('2026-13')).toBe(false)
})

test('mediana de lista par, ímpar e vazia', () => {
  expect([mediana([3, 1, 2]), mediana([4, 1, 2, 3]), mediana([])]).toEqual([2, 2.5, null])
})

describe('HHI', () => {
  test('monopólio vale 10.000', () => expect(hhi([{ nome: 'A', fatia: 10_000 }], 1)).toEqual({ valor: 10_000, min: 10_000, max: 10_000 }))
  test('o resto dividido por igual dá o mínimo; empilhado no tamanho do menor líder, o máximo', () => {
    // 20² + 10² = 500; resto 70%: 70 vendedores de 1% (70) ou 7 de 10% (700)
    expect(hhi([{ nome: 'A', fatia: 2000 }, { nome: 'B', fatia: 1000 }], 72)).toEqual({ valor: 570, min: 570, max: 1200 })
  })
  test('sem o total de vendedores, só o conhecido entra no mínimo', () => expect(hhi([{ nome: 'A', fatia: 3000 }], null)).toMatchObject({ min: 900, max: 900 * 3 + 100 }))
  test('sem líderes não há resposta', () => expect(hhi([], 10)).toBeNull())
  test('quatro partes iguais que fecham 100%', () => expect(hhi(['A', 'B', 'C', 'D'].map((nome) => ({ nome, fatia: 2500 })), 4)).toMatchObject({ min: 2500, max: 2500 }))
})

describe('crescimento', () => {
  const sazonal = (mes: string) => 1 + 0.8 * Math.sin((mesDoAno(mes) / 12) * 2 * Math.PI)
  test('sazonalidade forte não vira crescimento', () => {
    const h = serie(24, (_, m) => ({ faturamento: Math.round(1e8 * sazonal(m)) }))
    expect(crescimento(h, FIM).taxa).toBeCloseTo(0, 6)
  })
  test('acha a taxa por baixo da sazonalidade', () => {
    const h = serie(24, (i, m) => ({ faturamento: Math.round(1e8 * sazonal(m) * 1.2 ** (i / 12)) }))
    expect(crescimento(h, FIM).taxa).toBeCloseTo(0.2, 4)
  })
  test('um mês absurdo não muda a taxa', () => {
    const h = serie(24, (i) => ({ faturamento: Math.round(1e8 * 1.1 ** (i / 12)) * (i === 20 ? 50 : 1) }))
    expect(crescimento(h, FIM).taxa).toBeCloseTo(0.1, 4)
  })
  test('menos de 6 pares não responde', () => {
    expect(crescimento(serie(17), FIM)).toMatchObject({ taxa: null, pares: 5 })
    expect(crescimento(serie(18), FIM)).toMatchObject({ taxa: 0, pares: 6 })
  })
  test('mês zerado ou ausente é descartado do par', () => {
    expect(crescimento(serie(24, (i) => ({ faturamento: i === 3 ? 0 : i === 5 ? null : 1e8 })), FIM).pares).toBe(10)
  })
  test('aceleração compara os dois semestres', () => {
    const h = serie(24, (i) => ({ faturamento: i < 12 ? 100_000 : i < 18 ? 110_000 : 140_000 }))
    expect(crescimento(h, FIM).aceleracao).toBeCloseTo(0.3, 6)
  })
})

describe('sazonalidade', () => {
  test('índices têm média 1 e desfazem a tendência', () => {
    const s = sazonalidade(serie(36, (i, m) => ({ faturamento: Math.round(1e8 * 1.3 ** (i / 12) * (mesDoAno(m) === 11 ? 2 : 1)) })), FIM)!
    expect(s.reduce((a, b) => a + b, 0) / 12).toBeCloseTo(1, 9)
    expect(s[11]! / s[4]!).toBeCloseTo(2, 4)
  })
  test('faltando um mês do ano não há índice', () => expect(sazonalidade(serie(11), FIM)).toBeNull())
})

describe('barreira', () => {
  test('junta exigência, avaliações e permanência', () => {
    const c = categoria(serie(24, (i) => ({ avaliacoes: 10_000, lideres: [{ nome: i < 20 ? 'X' : 'A', fatia: 2000 }, { nome: 'B', fatia: 1000 }] })), { exigencia: 2 })
    expect(barreira(c, FIM)).toMatchObject({ cobertura: 1, partes: { exigencia: 100, avaliacoes: 100, permanencia: 50 } })
    expect(barreira(c, FIM).valor).toBeCloseTo(250 / 3, 9)
  })
  test('sem histórico só a exigência conta, com um terço de cobertura', () => {
    expect(barreira(categoria([]), FIM)).toMatchObject({ valor: 0, cobertura: 1 / 3 })
  })
})

describe('indicadores', () => {
  test('categoria completa', () => {
    const i = indicadores(categoria(serie(24)), FIM)
    expect(Object.values(i).every((m) => m.cobertura === 1)).toBe(true)
    expect(i.tamanho.valor).toBe(100_000_00)
    expect(i.preco.valor).toBe(10_000)
    expect(i.dispersao.valor).toBeCloseTo(0.5, 9)
  })
  test('vazia não responde nada além da exigência', () => {
    const { acesso, ...resto } = indicadores(categoria([]), FIM)
    expect(Object.values(resto).every((m) => m.valor === null && m.cobertura === 0)).toBe(true)
    expect(acesso.valor).toBe(0)
  })
  test('só enxerga até o mês pedido', () => {
    const h = serie(30, (i) => ({ faturamento: i >= 24 ? 9e12 : 1e7 }))
    expect(indicadores(categoria(h), somarMeses(FIM, -6)).tamanho.valor).toBe(1e7)
  })
  test('sem total de vendedores a concentração vale meio dado', () => {
    expect(indicadores(categoria(serie(24, () => ({ vendedores: null }))), FIM).abertura.cobertura).toBe(0.5)
  })
  test('preço médio é ponderado pelas unidades', () => {
    const h = serie(12, (i) => (i < 6 ? { faturamento: 1000, unidades: 10 } : { faturamento: 9000, unidades: 30 }))
    expect(indicadores(categoria(h), FIM).preco.valor).toBe(250)
  })
})
