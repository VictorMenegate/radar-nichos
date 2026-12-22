import { useRota } from './kit/rota.ts'
import { Casca, Topo } from './kit/ui.tsx'
import { ComMercado } from './mercado.tsx'
import { Categoria } from './telas/Categoria.tsx'
import { Comparar } from './telas/Comparar.tsx'
import { Dados } from './telas/Dados.tsx'
import { Movimento } from './telas/Movimento.tsx'
import { Radar } from './telas/Radar.tsx'

function Tela() {
  const { partes } = useRota()
  if (!partes.length) return <Radar />
  if (partes[0] === 'categoria') return <Categoria id={Number(partes[1])} />
  if (partes[0] === 'movimento') return <Movimento />
  if (partes[0] === 'comparar') return <Comparar />
  if (partes[0] === 'dados') return <Dados />
  return <><Topo titulo="Página não encontrada" /><p><a href="#/">Voltar ao radar</a></p></>
}

export const App = () => (
  <Casca nome="Radar de Nichos" itens={[{ para: '/', rotulo: 'Radar' }, { para: '/movimento', rotulo: 'Movimento' }, { para: '/comparar', rotulo: 'Comparar' }, { para: '/dados', rotulo: 'Dados' }]} rodape="Dados fictícios">
    <ComMercado><Tela /></ComMercado>
  </Casca>
)
