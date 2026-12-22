export interface Lider { nome: string; /** pontos-base do faturamento do mês */ fatia: number }

/** Um mês fechado de uma categoria. Dinheiro em centavos; null é dado que não veio. */
export interface Mes {
  mes: string
  faturamento: number | null
  unidades: number | null
  vendedores: number | null
  /** Quartis do preço dos anúncios. */
  p25: number | null
  p50: number | null
  p75: number | null
  /** Mediana de avaliações dos anúncios líderes. */
  avaliacoes: number | null
  lideres: Lider[]
}

/** 0: nenhuma; 1: registro simples; 2: certificação. */
export type Exigencia = 0 | 1 | 2
export interface Categoria { id: number; nome: string; segmento: string; exigencia: Exigencia; historico: Mes[] }

export const EIXOS = ['tamanho', 'crescimento', 'abertura', 'preco', 'acesso', 'dispersao'] as const
export type Eixo = (typeof EIXOS)[number]
export type PorEixo<T> = Record<Eixo, T>
export const porEixo = <T>(f: (e: Eixo) => T) => Object.fromEntries(EIXOS.map((e) => [e, f(e)])) as PorEixo<T>
