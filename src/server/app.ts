import { Hono } from 'hono'
import { z } from 'zod'
import { exportar, interpretar, lerAnuncios } from '../core/csv.ts'
import { mesValido, ultimoFechado } from '../core/meses.ts'
import { medir } from '../core/movimento.ts'
import { classificar, LOGARITMICO } from '../core/nota.ts'
import { EIXOS, type Eixo } from '../core/tipos.ts'
import type { Anuncio } from '../core/texto.ts'
import type { Db } from './db.ts'
import { ErroDeRegra, tratarErros } from './erros.ts'
import { carregarCategorias, carregarFavoritos, carregarLentes, gravarMes, mesAtual } from './repositorio.ts'

const eixos = <T extends z.ZodType>(t: T) => z.object(Object.fromEntries(EIXOS.map((e) => [e, t])) as Record<Eixo, T>)
const Referencia = z.object({ zero: z.number().min(-1e12).max(1e12), cem: z.number().min(-1e12).max(1e12) })
const LenteEntrada = z.object({
  nome: z.string().trim().min(1, 'informe o nome').max(40),
  criterio: z.object({ pesos: eixos(z.number().min(0).max(10)), referencias: eixos(Referencia), rigor: z.number().min(0).max(100) })
    .refine((c) => EIXOS.some((e) => c.pesos[e] > 0), 'Dê peso a pelo menos um eixo')
    .refine((c) => EIXOS.every((e) => c.referencias[e].zero !== c.referencias[e].cem), 'Os valores de 0 e de 100 pontos precisam ser diferentes')
    .refine((c) => [...LOGARITMICO].every((e) => c.referencias[e].zero > 0 && c.referencias[e].cem > 0), 'Tamanho e preço precisam de referências acima de zero'),
})
const reais = z.number().int().min(0).max(1e11)
const pb = z.number().int().min(0).max(10_000)
const CenarioEntrada = z.object({
  nome: z.string().trim().min(1, 'informe o nome').max(40), preco: reais.min(1), custo: reais, frete: reais, fixo: reais, investimento: reais,
  comissao: pb, imposto: pb, anuncios: pb, fatia: pb, rampa: z.number().int().min(1).max(12), tendencia: z.boolean(),
})
const COLUNAS_CENARIO = ['nome', 'preco', 'custo', 'frete', 'fixo', 'investimento', 'comissao', 'imposto', 'anuncios', 'fatia', 'rampa', 'tendencia'] as const
const MAX_ANUNCIOS = 300
const chaveDe = (nome: string) => nome.toLocaleLowerCase('pt-BR')

