import { useMemo, useState } from 'react'
import { lugarEntreLideres, projetarMercado, simular, type Plano } from '../../core/entrada.ts'
import type { Categoria } from '../../core/tipos.ts'
import { api, useDados } from '../kit/api.ts'
import { dinheiro, numero, pct } from '../kit/formato.ts'
import { Linhas } from '../kit/graficos.tsx'
import { Botao, Campo, Cartao, Dialogo, Numeros, Selo, Tabela, Vazio, tentar } from '../kit/ui.tsx'
import { mesCurto, resumido, useMercado } from '../mercado.tsx'
import { Numero } from '../pecas.tsx'

type Cenario = Plano & { id: number; nome: string }
const CAMPOS: { k: Exclude<keyof Plano, 'tendencia'>; rotulo: string; tipo: 'reais' | 'pct' | 'meses' }[] = [
  { k: 'preco', rotulo: 'Preço', tipo: 'reais' }, { k: 'custo', rotulo: 'Custo do produto', tipo: 'reais' },
  { k: 'frete', rotulo: 'Frete por venda', tipo: 'reais' }, { k: 'comissao', rotulo: 'Comissão', tipo: 'pct' },
  { k: 'imposto', rotulo: 'Imposto', tipo: 'pct' }, { k: 'anuncios', rotulo: 'Publicidade', tipo: 'pct' },
  { k: 'fixo', rotulo: 'Fixo por mês', tipo: 'reais' }, { k: 'investimento', rotulo: 'Investimento', tipo: 'reais' },
  { k: 'fatia', rotulo: 'Fatia do mercado', tipo: 'pct' }, { k: 'rampa', rotulo: 'Meses até a fatia', tipo: 'meses' },
]

function inicial(c: Categoria): Plano {
  const preco = c.historico.at(-1)?.p50 ?? c.historico.findLast((m) => m.p50 !== null)?.p50 ?? 5000
  return { preco, custo: Math.round(preco * 0.38), frete: Math.round(preco * 0.1), comissao: 1400, imposto: 800, anuncios: 600, fixo: 300_000, investimento: 2_000_000, fatia: 200, rampa: 4, tendencia: true }
}

