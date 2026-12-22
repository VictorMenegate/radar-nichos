import { describe, expect, test } from 'vitest'
import { agrupar, radical, semelhanca, subnichos, termos, vetores } from '../src/core/texto.ts'

const an = (titulo: string, vendas = 10, preco = 1000) => ({ id: 0, titulo, vendas, preco })
const lista = (...x: ReturnType<typeof an>[]) => x.map((a, i) => ({ ...a, id: i + 1 }))

test('termos: sem acento, sem enfeite, medida junto da unidade, sem repetir', () => {
  expect(termos('Café em Grãos 1,5 kg PREMIUM, café Frete Grátis').map((t) => t.termo)).toEqual(['cafe', 'grao', '1,5kg'])
  expect(termos('Café')[0]!.forma).toBe('café')
  expect(termos('!!! de para')).toEqual([])
})
test('plurais se juntam ao singular', () => {
  expect(['pinceis', 'canetas', 'flores', 'aneis', 'refis', 'coracoes', 'digitais', 'jardins', 'gas', '12cores'].map(radical))
    .toEqual(['pincel', 'caneta', 'flor', 'anel', 'refi', 'coracao', 'digital', 'jardim', 'gas', '12cores'])
})

describe('vetores', () => {
  test('termo comum a todos não pesa; norma é 1', () => {
    const [a] = vetores(['caneta azul', 'caneta preta'])
    expect([...a!.keys()]).toEqual(['azul'])
    expect(Math.hypot(...a!.values())).toBeCloseTo(1, 9)
  })
  test('semelhança: igual 1, sem termo em comum 0, título vazio 0', () => {
    const [a, b, d, e] = vetores(['caneta azul', 'azul caneta', 'broca aço', '!!'])
    expect(semelhanca(a!, b!)).toBeCloseTo(1, 9)
    expect(semelhanca(a!, d!)).toBe(0)
    expect(semelhanca(e!, e!)).toBe(0)
  })
})

describe('agrupar', () => {
  const vs = vetores(['filtro papel 02', 'filtro papel 03', 'coador inox', 'coador inox duplo'])
  test('separa os dois assuntos', () => expect(agrupar(vs, 0.2)).toEqual([[0, 1], [2, 3]]))
  test('corte 1 separa tudo; corte 0 não junta quem não tem nada em comum', () => {
    expect(agrupar(vs, 1)).toHaveLength(4)
    expect(agrupar(vs, 0)).toHaveLength(2)
  })
  test('lista vazia', () => expect(agrupar([], 0.2)).toEqual([]))
})

describe('subnichos', () => {
  const dados = lista(
    an('Filtro de papel 02', 10), an('Filtro papel 03', 10), an('Filtros de papel natural', 10), an('Filtro papel branco', 10),
    an('Coador inox', 40, 5000), an('Coador de inox duplo', 35, 6000), an('Coador inox grande', 45, 7000),
  )
  const [a, b] = subnichos(dados, 0.1)
  test('procura é relativa à média da categoria e aponta o promissor', () => {
    expect(a).toMatchObject({ nome: 'Coador inox', vendas: 120, precoMediano: 6000, promissor: true })
    expect(a!.procura).toBeCloseTo(40 / (160 / 7), 9)
    expect(b).toMatchObject({ nome: 'Filtro papel', promissor: false })
  })
  test('nenhum anúncio se perde', () => expect(a!.anuncios.length + b!.anuncios.length).toBe(7))
  test('grupo com dono não é promissor', () => {
    const g = subnichos(lista(...dados.slice(0, 4), an('Coador inox', 900), an('Coador inox duplo', 5), an('Coador inox grande', 5)), 0.1)
    expect(g.every((x) => !x.promissor)).toBe(true)
  })
  test('sem vendas, sem divisão por zero', () => expect(subnichos(lista(an('Caneta', 0)), 0.2)[0]).toMatchObject({ procura: 0, domina: 0, nome: 'Sem termo próprio' }))
})
