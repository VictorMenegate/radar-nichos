import { useState } from 'react'
import { MEDE, NOME_EIXO } from '../../core/indicadores.ts'
import { REFERENCIAS, type Criterio } from '../../core/nota.ts'
import { EIXOS, type Eixo } from '../../core/tipos.ts'
import { api } from '../kit/api.ts'
import { ir } from '../kit/rota.ts'
import { Botao, Campo, Cartao, Dialogo, Tabela, Topo, Vazio, tentar } from '../kit/ui.tsx'
import { baixar, decimos, mesCurto, useMercado, valorDoEixo } from '../mercado.tsx'
import { Estrela, Numero, PorQue } from '../pecas.tsx'
import { Mapa } from './Mapa.tsx'

export function Radar() {
  const m = useMercado()
  const [modo, setModo] = useState<'radar' | 'plano'>('radar')
  const [escolhida, setEscolhida] = useState<number | null>(null)
  const [aberto, setAberto] = useState<'salvar' | 'referencias' | 'excluir' | null>(null)
  if (!m.categorias.length) return <><Topo titulo="Radar" /><Cartao><Vazio>Sem categorias. <a href="#/dados">Importar dados</a></Vazio></Cartao></>
  const atual = m.ranking.find((r) => r.id === escolhida) ?? m.ranking[0]!
  const total = EIXOS.reduce((s, e) => s + m.criterio.pesos[e], 0)
  const peso = (e: Eixo, v: number) => m.mudar({ ...m.criterio, pesos: { ...m.criterio.pesos, [e]: v } })
  const trocar = async (id: number) => { if (await tentar(() => api(`/api/lentes/${id}/ativar`, 'POST'))) { m.mudar(null); await m.recarregar() } }
  const exportar = () => baixar(`ranking-${m.mes}.csv`, ['posicao;categoria;segmento;nota;cobertura', ...m.ranking.map((r) =>
    [r.posicao ?? '', r.nome, m.categorias.find((c) => c.id === r.id)!.segmento, decimos(r.decimos.total), Math.round(r.cobertura * 100)].join(';'))].join('\n'))

  return <>
    <Topo titulo="Radar" sub={`${m.categorias.length} categorias até ${mesCurto(m.mes)}`}>
      <select aria-label="Lente" value={m.lente.id} onChange={(e) => void trocar(Number(e.target.value))}>{m.lentes.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select>
      <div className="alterna" role="group" aria-label="Visualização">
        {(['radar', 'plano'] as const).map((x) => <button type="button" key={x} aria-pressed={modo === x} onClick={() => setModo(x)}>{x === 'radar' ? 'Radar' : 'Plano'}</button>)}
      </div>
    </Topo>
    <div className="painel">
      <Cartao className="cartao-mapa"><Mapa modo={modo} escolhida={atual.id} aoEscolher={setEscolhida} /></Cartao>
      <div className="lado">
        <Cartao titulo="Pesos" acao={<Botao tipo="fantasma" pequeno onClick={() => setAberto('referencias')}>Referências</Botao>}>
          <div className="pesos">
            {EIXOS.map((e) => (
              <label key={e} title={MEDE[e]}><span>{NOME_EIXO[e]}</span>
                <input type="range" min="0" max="10" step="0.5" value={m.criterio.pesos[e]} onChange={(ev) => peso(e, Number(ev.target.value))} />
                <b>{total ? Math.round((m.criterio.pesos[e] / total) * 100) : 0}%</b></label>
            ))}
            <label className="rigor" title="0: ignora o dado que falta. 100: conta como zero."><span>Rigor com falhas</span>
              <input type="range" min="0" max="100" step="5" value={m.criterio.rigor} onChange={(ev) => m.mudar({ ...m.criterio, rigor: Number(ev.target.value) })} />
              <b>{m.criterio.rigor}</b></label>
          </div>
          <div className="pesos-pe">
            {!total && <span className="tom-ruim">Dê peso a um eixo</span>}
            <Botao pequeno tipo="fantasma" disabled={!m.alterado} onClick={() => m.mudar(null)}>Desfazer</Botao>
            <Botao pequeno tipo={m.alterado ? 'primario' : 'comum'} disabled={!total} onClick={() => setAberto('salvar')}>Salvar lente</Botao>
          </div>
        </Cartao>
        <Cartao titulo={<a href={`#/categoria/${atual.id}`}>{atual.posicao && `${atual.posicao}º `}{atual.nome}</a>} acao={<Estrela id={atual.id} nome={atual.nome} />}><PorQue p={atual} /></Cartao>
      </div>
    </div>
    <Cartao titulo="Classificação" acao={<Botao pequeno onClick={exportar}>Exportar</Botao>}>
      <Tabela linhas={m.ranking} chave={(r) => r.id} aoAbrir={(r) => ir(`/categoria/${r.id}`)} colunas={[
        { titulo: '', ver: (r) => <span className="posicao">{r.posicao ?? '?'}</span>, largura: '44px' },
        { titulo: 'Categoria', ver: (r) => <>{r.nome}<small>{m.categorias.find((c) => c.id === r.id)?.segmento}</small></> },
        { titulo: 'Nota', num: true, ver: (r) => <b>{decimos(r.decimos.total)}</b> },
        ...EIXOS.map((e, i) => ({ titulo: NOME_EIXO[e], num: true, ver: (r: (typeof m.ranking)[number]) => {
          const x = r.parcelas[i]!
          return <span className="celula" title={x.pontos === null ? undefined : `${Math.round(x.pontos)} pontos`}>{x.valor === null ? <span className="tom-aviso">sem dado</span> : valorDoEixo(e, x.valor)}<i><i style={{ width: `${x.pontos ?? 0}%` }} /></i></span>
        } })),
        { titulo: '', ver: (r) => <Estrela id={r.id} nome={r.nome} />, largura: '50px' },
      ]} />
    </Cartao>
    {aberto === 'salvar' && <Salvar aoFechar={() => setAberto(null)} aoExcluir={() => setAberto('excluir')} />}
    {aberto === 'referencias' && <Referencias aoFechar={() => setAberto(null)} />}
    {aberto === 'excluir' && (
      <Dialogo titulo={`Excluir “${m.lente.nome}”?`} aoFechar={() => setAberto(null)} pe={<><Botao onClick={() => setAberto(null)}>Cancelar</Botao><Botao tipo="perigo" onClick={async () => {
        if (await tentar(() => api(`/api/lentes/${m.lente.id}`, 'DELETE'), 'Lente excluída')) { setAberto(null); m.mudar(null); await m.recarregar() }
      }}>Excluir</Botao></>}><p>Os pesos e as referências dela se perdem.</p></Dialogo>
    )}
  </>
}

function Salvar(p: { aoFechar: () => void; aoExcluir: () => void }) {
  const m = useMercado()
  const [nome, setNome] = useState(m.lente.nome)
  const salvar = async (nova: boolean) => {
    if (await tentar(() => api(nova ? '/api/lentes' : `/api/lentes/${m.lente.id}`, nova ? 'POST' : 'PUT', { nome, criterio: m.criterio }), 'Lente salva')) { await m.recarregar(); m.mudar(null); p.aoFechar() }
  }
  return (
    <Dialogo titulo="Salvar lente" aoFechar={p.aoFechar} pe={<>
      {m.lentes.length > 1 && <Botao tipo="perigo" onClick={p.aoExcluir}>Excluir</Botao>}<span className="cresce" />
      <Botao onClick={() => void salvar(true)} disabled={!nome.trim() || nome.trim() === m.lente.nome}>Salvar como nova</Botao>
      <Botao tipo="primario" onClick={() => void salvar(false)} disabled={!nome.trim()}>Atualizar</Botao></>}>
      <Campo rotulo="Nome">{(id) => <input id={id} value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} />}</Campo>
    </Dialogo>
  )
}

