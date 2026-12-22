import { describe, expect, test } from 'vitest'
import { comparar, medir, trajetorias } from '../src/core/movimento.ts'
import { classificar, firmeza, pontos, pontuar, REFERENCIAS, repartir } from '../src/core/nota.ts'
import type { Indicadores } from '../src/core/indicadores.ts'
import { EIXOS, porEixo, type Eixo } from '../src/core/tipos.ts'
import { sorteio } from '../src/server/semente.ts'
import { FIM, categoria, criterio, serie } from './apoio.ts'

/** Referência de 0 a 100 em todos os eixos: o valor do indicador já é a pontuação. */
const lineares = { ...porEixo(() => ({ zero: 0, cem: 100 })), tamanho: { zero: 1, cem: 10_000 }, preco: { zero: 1, cem: 10_000 } }
const ind = (v: Partial<Record<Eixo, number | null>>, cobertura = 1): Indicadores => porEixo((e) => {
  const x = v[e] === undefined ? 50 : v[e]
  const bruto = x !== null && (e === 'tamanho' || e === 'preco') ? 10 ** (x / 25) : x
  return { valor: bruto, cobertura: x === null ? 0 : cobertura }
})
const c = (extra = {}) => criterio({ referencias: lineares, ...extra })

describe('pontos', () => {
  test('limites e meio', () => expect([-5, 0, 50, 100, 900].map((v) => pontos('acesso', v, { zero: 0, cem: 100 }))).toEqual([0, 0, 50, 100, 100]))
  test('eixo invertido: menos concentração, mais pontos', () => expect(pontos('abertura', 1300, { zero: 2500, cem: 100 })).toBe(50))
  test('dinheiro em escala de proporção', () => expect(pontos('tamanho', 1000, { zero: 100, cem: 10_000 })).toBeCloseTo(50, 9))
  test('valor zero em eixo logarítmico não quebra', () => expect(pontos('tamanho', 0, REFERENCIAS.tamanho)).toBe(0))
  test('referências iguais valem 0', () => expect(pontos('acesso', 5, { zero: 5, cem: 5 })).toBe(0))
})

test('repartir fecha a soma', () => expect(repartir([3.4, 3.3, 3.3], 10)).toEqual([4, 3, 3]))

describe('pontuar', () => {
  test('completa: média ponderada, sem penalidade', () => {
    const n = pontuar(ind({ tamanho: 100, crescimento: 0 }), c({ pesos: { ...porEixo(() => 0), tamanho: 3, crescimento: 1 } }))
    expect(n.nota).toBeCloseTo(75, 6)
    expect(n.decimos).toEqual({ total: 750, bruta: 750, penalidade: 0 })
    expect(n.faixa.min).toBeCloseTo(75, 6)
    expect(n.faixa.max).toBeCloseTo(75, 6)
  })
  test('eixo sem dado: o rigor vai de ignorar a contar como zero', () => {
    const i = ind({ dispersao: null })
    expect(pontuar(i, c({ rigor: 0 })).nota).toBeCloseTo(50, 6)
    expect(pontuar(i, c({ rigor: 100 })).nota).toBeCloseTo(250 / 6, 6)
    expect(pontuar(i, c({ rigor: 50 })).nota).toBeCloseTo((50 + 250 / 6) / 2, 6)
    expect(pontuar(i, c()).faixa.max).toBeCloseTo(350 / 6, 6)
  })
  test('com rigor 100, esconder um eixo nunca melhora a nota', () => {
    const r = sorteio(5)
    for (let k = 0; k < 200; k++) {
      const v = porEixo(() => r() * 100)
      const criterioSorteado = c({ rigor: 100, pesos: porEixo(() => r() * 10) })
      const cheia = pontuar(ind(v), criterioSorteado).nota
      for (const e of EIXOS) expect(pontuar(ind({ ...v, [e]: null }), criterioSorteado).nota).toBeLessThanOrEqual(cheia + 1e-9)
    }
  })
  test('as parcelas exibidas sempre fecham com a nota exibida', () => {
    const r = sorteio(9)
    for (let k = 0; k < 300; k++) {
      const n = pontuar(ind(porEixo(() => (r() < 0.2 ? null : r() * 100)), 0.3 + r() * 0.7), c({ rigor: r() * 100, pesos: porEixo(() => r() * 10) }))
      expect(n.parcelas.reduce((s, p) => s + p.soma, 0)).toBe(n.decimos.bruta)
      expect(n.decimos.bruta - n.decimos.penalidade).toBe(n.decimos.total)
      expect(n.decimos.penalidade).toBeGreaterThanOrEqual(0)
    }
  })
  test('eixo sem peso não penaliza quando falta', () => {
    expect(pontuar(ind({ preco: null }), c({ rigor: 100, pesos: { ...porEixo(() => 5), preco: 0 } })).decimos.penalidade).toBe(0)
  })
  test('sem peso ou sem dado a nota é zero, não NaN', () => {
    expect(pontuar(ind({}), c({ pesos: porEixo(() => 0) })).nota).toBe(0)
    expect(pontuar(porEixo(() => ({ valor: null, cobertura: 0 })), c())).toMatchObject({ nota: 0, faixa: { min: 0, max: 100 } })
  })
})