export function Entrada({ c }: { c: Categoria }) {
  const { mes } = useMercado()
  const cenarios = useDados<Cenario[]>(`/api/categorias/${c.id}/cenarios`)
  const [editado, setEditado] = useState<Plano | null>(null)
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [salvando, setSalvando] = useState<string | null>(null)
  const guardado = cenarios.dados?.find((x) => x.id === escolhido) ?? (escolhido === null ? cenarios.dados?.[0] : undefined)
  const p = editado ?? guardado ?? inicial(c)
  const mercado = useMemo(() => projetarMercado(c, mes, p.tendencia), [c, mes, p.tendencia])
  if (cenarios.carregando) return <div className="carregando" />
  if (!mercado) return <Cartao><Vazio>Precisa de 6 meses de unidades vendidas no último ano</Vazio></Cartao>

  const s = simular(p, mercado)
  const u = c.historico.at(-1)
  const lugar = lugarEntreLideres(p.fatia, u?.lideres ?? [])
  const media = u?.vendedores ? 10_000 / u.vendedores : null
  const mudar = (k: keyof Plano, v: number | boolean) => setEditado({ ...p, [k]: v })
  const precos = [0.9, 1, 1.1].map((f) => Math.round(p.preco * f))
  const fatias = [0.5, 1, 1.5, 2].map((f) => Math.min(10_000, Math.round(p.fatia * f)))
  const custos = [
    { rotulo: 'Produto', v: p.custo }, { rotulo: 'Frete', v: p.frete }, { rotulo: 'Comissão', v: s.porUnidade.comissao },
    { rotulo: 'Imposto', v: s.porUnidade.imposto }, { rotulo: 'Publicidade', v: s.porUnidade.anuncios },
  ]
  const faixa = u?.p25 != null && u.p75 !== null ? (p.preco < u.p25 ? 'entre os 25% mais baratos' : p.preco > u.p75 ? 'entre os 25% mais caros' : 'no miolo da categoria') : null

  return (
    <div className="entrada">
      <Cartao titulo="Plano" acao={<Botao pequeno onClick={() => setSalvando(guardado && !editado ? `${guardado.nome} 2` : 'Novo cenário')}>Salvar</Botao>}>
        {!!cenarios.dados?.length && <div className="cenarios">{cenarios.dados.map((x) => (
          <span key={x.id} data-ativo={(!editado && guardado?.id === x.id) || undefined}><button type="button" onClick={() => { setEscolhido(x.id); setEditado(null) }}>{x.nome}</button>
            <button type="button" aria-label={`Excluir ${x.nome}`} onClick={async () => { if (await tentar(() => api(`/api/cenarios/${x.id}`, 'DELETE'), 'Cenário excluído')) { if (guardado?.id === x.id) { setEditado(null); setEscolhido(null) } await cenarios.recarregar() } }}>×</button></span>
        ))}</div>}
        <div className="plano">
          {CAMPOS.map((f) => <Campo key={f.k} rotulo={f.rotulo}>{(id) => <Numero id={id} valor={p[f.k]} aoMudar={(v) => mudar(f.k, v)}
            {...(f.tipo === 'reais' ? { escala: 100, casas: 2, antes: 'R$', min: f.k === 'preco' ? 1 : 0 } : f.tipo === 'pct' ? { escala: 100, casas: 2, depois: '%', max: 10_000 } : { min: 1, max: 12 })} />}</Campo>)}
        </div>
        <label className="linha-flex"><input type="checkbox" checked={p.tendencia} onChange={(e) => mudar('tendencia', e.target.checked)} />Seguir a tendência do mercado</label>
      </Cartao>
      <div className="lado">
        <Numeros itens={[
          { rotulo: 'Resultado em 12 meses', valor: <span className={s.resultado < 0 ? 'tom-ruim' : 'tom-bom'}>{resumido(s.resultado)}</span>, nota: `receita de ${resumido(s.receita)}` },
          { rotulo: 'Retorno', valor: s.retorno === null ? s.resultado > 0 ? 'após 1 ano' : 'não paga' : `${s.retorno}º mês`, nota: `caixa de até ${resumido(s.caixaMaximo)}` },
          { rotulo: 'Fatia que empata', valor: s.equilibrio === null ? 'nenhuma' : pct(s.equilibrio / 10_000, 2), nota: s.porUnidade.sobra <= 0 ? 'cada venda dá prejuízo' : 'cobre o fixo, no mês médio', tom: s.equilibrio === null ? 'ruim' : 'neutro' },
          { rotulo: 'Sua fatia', valor: media ? `${(p.fatia / media).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}× a média` : pct(p.fatia / 10_000), nota: lugar ? `seria o ${lugar}º colocado` : 'abaixo dos líderes' },
        ]} />
        <Cartao titulo="Dinheiro acumulado"><Linhas altura={200} rotulos={['início', ...s.meses.map((m) => mesCurto(m.mes))]} formato={resumido} series={[{ nome: 'Acumulado', valores: [-p.investimento, ...s.meses.map((m) => m.acumulado)] }, { nome: 'Resultado do mês', tracejada: true, valores: [null, ...s.meses.map((m) => m.resultado)] }]} /></Cartao>
        <div className="grade duas-iguais">
          <Cartao titulo="Cada venda" acao={faixa && <span className="mudo">{faixa}</span>}>
            <div className="fatias" role="img" aria-label="Divisão do preço">{[...custos, { rotulo: 'Sobra', v: Math.max(0, s.porUnidade.sobra) }].map((x) => <i key={x.rotulo} title={`${x.rotulo} ${dinheiro(x.v)}`} style={{ flexGrow: x.v }} />)}</div>
            <dl className="lista">{custos.map((x) => <div key={x.rotulo}><dt>{x.rotulo}</dt><dd>{dinheiro(x.v)}</dd></div>)}<div className="total"><dt>Sobra</dt><dd className={s.porUnidade.sobra < 0 ? 'tom-ruim' : 'tom-bom'}>{dinheiro(s.porUnidade.sobra)}</dd></div></dl>
          </Cartao>
          <Cartao titulo="E se" acao={<span className="mudo">resultado em 12 meses</span>}>
            <div className="rolagem"><table className="e-se"><thead><tr><th>Fatia</th>{precos.map((x) => <th key={x} className="num">{dinheiro(x)}</th>)}</tr></thead>
              <tbody>{fatias.map((f, i) => <tr key={i}><td>{pct(f / 10_000, 2)}</td>{precos.map((x, j) => { const r = simular({ ...p, preco: x, fatia: f }, mercado).resultado; return <td key={j} className={`num ${r < 0 ? 'tom-ruim' : ''} ${f === p.fatia && x === p.preco ? 'aqui' : ''}`}>{resumido(r)}</td> })}</tr>)}</tbody></table></div>
          </Cartao>
        </div>
        <Cartao titulo="Mês a mês" acao={<Selo>{numero(s.meses.reduce((t, m) => t + m.unidades, 0))} unidades</Selo>}>
          <Tabela linhas={s.meses} chave={(m) => m.mes} colunas={[
            { titulo: 'Mês', ver: (m) => mesCurto(m.mes) }, { titulo: 'Mercado', num: true, ver: (m) => numero(m.mercado) }, { titulo: 'Suas vendas', num: true, ver: (m) => numero(m.unidades) },
            { titulo: 'Receita', num: true, ver: (m) => dinheiro(m.receita) }, { titulo: 'Resultado', num: true, ver: (m) => <span className={m.resultado < 0 ? 'tom-ruim' : ''}>{dinheiro(m.resultado)}</span> },
          ]} />
        </Cartao>
      </div>
      {salvando !== null && <Dialogo titulo="Salvar cenário" aoFechar={() => setSalvando(null)} pe={<><Botao onClick={() => setSalvando(null)}>Cancelar</Botao><Botao tipo="primario" disabled={!salvando.trim()} onClick={async () => {
        const { preco, custo, frete, comissao, imposto, anuncios, fixo, investimento, fatia, rampa, tendencia } = p
        let id = 0
        if (await tentar(async () => { id = (await api<{ id: number }>(`/api/categorias/${c.id}/cenarios`, 'POST', { nome: salvando, preco, custo, frete, comissao, imposto, anuncios, fixo, investimento, fatia, rampa, tendencia })).id }, 'Cenário salvo')) {
          await cenarios.recarregar(); setEscolhido(id); setEditado(null); setSalvando(null)
        }
      }}>Salvar</Botao></>}><Campo rotulo="Nome">{(id) => <input id={id} maxLength={40} value={salvando} onChange={(e) => setSalvando(e.target.value)} />}</Campo></Dialogo>}
    </div>
  )
}