const FORMA: Record<Eixo, { escala: number; casas: number; antes?: string; depois?: string }> = {
  tamanho: { escala: 100, casas: 0, antes: 'R$' }, crescimento: { escala: 0.01, casas: 1, depois: '%' }, abertura: { escala: 1, casas: 0 },
  preco: { escala: 100, casas: 2, antes: 'R$' }, acesso: { escala: 1, casas: 0 }, dispersao: { escala: 1, casas: 2, depois: '×' },
}
function Referencias(p: { aoFechar: () => void }) {
  const m = useMercado()
  const [refs, setRefs] = useState<Criterio['referencias']>(m.criterio.referencias)
  const invalida = EIXOS.some((e) => refs[e].zero === refs[e].cem)
  // Percentual é guardado como fração; o campo trabalha em pontos inteiros de base.
  const campo = (e: Eixo, k: 'zero' | 'cem') => {
    const f = FORMA[e]
    const fracao = e === 'crescimento'
    return <Numero rotulo={`${NOME_EIXO[e]}, ${k === 'zero' ? 0 : 100} pontos`} antes={f.antes} depois={f.depois} casas={f.casas}
      escala={fracao ? 100 : f.escala} min={fracao ? -100_000 : e === 'tamanho' || e === 'preco' ? 1 : 0} max={1e12}
      valor={fracao ? Math.round(refs[e][k] * 10_000) : refs[e][k]}
      aoMudar={(v) => setRefs((r) => ({ ...r, [e]: { ...r[e], [k]: fracao ? v / 10_000 : v } }))} />
  }
  return (
    <Dialogo largo titulo="Referências" aoFechar={p.aoFechar} pe={<><Botao tipo="fantasma" onClick={() => setRefs(REFERENCIAS)}>Restaurar padrão</Botao><span className="cresce" />
      <Botao onClick={p.aoFechar}>Cancelar</Botao><Botao tipo="primario" disabled={invalida} onClick={() => { m.mudar({ ...m.criterio, referencias: refs }); p.aoFechar() }}>Aplicar</Botao></>}>
      <div className="rolagem"><table className="referencias"><thead><tr><th>Eixo</th><th>0 pontos</th><th>100 pontos</th></tr></thead>
        <tbody>{EIXOS.map((e) => <tr key={e}><td>{NOME_EIXO[e]}<small>{MEDE[e]}</small></td><td>{campo(e, 'zero')}</td><td>{campo(e, 'cem')}</td></tr>)}</tbody></table></div>
      {invalida && <p className="tom-ruim">Os dois valores de um eixo precisam ser diferentes.</p>}
    </Dialogo>
  )
}
