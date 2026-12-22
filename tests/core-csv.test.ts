import { describe, expect, test } from 'vitest'
import { COLUNAS, exportar, interpretar, lerAnuncios, lerCsv } from '../src/core/csv.ts'
import { categoria, serie } from './apoio.ts'

const cab = COLUNAS.join(';')
const ler = (...l: string[]) => interpretar([cab, ...l].join('\n'), '2026-06')
const erro = (l: string) => ler(l).erros.map((e) => e.erro).join()

describe('lerCsv', () => {
  test('aspas, quebra de linha dentro do campo, BOM e CRLF', () => {
    expect(lerCsv('\uFEFFa;"b;""c"""\r\n"x\ny";z\r\n\r\n1;2')).toEqual([
      { linha: 1, campos: ['a', 'b;"c"'] }, { linha: 2, campos: ['x\ny', 'z'] }, { linha: 5, campos: ['1', '2'] },
    ])
  })
})

describe('interpretar', () => {
  test('linha completa, com milhar e percentual', () => {
    const r = ler('Papel;Papelaria;1;2026-01;125.300,50;4177;58;18;29,9;45;210;Um 14 | Dois 22,5%')
    expect(r.erros).toEqual([])
    expect(r.linhas[0]).toMatchObject({ categoria: 'Papel', exigencia: 1, dados: { faturamento: 12_530_050, unidades: 4177, p50: 2990, lideres: [{ nome: 'Dois', fatia: 2250 }, { nome: 'Um', fatia: 1400 }] } })
  })
  test('célula vazia é dado ausente, não zero', () => expect(ler('Papel;P;0;2026-01;;0;;;;;;').linhas[0]!.dados).toMatchObject({ faturamento: null, unidades: 0, lideres: [] }))
  test.each([
    ['Papel;P;0;2026-07;1;1;1;1;1;1;1;', 'ainda não fechou'],
    ['Papel;P;0;2026-7;1;1;1;1;1;1;1;', 'mes inválido'],
    ['Papel;P;3;2026-01;1;1;1;1;1;1;1;', 'exigencia'],
    ['Papel;P;0;2026-01;1.5;1;1;1;1;1;1;', 'faturamento inválido'],
    ['Papel;P;0;2026-01;1;1,5;1;1;1;1;1;', 'unidades inválido'],
    ['Papel;P;0;2026-01;1;1;1;9;5;10;1;', 'fora de ordem'],
    ['Papel;P;0;2026-01;1;1;9;1;1;1;1;A 60 | B 50', 'mais de 100%'],
    ['Papel;P;0;2026-01;1;1;1;1;1;1;1;A 20 | B 10', 'mais líderes que vendedores'],
    ['Papel;P;0;2026-01;1;1;9;1;1;1;1;A 20 | A 10', 'líder repetido'],
    ['Papel;P;0;2026-01;1;1;9;1;1;1;1;A vinte', 'líder inválido'],
    ['=SOMA(A1);P;0;2026-01;1;1;1;1;1;1;1;', 'não pode começar'],
    [';P;0;2026-01;1;1;1;1;1;1;1;', 'categoria em branco'],
  ])('%s', (linha, parte) => expect(erro(linha)).toContain(parte))
  test('mês repetido e cadastro divergente apontam a linha', () => {
    const r = ler('Papel;P;0;2026-01;;;;;;;;', 'PAPEL;P;0;2026-01;;;;;;;;', 'Papel;Q;0;2026-02;;;;;;;;')
    expect(r.erros.map((e) => e.linha)).toEqual([3, 4])
  })
  test('colunas em outra ordem servem; faltando, não', () => {
    expect(interpretar([[...COLUNAS].reverse().join(';'), 'A 10;1;3;2;1;5;1;100;2026-01;0;P;Papel'].join('\n'), '2026-06').linhas).toHaveLength(1)
    expect(interpretar('categoria;mes\nA;2026-01', '2026-06').erros[0]!.erro).toContain('Faltam as colunas')
    expect(interpretar('', '2026-06').erros).toHaveLength(1)
    expect(ler().erros).toHaveLength(1)
  })
  test('exportar e importar devolve os mesmos dados', () => {
    const c = categoria(serie(3, (i) => (i === 1 ? { faturamento: null, lideres: [] } : {})), { nome: 'Com; "aspas"' })
    const r = interpretar(exportar([c]), '2026-06')
    expect(r.erros).toEqual([])
    expect(r.linhas.map((l) => l.dados)).toEqual(c.historico)
    expect(r.linhas[0]!.categoria).toBe(c.nome)
  })
})

test('anúncios colados com ponto e vírgula ou tabulação', () => {
  expect(lerAnuncios('Caneta azul;R$ 12,90;340\n\nCaneta preta\t9\t1.200')).toEqual({ erros: [], anuncios: [{ titulo: 'Caneta azul', preco: 1290, vendas: 340 }, { titulo: 'Caneta preta', preco: 900, vendas: 1200 }] })
  expect(lerAnuncios('Caneta;0;1\nCaneta;1;x\nCaneta;1\nab;1;1').erros.map((e) => e.linha)).toEqual([1, 2, 3, 4])
})
