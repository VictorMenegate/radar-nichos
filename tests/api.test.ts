import { beforeEach, describe, expect, test } from 'vitest'
import { COLUNAS } from '../src/core/csv.ts'
import { createApp } from '../src/server/app.ts'
import { abrirNode } from '../src/server/db-node.ts'
import type { Db } from '../src/server/db.ts'
import { criarTabelas, semear } from '../src/server/schema.ts'

const AGORA = new Date(2026, 6, 15)
let db: Db
let app: ReturnType<typeof createApp>
beforeEach(() => {
  db = abrirNode()
  criarTabelas(db)
  semear(db, AGORA)
  app = createApp(db, () => AGORA)
})
async function chamar(metodo: string, url: string, corpo?: unknown): Promise<{ status: number; dados: any }> {
  const r = await app.request(url, { method: metodo, ...(corpo === undefined ? {} : { body: JSON.stringify(corpo), headers: { 'content-type': 'application/json' } }) })
  return { status: r.status, dados: r.status === 204 ? null : await r.json() }
}
const mercado = async () => (await chamar('GET', '/api/mercado')).dados

test('semente: termina no último mês fechado, não duplica e é igual em outro banco', async () => {
  const m = await mercado()
  expect(m.mes).toBe('2026-06')
  expect(m.categorias).toHaveLength(25)
  semear(db, AGORA)
  const outro = abrirNode()
  criarTabelas(outro)
  semear(outro, AGORA)
  expect(await (await createApp(outro).request('/api/mercado')).json()).toEqual(m)
  expect(await mercado()).toEqual(m)
})

describe('ranking', () => {
  test('usa a lente ativa ou a pedida, e o mês pedido', async () => {
    const { dados } = await chamar('GET', '/api/ranking')
    expect(dados).toMatchObject({ mes: '2026-06', lente: 'Equilibrada' })
    expect(dados.posicoes[0].posicao).toBe(1)
    const [, , grande] = (await mercado()).lentes
    expect((await chamar('GET', `/api/ranking?lente=${grande.id}&mes=2026-01`)).dados).toMatchObject({ mes: '2026-01', lente: 'Mercado grande' })
  })
  test('erros', async () => {
    expect((await chamar('GET', '/api/ranking?lente=99')).status).toBe(404)
    expect((await chamar('GET', '/api/ranking?mes=2026')).status).toBe(400)
  })
})

describe('lentes', () => {
  test('nova vira ativa; excluir passa a vez', async () => {
    const { criterio } = (await mercado()).lentes[0]
    const { status, dados } = await chamar('POST', '/api/lentes', { nome: 'Minha', criterio })
    expect(status).toBe(201)
    expect((await mercado()).lentes.filter((l: { ativa: boolean }) => l.ativa).map((l: { nome: string }) => l.nome)).toEqual(['Minha'])
    expect((await chamar('DELETE', `/api/lentes/${dados.id}`)).status).toBe(204)
    expect((await mercado()).lentes[0].ativa).toBe(true)
  })
  test('nome repetido, sem peso, referência inválida', async () => {
    const { criterio } = (await mercado()).lentes[0]
    expect((await chamar('POST', '/api/lentes', { nome: 'EQUILIBRADA', criterio })).status).toBe(409)
    const zerados = Object.fromEntries(Object.keys(criterio.pesos).map((k) => [k, 0]))
    expect((await chamar('POST', '/api/lentes', { nome: 'X', criterio: { ...criterio, pesos: zerados } })).status).toBe(400)
    expect((await chamar('POST', '/api/lentes', { nome: 'X', criterio: { ...criterio, referencias: { ...criterio.referencias, preco: { zero: 0, cem: 10 } } } })).status).toBe(400)
    expect((await chamar('PUT', '/api/lentes/2', { nome: 'Equilibrada', criterio })).status).toBe(409)
    expect((await chamar('PUT', '/api/lentes/1', { nome: 'Equilibrada', criterio: { ...criterio, rigor: 90 } })).status).toBe(200)
    expect((await mercado()).lentes[0].criterio.rigor).toBe(90)
  })
  test('a última não sai', async () => {
    await chamar('DELETE', '/api/lentes/2')
    await chamar('DELETE', '/api/lentes/3')
    expect((await chamar('DELETE', '/api/lentes/1')).status).toBe(409)
  })
})

test('favorito: anotar não muda o mês de início', async () => {
  const antes = (await mercado()).favoritos[0]
  await chamar('PUT', `/api/favoritos/${antes.categoriaId}`, { anotacao: ' nova ' })
  expect((await mercado()).favoritos[0]).toEqual({ ...antes, anotacao: 'nova' })
  expect((await chamar('DELETE', `/api/favoritos/${antes.categoriaId}`)).status).toBe(204)
  expect((await chamar('DELETE', `/api/favoritos/${antes.categoriaId}`)).status).toBe(404)
  expect((await chamar('PUT', '/api/favoritos/999', {})).status).toBe(404)
})

