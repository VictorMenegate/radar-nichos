import { mesValido } from './meses.ts'
import type { Categoria, Exigencia, Lider, Mes } from './tipos.ts'

export const COLUNAS = ['categoria', 'segmento', 'exigencia', 'mes', 'faturamento', 'unidades', 'vendedores', 'p25', 'p50', 'p75', 'avaliacoes', 'lideres'] as const
export interface LinhaImportada { categoria: string; segmento: string; exigencia: Exigencia; dados: Mes }
export interface ErroDeLinha { linha: number; erro: string }

/** CSV com ponto e vírgula e aspas duplas. Guarda a linha do arquivo em que cada registro começa. */
export function lerCsv(texto: string): { linha: number; campos: string[] }[] {
  const saida: { linha: number; campos: string[] }[] = []
  let campos: string[] = []
  let campo = ''
  let aspas = false
  let linha = 1
  let inicio = 1
  const fechar = () => {
    campos.push(campo)
    if (campos.some((c) => c.trim())) saida.push({ linha: inicio, campos: campos.map((c) => c.trim()) })
    campos = []
    campo = ''
  }
  const t = texto.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!
    if (c === '\n') linha++
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++ } else if (c === '"') aspas = false
      else campo += c
    } else if (c === '"' && !campo.trim()) { aspas = true; campo = '' } else if (c === ';') { campos.push(campo); campo = '' } else if (c === '\n') { fechar(); inicio = linha } else campo += c
  }
  fechar()
  return saida
}

/** "1.234,56" ou "1234,56". undefined: não é número. */
function decimal(t: string): number | undefined {
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) return undefined
  return Number(t.replaceAll('.', '').replace(',', '.'))
}

export function interpretar(texto: string, ultimoMes: string): { linhas: LinhaImportada[]; erros: ErroDeLinha[] } {
  const [cabecalho, ...registros] = lerCsv(texto)
  if (!cabecalho) return { linhas: [], erros: [{ linha: 1, erro: 'Arquivo vazio' }] }
  const nomes = cabecalho.campos.map((c) => c.toLowerCase())
  const faltam = COLUNAS.filter((c) => !nomes.includes(c))
  if (faltam.length) return { linhas: [], erros: [{ linha: 1, erro: `Faltam as colunas ${faltam.join(', ')}` }] }
  const linhas: LinhaImportada[] = []
  const erros: ErroDeLinha[] = []
  const vistos = new Set<string>()
  const segmentos = new Map<string, string>()
  for (const { linha, campos } of registros) {
    const problemas: string[] = []
    const ler = (c: (typeof COLUNAS)[number]) => campos[nomes.indexOf(c)] ?? ''
    const num = (c: (typeof COLUNAS)[number], escala: number): number | null => {
      const t = ler(c)
      if (!t) return null
      const v = decimal(t)
      if (v === undefined || (escala === 1 && !Number.isInteger(v))) { problemas.push(`${c} inválido: ${t}`); return null }
      return Math.round(v * escala)
    }
    const texto = (c: 'categoria' | 'segmento') => {
      const t = ler(c)
      if (!t) problemas.push(`${c} em branco`)
      else if (t.length > 60) problemas.push(`${c} com mais de 60 letras`)
      // Uma planilha executaria o texto como fórmula quando o arquivo fosse exportado.
      else if (/^[=+\-@]/.test(t)) problemas.push(`${c} não pode começar com ${t[0]}`)
      return t
    }
    const categoria = texto('categoria')
    const segmento = texto('segmento')
    const mes = ler('mes')
    if (!mesValido(mes)) problemas.push(`mes inválido: ${mes || 'em branco'}`)
    else if (mes > ultimoMes) problemas.push(`${mes} ainda não fechou`)
    const exigencia = ler('exigencia') || '0'
    if (!/^[012]$/.test(exigencia)) problemas.push('exigencia deve ser 0, 1 ou 2')

    const lideres: Lider[] = ler('lideres').split('|').map((l) => l.trim()).filter(Boolean).flatMap((l) => {
      const m = /^(.*\S)\s+([\d.,]+)%?$/.exec(l)
      const f = m && decimal(m[2]!)
      if (!m || f === undefined || !f || f > 100 || /^[=+\-@]/.test(l)) { problemas.push(`líder inválido: ${l}`); return [] }
      return [{ nome: m[1]!, fatia: Math.round(f * 100) }]
    }).sort((a, b) => b.fatia - a.fatia)
    if (lideres.length > 10) problemas.push('no máximo 10 líderes')
    if (new Set(lideres.map((l) => l.nome)).size !== lideres.length) problemas.push('líder repetido')
    if (lideres.reduce((s, l) => s + l.fatia, 0) > 10_000) problemas.push('líderes somam mais de 100%')

    const dados: Mes = {
      mes, faturamento: num('faturamento', 100), unidades: num('unidades', 1), vendedores: num('vendedores', 1),
      p25: num('p25', 100), p50: num('p50', 100), p75: num('p75', 100), avaliacoes: num('avaliacoes', 1), lideres,
    }
    const q = [dados.p25, dados.p50, dados.p75].filter((v) => v !== null)
    if (q.some((v, i) => i > 0 && v < q[i - 1]!)) problemas.push('p25, p50 e p75 fora de ordem')
    if (dados.vendedores !== null && dados.vendedores < lideres.length) problemas.push('mais líderes que vendedores')

    const nome = categoria.toLocaleLowerCase('pt-BR')
    if (vistos.has(`${nome}\n${mes}`)) problemas.push(`${categoria} em ${mes} repetido no arquivo`)
    vistos.add(`${nome}\n${mes}`)
    const cadastro = `${segmento}\n${exigencia}`
    if ((segmentos.get(nome) ?? cadastro) !== cadastro) problemas.push(`${categoria} com segmento ou exigência diferente em outra linha`)
    else segmentos.set(nome, cadastro)

    if (problemas.length) erros.push(...problemas.map((erro) => ({ linha, erro })))
    else linhas.push({ categoria, segmento, exigencia: Number(exigencia) as Exigencia, dados })
  }
  if (!registros.length) erros.push({ linha: 1, erro: 'Nenhuma linha de dados' })
  return { linhas, erros }
}

