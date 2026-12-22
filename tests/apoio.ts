import { janela } from '../src/core/meses.ts'
import { REFERENCIAS, type Criterio } from '../src/core/nota.ts'
import { porEixo, type Categoria, type Mes } from '../src/core/tipos.ts'

export const FIM = '2026-06'
export const mesCheio = (mes: string, extra: Partial<Mes> = {}): Mes => ({
  mes, faturamento: 100_000_00, unidades: 1000, vendedores: 50, p25: 8000, p50: 10000, p75: 13000, avaliacoes: 100,
  lideres: [{ nome: 'A', fatia: 2000 }, { nome: 'B', fatia: 1000 }], ...extra,
})
export const serie = (n: number, f: (i: number, mes: string) => Partial<Mes> = () => ({}), fim = FIM) => janela(fim, n).map((m, i) => mesCheio(m, f(i, m)))
export const categoria = (historico: Mes[], extra: Partial<Categoria> = {}): Categoria => ({ id: 1, nome: 'Teste', segmento: 'Geral', exigencia: 0, historico, ...extra })
export const criterio = (extra: Partial<Criterio> = {}): Criterio => ({ pesos: porEixo(() => 5), referencias: REFERENCIAS, rigor: 50, ...extra })
