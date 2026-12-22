import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { janela } from '../core/meses.ts'
import { medir, trajetorias } from '../core/movimento.ts'
import { classificar, firmeza, type Criterio, type Medido, type Posicao } from '../core/nota.ts'
import type { Categoria, Eixo } from '../core/tipos.ts'
import { api, useDados } from './kit/api.ts'
import { dinheiro, numero, pct } from './kit/formato.ts'
import { Estado, tentar } from './kit/ui.tsx'

export interface Lente { id: number; nome: string; ativa: boolean; criterio: Criterio }
export interface Favorito { categoriaId: number; desde: string; anotacao: string }
interface Resposta { mes: string | null; categorias: Categoria[]; lentes: Lente[]; favoritos: Favorito[] }

interface Mercado extends Omit<Resposta, 'mes'> {
  mes: string
  lente: Lente
  criterio: Criterio
  alterado: boolean
  mudar: (c: Criterio | null) => void
  medidos: Medido[]
  ranking: Posicao[]
  firmes: Map<number, { melhor: number; pior: number }>
  recarregar: () => Promise<void>
}
const Contexto = createContext<Mercado | null>(null)
export const useMercado = () => useContext(Contexto)!

/** A nota é recalculada aqui a cada toque nos pesos, com o mesmo core que a API usa. */
export function ComMercado(p: { children: ReactNode }) {
  const r = useDados<Resposta>('/api/mercado')
  return <Estado {...r}>{r.dados && <Pronto r={r.dados} recarregar={r.recarregar}>{p.children}</Pronto>}</Estado>
}
function Pronto({ r, recarregar, children }: { r: Resposta; recarregar: () => Promise<void>; children: ReactNode }) {
  const [rascunho, setRascunho] = useState<{ lente: number; criterio: Criterio } | null>(null)
  const lente = r.lentes.find((l) => l.ativa)!
  const criterio = rascunho?.lente === lente.id ? rascunho.criterio : lente.criterio
  const mes = r.mes ?? '2000-01'
  const medidos = useMemo(() => medir(r.categorias, mes), [r.categorias, mes])
  const ranking = useMemo(() => classificar(medidos, criterio), [medidos, criterio])
  const firmes = useMemo(() => firmeza(medidos, criterio), [medidos, criterio])
  return (
    <Contexto value={{
      ...r, mes, lente, criterio, medidos, ranking, firmes, recarregar,
      alterado: JSON.stringify(criterio) !== JSON.stringify(lente.criterio),
      mudar: (c) => setRascunho(c && { lente: lente.id, criterio: c }),
    }}>{children}</Contexto>
  )
}

export function useTrajetorias(meses: number) {
  const { categorias, criterio, mes } = useMercado()
  const lista = useMemo(() => janela(mes, meses), [mes, meses])
  const medidos = useMemo(() => lista.map((m) => medir(categorias, m)), [categorias, lista])
  return { meses: lista, linhas: useMemo(() => trajetorias(medidos, criterio), [medidos, criterio]) }
}

export async function favoritar(m: Pick<Mercado, 'favoritos' | 'recarregar'>, id: number) {
  const tem = m.favoritos.some((f) => f.categoriaId === id)
  if (await tentar(() => api(`/api/favoritos/${id}`, tem ? 'DELETE' : 'PUT', tem ? undefined : {}))) await m.recarregar()
}

const compacto = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumSignificantDigits: 3 })
export const resumido = (centavos: number) => compacto.format(centavos / 100)
export const sinal = (v: number, f: (n: number) => string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${f(Math.abs(v))}`
export const decimos = (d: number) => (d / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const mesCurto = (mes: string) => `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(mes.slice(5)) - 1]}/${mes.slice(2, 4)}`

export function valorDoEixo(e: Eixo, v: number | null): string {
  if (v === null) return 'sem dado'
  if (e === 'tamanho') return resumido(v)
  if (e === 'crescimento') return sinal(v, (n) => pct(n, 0))
  if (e === 'preco') return dinheiro(Math.round(v))
  if (e === 'dispersao') return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}×`
  return `${e === 'abertura' ? 'HHI' : 'barreira'} ${numero(v)}`
}

export function baixar(nome: string, texto: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${texto}`], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: nome })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