const escrever = (v: string) => (/[;"\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v)
const emReais = (c: number | null) => (c === null ? '' : (c / 100).toFixed(2).replace('.', ','))

export function exportar(categorias: Categoria[]): string {
  const linhas = categorias.flatMap((c) => c.historico.map((m) => [
    c.nome, c.segmento, String(c.exigencia), m.mes, emReais(m.faturamento), String(m.unidades ?? ''), String(m.vendedores ?? ''),
    emReais(m.p25), emReais(m.p50), emReais(m.p75), String(m.avaliacoes ?? ''), m.lideres.map((l) => `${l.nome} ${emReais(l.fatia)}`).join(' | '),
  ].map(escrever).join(';')))
  return [COLUNAS.join(';'), ...linhas].join('\n')
}

/** Cada linha "título;preço;vendas", ou separada por tabulação, como sai de uma planilha. */
export function lerAnuncios(texto: string): { anuncios: { titulo: string; preco: number; vendas: number }[]; erros: ErroDeLinha[] } {
  const anuncios: { titulo: string; preco: number; vendas: number }[] = []
  const erros: ErroDeLinha[] = []
  texto.split(/\r?\n/).forEach((bruta, i) => {
    if (!bruta.trim()) return
    const partes = bruta.split(/[;\t]/).map((p) => p.trim())
    const [titulo = '', preco = '', vendas = ''] = partes
    const p = decimal(preco.replace(/^R\$\s*/, ''))
    const v = decimal(vendas)
    if (partes.length !== 3) erros.push({ linha: i + 1, erro: 'use título;preço;vendas' })
    else if (titulo.length < 3 || titulo.length > 200) erros.push({ linha: i + 1, erro: 'título precisa ter de 3 a 200 letras' })
    else if (!p) erros.push({ linha: i + 1, erro: `preço inválido: ${preco}` })
    else if (v === undefined || !Number.isInteger(v)) erros.push({ linha: i + 1, erro: `vendas inválidas: ${vendas}` })
    else anuncios.push({ titulo, preco: Math.round(p * 100), vendas: v })
  })
  return { anuncios, erros }
}
