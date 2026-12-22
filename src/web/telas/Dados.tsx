import { useState } from 'react'
import { COLUNAS } from '../../core/csv.ts'
import { janela } from '../../core/meses.ts'
import type { Categoria, Mes } from '../../core/tipos.ts'
import { api } from '../kit/api.ts'
import { numero } from '../kit/formato.ts'
import { Botao, Campo, Cartao, Dialogo, Tabela, Topo, Vazio, avisar, tentar } from '../kit/ui.tsx'
import { baixar, mesCurto, useMercado } from '../mercado.tsx'

const CAMPOS = ['faturamento', 'unidades', 'vendedores', 'p25', 'p50', 'p75', 'avaliacoes'] as const
const NOMES: Record<(typeof CAMPOS)[number], string> = { faturamento: 'faturamento', unidades: 'unidades', vendedores: 'vendedores', p25: 'preço p25', p50: 'preço p50', p75: 'preço p75', avaliacoes: 'avaliações' }
const faltando = (m: Mes | undefined) => (m ? [...CAMPOS.filter((c) => m[c] === null).map((c) => NOMES[c]), ...(m.lideres.length ? [] : ['líderes'])] : ['o mês inteiro'])

export function Dados() {
  const { categorias, mes } = useMercado()
  const [importar, setImportar] = useState(false)
  const [excluir, setExcluir] = useState<Categoria | null>(null)
  const { recarregar } = useMercado()
  const meses = janela(mes, 24)
  return <>
    <Topo titulo="Dados" sub={`${categorias.length} categorias, ${numero(categorias.reduce((s, c) => s + c.historico.length, 0))} meses de histórico`}>
      <Botao onClick={() => void tentar(async () => baixar('radar-nichos.csv', (await api<{ csv: string }>('/api/exportar')).csv))}>Exportar CSV</Botao>
      <Botao tipo="primario" onClick={() => setImportar(true)}>Importar CSV</Botao>
    </Topo>
    <Cartao titulo="Cobertura" acao={<span className="legenda"><span><i className="c-cheio" />Completo</span><span><i className="c-parte" />Parcial</span><span><i className="c-nada" />Sem dado</span></span>}>
      {!categorias.length ? <Vazio>Nenhuma categoria</Vazio> : <div className="rolagem"><table className="cobertura">
        <thead><tr><th>Categoria</th>{meses.filter((_, i) => i % 3 === 2).map((m) => <th key={m} colSpan={3}>{mesCurto(m)}</th>)}<th /></tr></thead>
        <tbody>{categorias.map((c) => { const por = new Map(c.historico.map((m) => [m.mes, m])); return (
          <tr key={c.id}><td><a href={`#/categoria/${c.id}`}>{c.nome}</a></td>
            {meses.map((m) => { const f = faltando(por.get(m)); return <td key={m}><i className={!f.length ? 'c-cheio' : por.has(m) ? 'c-parte' : 'c-nada'} title={`${mesCurto(m)}: ${f.length ? `falta ${f.join(', ')}` : 'completo'}`} /></td> })}
            <td><Botao pequeno tipo="fantasma" aria-label={`Excluir ${c.nome}`} onClick={() => setExcluir(c)}>×</Botao></td></tr>) })}</tbody></table></div>}
    </Cartao>
    {importar && <Importar aoFechar={() => setImportar(false)} />}
    {excluir && <Dialogo titulo={`Excluir “${excluir.nome}”?`} aoFechar={() => setExcluir(null)} pe={<><Botao onClick={() => setExcluir(null)}>Cancelar</Botao><Botao tipo="perigo" onClick={async () => {
      if (await tentar(() => api(`/api/categorias/${excluir.id}`, 'DELETE'), 'Categoria excluída')) { setExcluir(null); await recarregar() }
    }}>Excluir</Botao></>}><p>Vão junto o histórico, os anúncios e os cenários.</p></Dialogo>}
  </>
}

interface Resumo { novas: string[]; incluidos: number; atualizados: number; erros: { linha: number; erro: string }[]; totalErros: number }
const MODELO = `${COLUNAS.join(';')}\nPapel de carta;Papelaria;0;2026-01;125.300,00;4177;58;18,00;29,90;45,00;210;Loja Um 22,5 | Loja Dois 14`

function Importar(p: { aoFechar: () => void }) {
  const { recarregar } = useMercado()
  const [csv, setCsv] = useState('')
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const trocar = (t: string) => { setCsv(t); setResumo(null) }
  const enviar = (conferir: boolean) => tentar(async () => {
    const r = await api<Resumo>('/api/importar', 'POST', { csv, conferir })
    if (conferir) { setResumo(r); return }
    await recarregar()
    const n = r.incluidos + r.atualizados
    avisar(`${numero(n)} ${n === 1 ? 'mês gravado' : 'meses gravados'}`)
    p.aoFechar()
  })
  return (
    <Dialogo largo titulo="Importar CSV" aoFechar={p.aoFechar} pe={<><Botao tipo="fantasma" onClick={() => baixar('modelo.csv', MODELO)}>Baixar modelo</Botao><span className="cresce" />
      {resumo && !resumo.totalErros ? <Botao tipo="primario" onClick={() => void enviar(false)}>Gravar</Botao> : <Botao tipo="primario" disabled={!csv.trim()} onClick={() => void enviar(true)}>Conferir</Botao>}</>}>
      <input type="file" accept=".csv,text/csv" aria-label="Arquivo" onChange={async (e) => { const f = e.target.files?.[0]; if (f) trocar(await f.text()) }} />
      <Campo rotulo="Conteúdo" dica="Célula vazia conta como dado que falta. Mês repetido é regravado.">{(id) => <textarea id={id} className="mono" rows={7} wrap="off" value={csv} onChange={(e) => trocar(e.target.value)} />}</Campo>
      {resumo && <div role="status"><p>Meses novos: {numero(resumo.incluidos)}, regravados: {numero(resumo.atualizados)}{resumo.novas.length ? `, categorias novas: ${resumo.novas.join(', ')}` : ''}</p>
        {resumo.totalErros > 0 && <><p className="tom-ruim">{resumo.totalErros} {resumo.totalErros === 1 ? 'problema' : 'problemas'}. Nada é gravado até corrigir.</p><Tabela linhas={resumo.erros} chave={(e) => `${e.linha}${e.erro}`} colunas={[{ titulo: 'Linha', num: true, ver: (e) => e.linha, largura: '70px' }, { titulo: 'Problema', ver: (e) => e.erro }]} /></>}</div>}
    </Dialogo>
  )
}
