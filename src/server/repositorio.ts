import type { Criterio } from '../core/nota.ts'
import type { Categoria, Lider, Mes } from '../core/tipos.ts'
import type { Db } from './db.ts'

const CAMPOS = ['faturamento', 'unidades', 'vendedores', 'p25', 'p50', 'p75', 'avaliacoes'] as const

/** Regrava o mês inteiro: célula vazia numa importação apaga o valor antigo. Devolve se o mês já existia. */
export function gravarMes(db: Db, categoriaId: number, m: Mes): boolean {
  const existia = db.run('DELETE FROM historico WHERE categoria_id = ? AND mes = ?', categoriaId, m.mes).mudou > 0
  const { id } = db.run(`INSERT INTO historico (categoria_id, mes, ${CAMPOS.join(', ')}) VALUES (?, ?, ${CAMPOS.map(() => '?').join(', ')})`,
    categoriaId, m.mes, ...CAMPOS.map((c) => m[c]))
  for (const l of m.lideres) db.run('INSERT INTO lider (historico_id, nome, fatia) VALUES (?, ?, ?)', id, l.nome, l.fatia)
  return existia
}

export function carregarCategorias(db: Db): Categoria[] {
  const lideres = new Map<number, Lider[]>()
  for (const l of db.all<Lider & { historico_id: number }>('SELECT historico_id, nome, fatia FROM lider ORDER BY historico_id, fatia DESC, nome')) {
    const lista = lideres.get(l.historico_id) ?? []
    lista.push({ nome: l.nome, fatia: l.fatia })
    lideres.set(l.historico_id, lista)
  }
  const historicos = new Map<number, Mes[]>()
  for (const { id, categoria_id, ...m } of db.all<Omit<Mes, 'lideres'> & { id: number; categoria_id: number }>(
    `SELECT id, categoria_id, mes, ${CAMPOS.join(', ')} FROM historico ORDER BY categoria_id, mes`)) {
    const lista = historicos.get(categoria_id) ?? []
    lista.push({ ...m, lideres: lideres.get(id) ?? [] })
    historicos.set(categoria_id, lista)
  }
  return db.all<Omit<Categoria, 'historico'>>('SELECT id, nome, segmento, exigencia FROM categoria ORDER BY segmento, nome')
    .map((c) => ({ ...c, historico: historicos.get(c.id) ?? [] }))
}

export interface Lente { id: number; nome: string; ativa: boolean; criterio: Criterio }
export const carregarLentes = (db: Db): Lente[] =>
  db.all<{ id: number; nome: string; ativa: number; criterio: string }>('SELECT id, nome, ativa, criterio FROM lente ORDER BY id')
    .map((l) => ({ ...l, ativa: l.ativa === 1, criterio: JSON.parse(l.criterio) as Criterio }))

export interface Favorito { categoriaId: number; desde: string; anotacao: string }
export const carregarFavoritos = (db: Db) => db.all<Favorito>('SELECT categoria_id AS categoriaId, desde, anotacao FROM favorito ORDER BY desde, categoria_id')
export const mesAtual = (db: Db) => db.get<{ mes: string | null }>('SELECT MAX(mes) AS mes FROM historico')?.mes ?? null
