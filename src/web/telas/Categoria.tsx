import { barreira, crescimento, hhi, sazonalidade } from '../../core/indicadores.ts'
import { mesDoAno, somarMeses, janela } from '../../core/meses.ts'
import type { Categoria as Cat } from '../../core/tipos.ts'
import { Linhas } from '../kit/graficos.tsx'
import { dinheiro, numero, pct } from '../kit/formato.ts'
import { ir, useRota } from '../kit/rota.ts'
import { Abas, Botao, Cartao, Numeros, Selo, Topo, Vazio } from '../kit/ui.tsx'
import { decimos, mesCurto, resumido, sinal, useMercado } from '../mercado.tsx'
import { Estrela, PorQue } from '../pecas.tsx'
import { Entrada } from './Entrada.tsx'
import { Subnichos } from './Subnichos.tsx'

const EXIGENCIA = ['Sem exigência legal', 'Exige registro', 'Exige certificação']

export function Categoria({ id }: { id: number }) {
  const { categorias, ranking } = useMercado()
  const { partes } = useRota()
  const c = categorias.find((x) => x.id === id)
  if (!c) return <><Topo titulo="Categoria não encontrada" /><p><a href="#/">Voltar ao radar</a></p></>
  const aba = partes[2] === 'subnichos' || partes[2] === 'entrada' ? partes[2] : 'visao'
  const p = ranking.find((r) => r.id === id)!
  return <>
    <Topo titulo={c.nome} sub={`${c.segmento} · ${EXIGENCIA[c.exigencia]}`}>
      <span className="nota-topo"><b>{decimos(p.decimos.total)}</b>{p.posicao ? `${p.posicao}º de ${ranking.filter((r) => r.posicao).length}` : 'fora do ranking'}</span>
      <Estrela id={id} nome={c.nome} />
      <Botao onClick={() => ir(`/comparar?ids=${[id, ...ranking.filter((r) => r.id !== id && categorias.find((x) => x.id === r.id)?.segmento === c.segmento).slice(0, 2).map((r) => r.id)].join(',')}`)}>Comparar</Botao>
    </Topo>
    <Abas atual={aba} aoTrocar={(a) => ir(`/categoria/${id}${a === 'visao' ? '' : `/${a}`}`)} itens={[{ id: 'visao', rotulo: 'Visão' }, { id: 'subnichos', rotulo: 'Subnichos' }, { id: 'entrada', rotulo: 'Simular entrada' }]} />
    {aba === 'visao' ? <Visao c={c} /> : aba === 'subnichos' ? <Subnichos key={id} c={c} /> : <Entrada key={id} c={c} />}
  </>
}

function Visao({ c }: { c: Cat }) {
  const { mes, ranking } = useMercado()
  const p = ranking.find((r) => r.id === c.id)!
  const porMes = new Map(c.historico.map((m) => [m.mes, m]))
  const meses = janela(mes, 36)
  const indices = sazonalidade(c.historico, mes)
  const cresc = crescimento(c.historico, mes)
  const barra = barreira(c, mes)
  const fat = meses.map((m) => porMes.get(m)?.faturamento ?? null)
  const atual = porMes.get(mes)
  const antes = porMes.get(somarMeses(mes, -12))
  const conc = atual && hhi(atual.lideres, atual.vendedores)
  const valor = (e: string) => p.parcelas.find((x) => x.eixo === e)!.valor
  const tamanho = valor('tamanho'), preco = valor('preco')
  const ordem = janela(mes, 12).map((m) => mesDoAno(m)).sort((a, b) => a - b)
  const pico = indices && indices.indexOf(Math.max(...indices))
  const maximo = indices ? Math.max(...indices) : 1
  const nomeMes = (i: number) => mesCurto(`2000-${String(i + 1).padStart(2, '0')}`).slice(0, 3)
  return <>
    <Numeros itens={[
      { rotulo: 'Faturamento por mês', valor: tamanho === null ? 'sem dado' : resumido(tamanho), nota: 'média de 12 meses' },
      { rotulo: 'Crescimento', valor: cresc.taxa === null ? 'sem dado' : sinal(cresc.taxa, (n) => pct(n, 0)), nota: cresc.aceleracao === null ? 'ano contra ano' : Math.abs(cresc.aceleracao) < 0.02 ? 'ritmo estável' : cresc.aceleracao > 0 ? 'acelerando' : 'perdendo ritmo', tom: (cresc.aceleracao ?? 0) >= 0.02 ? 'bom' : (cresc.aceleracao ?? 0) <= -0.02 ? 'aviso' : 'neutro' },
      { rotulo: 'Preço médio', valor: preco === null ? 'sem dado' : dinheiro(Math.round(preco)), nota: atual?.p25 != null && atual.p75 !== null ? `metade entre ${dinheiro(atual.p25)} e ${dinheiro(atual.p75)}` : 'faixa sem dado' },
      { rotulo: 'Vendedores', valor: atual?.vendedores == null ? 'sem dado' : numero(atual.vendedores), nota: atual?.vendedores && antes?.vendedores ? `${sinal(atual.vendedores - antes.vendedores, numero)} em 12 meses` : undefined },
    ]} />
    <div className="grade duas">
      <Cartao titulo="Faturamento">
        <Linhas area altura={310} rotulos={meses.map(mesCurto)} formato={resumido} series={[{ nome: 'Mês', valores: fat }, ...(indices ? [{ nome: 'Sem sazonalidade', tracejada: true, valores: fat.map((v, i) => (v === null ? null : v / indices[mesDoAno(meses[i]!)]!)) }] : [])]} />
      </Cartao>
      <Cartao titulo="Por que esta nota"><PorQue p={p} /></Cartao>
      <Cartao titulo="Sazonalidade" acao={pico !== null && <Selo tom="destaque">pico em {nomeMes(pico)}</Selo>}>
        {indices ? <div className="estacoes">{ordem.map((i) => <div key={i} title={`${pct(indices[i]!, 0)} da média`}><b>{numero(indices[i]! * 100)}</b><i className={indices[i]! >= 1 ? 'alta' : ''} style={{ height: `${(indices[i]! / maximo) * 110}px` }} /><span>{nomeMes(i)}</span></div>)}</div>
          : <Vazio>Precisa de 12 meses de histórico</Vazio>}
      </Cartao>
      <Cartao titulo="Líderes" acao={conc && <span className="mudo" title="Concentração. A faixa vem do que não se sabe sobre os demais vendedores.">HHI {numero(conc.min)} a {numero(conc.max)}</span>}>
        {atual?.lideres.length ? <ul className="lideres">{atual.lideres.map((l) => {
          const era = antes?.lideres.find((x) => x.nome === l.nome)
          return <li key={l.nome}><span>{l.nome}</span><div><i style={{ width: `${(l.fatia / atual.lideres[0]!.fatia) * 100}%` }} /></div><b>{pct(l.fatia / 10_000)}</b>{era ? <small className="mudo">{sinal(l.fatia - era.fatia, (n) => (n / 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }))}</small> : <small>{antes?.lideres.length ? <Selo tom="bom">novo</Selo> : ''}</small>}</li>
        })}</ul> : <Vazio>Sem líderes no mês</Vazio>}
        <p className="mudo rodape-cartao">Barreira {numero(barra.valor!)}: exigência {numero(barra.partes.exigencia)}, avaliações {barra.partes.avaliacoes === null ? 'sem dado' : numero(barra.partes.avaliacoes)}, permanência {barra.partes.permanencia === null ? 'sem dado' : numero(barra.partes.permanencia)}</p>
      </Cartao>
    </div>
  </>
}