describe('anúncios', () => {
  test('soma, troca e recusa a colagem inteira quando uma linha está errada', async () => {
    const url = '/api/categorias/1/anuncios'
    const n = (await chamar('GET', url)).dados.length
    expect((await chamar('POST', url, { texto: 'Caneta azul;10;5', trocar: false })).dados.total).toBe(n + 1)
    expect((await chamar('POST', url, { texto: 'Caneta azul;10;5\nerrada', trocar: true })).status).toBe(422)
    expect((await chamar('GET', url)).dados).toHaveLength(n + 1)
    expect((await chamar('POST', url, { texto: 'Caneta azul;10;5', trocar: true })).dados.total).toBe(1)
  })
  test('passar do limite desfaz tudo', async () => {
    const texto = Array.from({ length: 301 }, (_, i) => `Caneta ${i};10;5`).join('\n')
    expect((await chamar('POST', '/api/categorias/1/anuncios', { texto, trocar: true })).status).toBe(422)
    expect((await chamar('GET', '/api/categorias/1/anuncios')).dados.length).toBeGreaterThan(10)
  })
})

test('cenários: grava, devolve igual, valida e exclui', async () => {
  const c = { nome: 'Teste', preco: 10000, custo: 4000, frete: 1000, fixo: 0, investimento: 0, comissao: 1500, imposto: 500, anuncios: 0, fatia: 100, rampa: 3, tendencia: true }
  const { dados: { id } } = await chamar('POST', '/api/categorias/1/cenarios', c)
  expect((await chamar('GET', '/api/categorias/1/cenarios')).dados).toEqual([{ ...c, id }])
  expect((await chamar('POST', '/api/categorias/1/cenarios', { ...c, fatia: 10_001 })).status).toBe(400)
  expect((await chamar('POST', '/api/categorias/1/cenarios', { ...c, preco: 10.5 })).status).toBe(400)
  expect((await chamar('DELETE', `/api/cenarios/${id}`)).status).toBe(204)
  expect((await chamar('DELETE', `/api/cenarios/${id}`)).status).toBe(404)
})

describe('importar', () => {
  const csv = (...l: string[]) => [COLUNAS.join(';'), ...l].join('\n')
  const nova = 'Papel de carta;Papelaria;0;2026-05;1000;10;5;80;100;120;30;Um 20 | Dois 10'
  test('conferir não grava; gravar cria a categoria e regrava o mês', async () => {
    const texto = csv(nova, 'planners;Papelaria;0;2026-06;;;;;;;;')
    expect((await chamar('POST', '/api/importar', { csv: texto, conferir: true })).dados).toMatchObject({ novas: ['Papel de carta'], incluidos: 1, atualizados: 1, totalErros: 0 })
    expect((await mercado()).categorias).toHaveLength(25)
    expect((await chamar('POST', '/api/importar', { csv: texto, conferir: false })).status).toBe(200)
    const m = await mercado()
    expect(m.categorias).toHaveLength(26)
    expect(m.categorias.find((c: { nome: string }) => c.nome === 'Planners').historico.at(-1)).toMatchObject({ mes: '2026-06', faturamento: null, lideres: [] })
  })
  test('um erro impede tudo', async () => {
    const r = await chamar('POST', '/api/importar', { csv: csv(nova, 'Outra;P;0;2026-07;1;1;1;1;1;1;1;'), conferir: false })
    expect(r).toMatchObject({ status: 422, dados: { erro: 'Linha 3: 2026-07 ainda não fechou' } })
    expect((await mercado()).categorias).toHaveLength(25)
  })
  test('o que sai em exportar volta sem mudar nada', async () => {
    const antes = await mercado()
    const { dados } = await chamar('GET', '/api/exportar')
    expect((await chamar('POST', '/api/importar', { csv: dados.csv, conferir: false })).dados).toMatchObject({ incluidos: 0, novas: [] })
    expect(await mercado()).toEqual(antes)
  })
})

test('excluir categoria leva o que depende dela', async () => {
  const id = (await mercado()).favoritos[0].categoriaId
  expect((await chamar('DELETE', `/api/categorias/${id}`)).status).toBe(204)
  for (const t of ['historico', 'anuncio', 'cenario', 'favorito']) expect(db.get(`SELECT 1 FROM ${t} WHERE categoria_id = ?`, id)).toBeUndefined()
  expect((await chamar('GET', `/api/categorias/${id}/anuncios`)).status).toBe(404)
})

test('JSON quebrado e rota inexistente', async () => {
  expect((await app.request('/api/lentes', { method: 'POST', body: '{' })).status).toBe(400)
  expect((await chamar('GET', '/api/nada')).status).toBe(404)
})