export function createApp(db: Db, agora: () => Date = () => new Date()) {
  const app = new Hono()
  tratarErros(app)
  const idDe = (texto: string) => z.coerce.number().int().positive().parse(texto)
  const categoria = (texto: string) => {
    const c = db.get<{ id: number; nome: string }>('SELECT id, nome FROM categoria WHERE id = ?', idDe(texto))
    if (!c) throw new ErroDeRegra('Categoria não encontrada', 404)
    return c
  }
  const lente = (texto: string) => {
    const l = carregarLentes(db).find((x) => x.id === idDe(texto))
    if (!l) throw new ErroDeRegra('Lente não encontrada', 404)
    return l
  }
  const nomeLivre = (nome: string, id = 0) => {
    if (db.get('SELECT 1 FROM lente WHERE chave = ? AND id <> ?', chaveDe(nome), id)) throw new ErroDeRegra(`Já existe a lente “${nome}”`, 409)
  }
  const ativar = (id: number) => {
    db.run('UPDATE lente SET ativa = 0 WHERE ativa = 1')
    db.run('UPDATE lente SET ativa = 1 WHERE id = ?', id)
  }

  app.get('/api/mercado', (c) => c.json({ mes: mesAtual(db), categorias: carregarCategorias(db), lentes: carregarLentes(db), favoritos: carregarFavoritos(db) }))

  app.get('/api/ranking', (c) => {
    const q = z.object({ lente: z.string().optional(), mes: z.string().refine(mesValido, 'use AAAA-MM').optional() }).parse(c.req.query())
    const l = q.lente ? lente(q.lente) : carregarLentes(db).find((x) => x.ativa)!
    const mes = q.mes ?? mesAtual(db)
    return c.json({ mes, lente: l.nome, posicoes: mes ? classificar(medir(carregarCategorias(db), mes), l.criterio) : [] })
  })

  app.post('/api/lentes', async (c) => {
    const e = LenteEntrada.parse(await c.req.json())
    nomeLivre(e.nome)
    const id = db.tx(() => {
      const r = db.run('INSERT INTO lente (nome, chave, criterio) VALUES (?, ?, ?)', e.nome, chaveDe(e.nome), JSON.stringify(e.criterio))
      ativar(r.id)
      return r.id
    })
    return c.json({ id }, 201)
  })
  app.put('/api/lentes/:id', async (c) => {
    const l = lente(c.req.param('id'))
    const e = LenteEntrada.parse(await c.req.json())
    nomeLivre(e.nome, l.id)
    db.run('UPDATE lente SET nome = ?, chave = ?, criterio = ? WHERE id = ?', e.nome, chaveDe(e.nome), JSON.stringify(e.criterio), l.id)
    return c.json({ id: l.id })
  })
  app.post('/api/lentes/:id/ativar', (c) => {
    const l = lente(c.req.param('id'))
    db.tx(() => ativar(l.id))
    return c.json({ id: l.id })
  })
  app.delete('/api/lentes/:id', (c) => {
    const l = lente(c.req.param('id'))
    const outra = carregarLentes(db).find((x) => x.id !== l.id)
    if (!outra) throw new ErroDeRegra('Esta é a única lente', 409)
    db.tx(() => {
      db.run('DELETE FROM lente WHERE id = ?', l.id)
      if (l.ativa) ativar(outra.id)
    })
    return c.body(null, 204)
  })

  app.put('/api/favoritos/:id', async (c) => {
    const cat = categoria(c.req.param('id'))
    const { anotacao } = z.object({ anotacao: z.string().trim().max(200).default('') }).parse(await c.req.json())
    // Editar a anotação não pode mudar o mês a partir do qual se acompanha.
    db.run(`INSERT INTO favorito (categoria_id, desde, anotacao) VALUES (?, ?, ?)
      ON CONFLICT (categoria_id) DO UPDATE SET anotacao = excluded.anotacao`, cat.id, mesAtual(db) ?? ultimoFechado(agora()), anotacao)
    return c.json({ categoriaId: cat.id })
  })
  app.delete('/api/favoritos/:id', (c) => {
    if (!db.run('DELETE FROM favorito WHERE categoria_id = ?', categoria(c.req.param('id')).id).mudou) throw new ErroDeRegra('Não está nos favoritos', 404)
    return c.body(null, 204)
  })

  app.get('/api/categorias/:id/anuncios', (c) =>
    c.json(db.all<Anuncio>('SELECT id, titulo, preco, vendas FROM anuncio WHERE categoria_id = ? ORDER BY id', categoria(c.req.param('id')).id)))
  app.post('/api/categorias/:id/anuncios', async (c) => {
    const cat = categoria(c.req.param('id'))
    const e = z.object({ texto: z.string().max(200_000), trocar: z.boolean() }).parse(await c.req.json())
    const { anuncios, erros } = lerAnuncios(e.texto)
    if (erros.length) throw new ErroDeRegra(erros.slice(0, 3).map((x) => `Linha ${x.linha}: ${x.erro}`).join('. '))
    if (!anuncios.length) throw new ErroDeRegra('Cole pelo menos um anúncio')
    const total = db.tx(() => {
      if (e.trocar) db.run('DELETE FROM anuncio WHERE categoria_id = ?', cat.id)
      for (const a of anuncios) db.run('INSERT INTO anuncio (categoria_id, titulo, preco, vendas) VALUES (?, ?, ?, ?)', cat.id, a.titulo, a.preco, a.vendas)
      const { n } = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM anuncio WHERE categoria_id = ?', cat.id)!
      if (n > MAX_ANUNCIOS) throw new ErroDeRegra(`O limite é de ${MAX_ANUNCIOS} anúncios por categoria`)
      return n
    })
    return c.json({ total }, 201)
  })

  app.get('/api/categorias/:id/cenarios', (c) =>
    c.json(db.all<{ tendencia: number }>(`SELECT id, ${COLUNAS_CENARIO.join(', ')} FROM cenario WHERE categoria_id = ? ORDER BY id`, categoria(c.req.param('id')).id)
      .map((x) => ({ ...x, tendencia: x.tendencia === 1 }))))
  app.post('/api/categorias/:id/cenarios', async (c) => {
    const cat = categoria(c.req.param('id'))
    const e = CenarioEntrada.parse(await c.req.json())
    const { id } = db.run(`INSERT INTO cenario (categoria_id, ${COLUNAS_CENARIO.join(', ')}) VALUES (?, ${COLUNAS_CENARIO.map(() => '?').join(', ')})`,
      cat.id, ...COLUNAS_CENARIO.map((k) => (typeof e[k] === 'boolean' ? Number(e[k]) : (e[k] as string | number))))
    return c.json({ id }, 201)
  })
  app.delete('/api/cenarios/:id', (c) => {
    if (!db.run('DELETE FROM cenario WHERE id = ?', idDe(c.req.param('id'))).mudou) throw new ErroDeRegra('Cenário não encontrado', 404)
    return c.body(null, 204)
  })

  app.get('/api/exportar', (c) => c.json({ csv: exportar(carregarCategorias(db)) }))
  /** Tudo ou nada. Com `conferir`, só diz o que aconteceria. */
  app.post('/api/importar', async (c) => {
    const e = z.object({ csv: z.string().max(5_000_000), conferir: z.boolean() }).parse(await c.req.json())
    const { linhas, erros } = interpretar(e.csv, ultimoFechado(agora()))
    const ids = new Map(db.all<{ id: number; chave: string }>('SELECT id, chave FROM categoria').map((x) => [x.chave, x.id]))
    const novas = [...new Map(linhas.filter((l) => !ids.has(chaveDe(l.categoria))).map((l) => [chaveDe(l.categoria), l.categoria])).values()]
    const meses = new Set(db.all<{ chave: string; mes: string }>('SELECT c.chave, h.mes FROM historico h JOIN categoria c ON c.id = h.categoria_id').map((x) => `${x.chave}\n${x.mes}`))
    const atualizados = linhas.filter((l) => meses.has(`${chaveDe(l.categoria)}\n${l.dados.mes}`)).length
    const resumo = { novas, incluidos: linhas.length - atualizados, atualizados, erros: erros.slice(0, 50), totalErros: erros.length }
    if (e.conferir) return c.json(resumo)
    if (erros.length) throw new ErroDeRegra(`Linha ${erros[0]!.linha}: ${erros[0]!.erro}`)
    db.tx(() => {
      for (const l of linhas) {
        const chave = chaveDe(l.categoria)
        const id = ids.get(chave)
        if (id) db.run('UPDATE categoria SET segmento = ?, exigencia = ? WHERE id = ?', l.segmento, l.exigencia, id)
        else ids.set(chave, db.run('INSERT INTO categoria (nome, chave, segmento, exigencia) VALUES (?, ?, ?, ?)', l.categoria, chave, l.segmento, l.exigencia).id)
        gravarMes(db, ids.get(chave)!, l.dados)
      }
    })
    return c.json(resumo)
  })
  app.delete('/api/categorias/:id', (c) => {
    db.run('DELETE FROM categoria WHERE id = ?', categoria(c.req.param('id')).id)
    return c.body(null, 204)
  })
  return app
}
