import { useDeferredValue, useMemo, useState } from 'react'
import { subnichos, type Anuncio, type Subnicho } from '../../core/texto.ts'
import type { Categoria } from '../../core/tipos.ts'
import { api, useDados } from '../kit/api.ts'
import { dinheiro, numero, pct } from '../kit/formato.ts'
import { Botao, Campo, Cartao, Dialogo, Estado, Selo, Tabela, Vazio, tentar } from '../kit/ui.tsx'
import { resumido } from '../mercado.tsx'

const vezes = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}×`

export function Subnichos({ c }: { c: Categoria }) {
  const r = useDados<Anuncio[]>(`/api/categorias/${c.id}/anuncios`)
  const [corte, setCorte] = useState(20)
  const [aberto, setAberto] = useState<Subnicho | null>(null)
  const [colar, setColar] = useState(false)
  const adiado = useDeferredValue(corte)
  const grupos = useMemo(() => subnichos(r.dados ?? [], adiado / 100), [r.dados, adiado])
  const total = grupos.reduce((s, g) => s + g.faturamento, 0)
  const maior = Math.max(2, ...grupos.map((g) => g.procura))
  return <>
    <Cartao className="barra-sub">
      <label className="corte"><span>Semelhança mínima</span><input type="range" min="5" max="70" value={corte} onChange={(e) => setCorte(Number(e.target.value))} /><b>{corte}%</b></label>
      <span className="mudo">{r.dados?.length ?? 0} anúncios em {grupos.length} {grupos.length === 1 ? 'grupo' : 'grupos'}</span>
      <Botao onClick={() => setColar(true)}>Colar anúncios</Botao>
    </Cartao>
    <Estado {...r}>
      {!grupos.length && <Cartao><Vazio>Nenhum anúncio nesta categoria</Vazio></Cartao>}
      <div className="grupos">{grupos.map((g) => (
        <button type="button" key={g.anuncios[0]!.id} className="grupo" data-promissor={g.promissor || undefined} onClick={() => setAberto(g)}>
          <header><h3>{g.nome}</h3>{g.promissor && <Selo tom="bom">Vale olhar</Selo>}</header>
          <div className="procura"><span>Procura por anúncio</span><b>{vezes(g.procura)}</b>
            <div><i style={{ width: `${(g.procura / maior) * 100}%` }} /><em style={{ left: `${100 / maior}%` }} title="Média da categoria" /></div></div>
          <dl><div><dt>Anúncios</dt><dd>{g.anuncios.length}</dd></div><div><dt>Preço</dt><dd>{dinheiro(g.precoMediano)}</dd></div><div><dt>Fatia da receita</dt><dd>{total ? pct(g.faturamento / total, 0) : '0%'}</dd></div><div><dt>Maior anúncio</dt><dd>{pct(g.domina, 0)}</dd></div></dl>
          <p>{g.anuncios[0]!.titulo}</p>
        </button>
      ))}</div>
    </Estado>
    {aberto && <Dialogo largo titulo={aberto.nome} aoFechar={() => setAberto(null)}>
      <p className="mudo">{numero(aberto.vendas)} vendas e {resumido(aberto.faturamento)} no mês</p>
      <Tabela linhas={aberto.anuncios} chave={(a) => a.id} colunas={[{ titulo: 'Anúncio', ver: (a) => a.titulo }, { titulo: 'Preço', num: true, ver: (a) => dinheiro(a.preco) }, { titulo: 'Vendas', num: true, ver: (a) => numero(a.vendas) }]} />
    </Dialogo>}
    {colar && <Colar c={c} aoFechar={() => setColar(false)} aoSalvar={r.recarregar} />}
  </>
}

function Colar(p: { c: Categoria; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  const [texto, setTexto] = useState('')
  const [trocar, setTrocar] = useState(false)
  return (
    <Dialogo titulo="Colar anúncios" aoFechar={p.aoFechar} pe={<><Botao onClick={p.aoFechar}>Cancelar</Botao><Botao tipo="primario" disabled={!texto.trim()} onClick={async () => {
      if (await tentar(() => api(`/api/categorias/${p.c.id}/anuncios`, 'POST', { texto, trocar }), 'Anúncios gravados')) { await p.aoSalvar(); p.aoFechar() }
    }}>Gravar</Botao></>}>
      <Campo rotulo="Um por linha" dica="título;preço;vendas no mês">{(id) => <textarea id={id} rows={8} value={texto} placeholder="Caneta gel azul 0,5 mm;12,90;340" onChange={(e) => setTexto(e.target.value)} />}</Campo>
      <label className="linha-flex"><input type="checkbox" checked={trocar} onChange={(e) => setTrocar(e.target.checked)} />Trocar os anúncios atuais</label>
    </Dialogo>
  )
}