describe('classificar', () => {
  const m = (id: number, nome: string, i: Indicadores) => ({ id, nome, ind: i })
  test('a nota é absoluta: outra categoria no conjunto não a altera', () => {
    const a = m(1, 'A', ind({ tamanho: 60 }))
    const so = classificar([a], c())[0]!.nota
    expect(classificar([a, m(2, 'B', ind({ tamanho: 100 }))], c()).find((x) => x.id === 1)!.nota).toBe(so)
  })
  test('empate sai em ordem alfabética, com acento', () => {
    expect(classificar([m(1, 'Zinco', ind({})), m(2, 'Ágata', ind({})), m(3, 'Bronze', ind({}))], c()).map((x) => x.nome)).toEqual(['Ágata', 'Bronze', 'Zinco'])
  })
  test('pouca cobertura fica por último e sem posição', () => {
    const r = classificar([m(1, 'Pouco', ind({ tamanho: null, crescimento: null, abertura: null, preco: null, dispersao: 100, acesso: 100 })), m(2, 'Cheia', ind(porEixo(() => 1)))], c())
    expect(r.map((x) => [x.id, x.posicao])).toEqual([[2, 1], [1, null]])
  })
  test('firmeza mostra quem depende dos pesos', () => {
    const lista = [m(1, 'A', ind({ tamanho: 100, crescimento: 0 })), m(2, 'B', ind({ tamanho: 0, crescimento: 99 })), m(3, 'C', ind(porEixo(() => 5)))]
    const f = firmeza(lista, c())
    expect(f.get(1)).toEqual({ melhor: 1, pior: 2 })
    expect(f.get(3)).toEqual({ melhor: 3, pior: 3 })
  })
})

describe('movimento', () => {
  const sobe = categoria(serie(36, (i) => ({ faturamento: i < 30 ? 2e7 : 9e8 })), { id: 1, nome: 'Sobe' })
  const parada = categoria(serie(36, () => ({ faturamento: 6e7 })), { id: 2, nome: 'Parada' })
  const nova = categoria(serie(4), { id: 3, nome: 'Nova' })
  const crit = criterio({ pesos: { ...porEixo(() => 1), tamanho: 10, crescimento: 0 } })
  const meses = ['2025-10', FIM].map((mes) => medir([sobe, parada, nova], mes))
  test('usa só o que se sabia em cada mês', () => {
    const t = trajetorias(meses, crit)
    expect(t.get(1)!.map((p) => p?.posicao)).toEqual([2, 1])
    expect(t.get(3)!).toEqual([null, null])
  })
  test('a mudança traz o eixo que mais pesou', () => {
    const [antes, agora] = trajetorias(meses, crit).get(1)!
    expect(comparar(antes, agora)).toMatchObject({ posicoes: 1, motivo: { eixo: 'tamanho' } })
    expect(comparar(null, agora)).toBeNull()
    expect(comparar(agora, agora)).toEqual({ posicoes: 0, nota: 0, motivo: null })
  })
})
