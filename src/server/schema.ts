import { ultimoFechado } from '../core/meses.ts'
import { REFERENCIAS, type Criterio } from '../core/nota.ts'
import type { Db } from './db.ts'
import { gravarMes } from './repositorio.ts'
import { MODELOS, gerarAnuncios, gerarHistorico } from './semente.ts'

const DADO = (c: string) => `${c} INTEGER CHECK (${c} >= 0)`
const PB = (c: string) => `${c} INTEGER NOT NULL CHECK (${c} BETWEEN 0 AND 10000)`

export function criarTabelas(db: Db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categoria (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL,
      chave TEXT NOT NULL UNIQUE,
      segmento TEXT NOT NULL,
      exigencia INTEGER NOT NULL DEFAULT 0 CHECK (exigencia IN (0, 1, 2))
    );
    CREATE TABLE IF NOT EXISTS historico (
      id INTEGER PRIMARY KEY,
      categoria_id INTEGER NOT NULL REFERENCES categoria(id) ON DELETE CASCADE,
      mes TEXT NOT NULL CHECK (mes GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]'),
      ${['faturamento', 'unidades', 'vendedores', 'p25', 'p50', 'p75', 'avaliacoes'].map(DADO).join(', ')},
      UNIQUE (categoria_id, mes)
    );
    CREATE TABLE IF NOT EXISTS lider (
      historico_id INTEGER NOT NULL REFERENCES historico(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      fatia INTEGER NOT NULL CHECK (fatia BETWEEN 1 AND 10000),
      PRIMARY KEY (historico_id, nome)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS anuncio (
      id INTEGER PRIMARY KEY,
      categoria_id INTEGER NOT NULL REFERENCES categoria(id) ON DELETE CASCADE,
      titulo TEXT NOT NULL,
      preco INTEGER NOT NULL CHECK (preco > 0),
      vendas INTEGER NOT NULL CHECK (vendas >= 0)
    );
    CREATE INDEX IF NOT EXISTS anuncio_categoria ON anuncio (categoria_id);
    CREATE TABLE IF NOT EXISTS lente (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL,
      chave TEXT NOT NULL UNIQUE,
      criterio TEXT NOT NULL CHECK (json_valid(criterio)),
      ativa INTEGER NOT NULL DEFAULT 0 CHECK (ativa IN (0, 1))
    );
    CREATE UNIQUE INDEX IF NOT EXISTS lente_ativa ON lente (ativa) WHERE ativa = 1;
    CREATE TABLE IF NOT EXISTS favorito (
      categoria_id INTEGER PRIMARY KEY REFERENCES categoria(id) ON DELETE CASCADE,
      desde TEXT NOT NULL,
      anotacao TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS cenario (
      id INTEGER PRIMARY KEY,
      categoria_id INTEGER NOT NULL REFERENCES categoria(id) ON DELETE CASCADE,
      nome TEXT NOT NULL,
      preco INTEGER NOT NULL CHECK (preco > 0),
      custo INTEGER NOT NULL CHECK (custo >= 0),
      frete INTEGER NOT NULL CHECK (frete >= 0),
      fixo INTEGER NOT NULL CHECK (fixo >= 0),
      investimento INTEGER NOT NULL CHECK (investimento >= 0),
      ${['comissao', 'imposto', 'anuncios', 'fatia'].map(PB).join(', ')},
      rampa INTEGER NOT NULL CHECK (rampa BETWEEN 1 AND 12),
      tendencia INTEGER NOT NULL CHECK (tendencia IN (0, 1))
    );
    CREATE INDEX IF NOT EXISTS cenario_categoria ON cenario (categoria_id);`)
}

const LENTES: [string, Criterio][] = [
  ['Equilibrada', { pesos: { tamanho: 6, crescimento: 7, abertura: 7, preco: 4, acesso: 6, dispersao: 3 }, referencias: REFERENCIAS, rigor: 50 }],
  ['Pouco capital', { pesos: { tamanho: 2, crescimento: 5, abertura: 8, preco: 2, acesso: 10, dispersao: 4 }, referencias: REFERENCIAS, rigor: 50 }],
  ['Mercado grande', { pesos: { tamanho: 10, crescimento: 5, abertura: 4, preco: 6, acesso: 1, dispersao: 2 }, referencias: REFERENCIAS, rigor: 80 }],
]

/** Dados fictícios. Só entra com o banco vazio. */
export function semear(db: Db, agora = new Date()) {
  if (db.get('SELECT 1 FROM categoria LIMIT 1')) return
  const fim = ultimoFechado(agora)
  db.tx(() => {
    const ids = new Map<string, number>()
    MODELOS.forEach((mod, i) => {
      const { id } = db.run('INSERT INTO categoria (nome, chave, segmento, exigencia) VALUES (?, ?, ?, ?)', mod.nome, mod.nome.toLocaleLowerCase('pt-BR'), mod.segmento, mod.exigencia)
      ids.set(mod.nome, id)
      const serie = gerarHistorico(mod, i, fim)
      for (const m of serie) gravarMes(db, id, m)
      for (const a of gerarAnuncios(mod, i)) db.run('INSERT INTO anuncio (categoria_id, titulo, preco, vendas) VALUES (?, ?, ?, ?)', id, a.titulo, a.preco, a.vendas)
    })
    LENTES.forEach(([nome, c], i) => db.run('INSERT INTO lente (nome, chave, criterio, ativa) VALUES (?, ?, ?, ?)', nome, nome.toLocaleLowerCase('pt-BR'), JSON.stringify(c), i === 0 ? 1 : 0))
    const meses = db.all<{ mes: string }>('SELECT DISTINCT mes FROM historico ORDER BY mes DESC LIMIT 12').map((x) => x.mes)
    for (const [nome, atras, anotacao] of [
      ['Organizadores de oficina', 7, 'Pedir amostra do painel perfurado'],
      ['Luz de cultivo', 10, 'Conferir o registro do modelo com garra'],
      ['Garrafas esportivas', 9, 'Líder ganhando espaço'],
      ['Tapetes de ioga', 5, ''],
    ] as const) db.run('INSERT INTO favorito (categoria_id, desde, anotacao) VALUES (?, ?, ?)', ids.get(nome)!, meses[atras]!, anotacao)
    const cenario = (cat: string, nome: string, ...v: number[]) =>
      db.run(`INSERT INTO cenario (categoria_id, nome, preco, custo, frete, fixo, investimento, comissao, imposto, anuncios, fatia, rampa, tendencia)
        VALUES (?, ?, ${v.map(() => '?').join(', ')})`, ids.get(cat)!, nome, ...v)
    cenario('Organizadores de oficina', 'Painel importado', 11990, 4100, 1450, 350000, 3200000, 1400, 800, 700, 150, 5, 1)
    cenario('Organizadores de oficina', 'Só maleta', 6490, 2600, 990, 200000, 1500000, 1400, 800, 500, 100, 3, 0)
    cenario('Luz de cultivo', 'Garra com temporizador', 12990, 4900, 1290, 300000, 3000000, 1500, 800, 900, 250, 4, 1)
  })
}
