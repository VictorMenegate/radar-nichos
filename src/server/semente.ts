import type { Exigencia, Mes } from '../core/tipos.ts'
import { janela, mesDoAno } from '../core/meses.ts'

/** Sorteio com semente: os mesmos dados em toda instalação. */
export function sorteio(semente: number) {
  let a = semente
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Força da sazonalidade por mês, de janeiro a dezembro. */
const PERFIS = {
  aulas: [2.1, 1.9, 1.05, 0.8, 0.75, 0.7, 1.0, 0.95, 0.65, 0.65, 0.75, 0.9],
  agenda: [2.3, 1.1, 0.6, 0.5, 0.45, 0.5, 0.6, 0.6, 0.7, 1.0, 1.6, 2.1],
  inverno: [0.75, 0.75, 0.85, 1.0, 1.2, 1.35, 1.35, 1.2, 1.0, 0.9, 0.95, 0.9],
  verao: [1.4, 1.25, 1.1, 0.9, 0.75, 0.7, 0.75, 0.85, 1.0, 1.1, 1.15, 1.2],
  primavera: [0.9, 0.85, 0.85, 0.8, 0.8, 0.8, 0.9, 1.05, 1.35, 1.4, 1.2, 1.0],
  janeiro: [1.6, 1.3, 1.15, 0.95, 0.9, 0.85, 0.9, 0.95, 0.95, 0.9, 0.9, 0.75],
  estavel: [0.95, 0.94, 1.0, 0.98, 1.02, 1.0, 1.0, 1.02, 0.98, 1.0, 1.1, 1.05],
} satisfies Record<string, number[]>

export interface Modelo {
  nome: string; segmento: string; exigencia: Exigencia
  /** Milhares de reais por mês. */ fat: number
  /** Reais. */ preco: number
  /** Crescimento anual no começo e no fim da série. */ cresce: [number, number]
  perfil: keyof typeof PERFIS
  vendedores: number
  /** Fatia do 1º colocado, em %, no começo e no fim. */ lider: [number, number]
  /** Quantos dos cinco líderes mudaram no último ano. */ troca: number
  avaliacoes: number
  amplitude: number
  /** Meses sem dado, contados do mais novo (0). */ falhas?: { meses: number[]; campos: (keyof Mes)[] }
  /** Só existe há tantos meses. */ idade?: number
  /** "título base|procura|preço relativo|anúncios" */ sub: string[]
}
const m = (nome: string, segmento: string, exigencia: Exigencia, fat: number, preco: number, cresce: [number, number], perfil: keyof typeof PERFIS,
  vendedores: number, lider: [number, number], troca: number, avaliacoes: number, amplitude: number, sub: string[], extra: Partial<Modelo> = {}): Modelo =>
  ({ nome, segmento, exigencia, fat, preco, cresce, perfil, vendedores, lider, troca, avaliacoes, amplitude, sub, ...extra })

export const MODELOS: Modelo[] = [
  m('Cadernos de discos', 'Papelaria', 0, 2100, 68, [0.12, 0.3], 'aulas', 340, [19, 13], 3, 620, 0.72, ['Caderno de discos A5 pautado|1.1|1|13', 'Refil para caderno de discos 90 g|2.1|0.45|8', 'Caderno de discos universitário capa dura|0.8|1.3|9', 'Furador para caderno de discos|1.7|1.9|5', 'Divisória colorida para caderno de discos|0.5|0.35|6']),
  m('Canetas gel', 'Papelaria', 0, 3400, 24, [0.05, 0.03], 'aulas', 910, [24, 26], 0, 4200, 0.5, ['Caneta gel 0,5 mm preta|1|0.8|14', 'Caneta gel apagável azul|1.9|1.1|8', 'Caneta gel tons pastel 12 cores|1.2|1.6|10', 'Refil caneta gel 0,7 mm|0.6|0.5|7']),
  m('Planners', 'Papelaria', 0, 1250, 74, [0.1, 0.16], 'agenda', 270, [15, 12], 3, 480, 0.85, ['Planner semanal A5 sem data|1.7|1|11', 'Planner diário capa dura|0.8|1.4|10', 'Planner de mesa em bloco semanal|1.4|0.5|8', 'Planner financeiro mensal|0.7|0.9|8']),
  m('Lettering e pincéis', 'Papelaria', 0, 640, 47, [0.18, 0.06], 'aulas', 190, [22, 24], 1, 900, 0.7, ['Caneta pincel ponta dupla 24 cores|1.2|1.5|12', 'Caneta pincel ponta fina preta|1.5|0.5|8', 'Apostila de lettering para iniciantes|0.6|0.8|6', 'Bloco papel liso para lettering|0.9|0.7|6']),
  m('Etiquetas térmicas', 'Papelaria', 0, 2900, 58, [0.22, 0.27], 'estavel', 260, [21, 17], 2, 1500, 0.6, ['Etiqueta térmica 100x150 rolo|1.3|1|14', 'Etiqueta térmica redonda para lacre|1.8|0.6|7', 'Etiqueta térmica 40x25 três colunas|0.7|0.8|9', 'Impressora de etiqueta térmica portátil|0.9|3.4|6']),
  m('Café em grãos', 'Café', 1, 4800, 62, [0.17, 0.21], 'inverno', 520, [14, 12], 2, 2300, 0.8, ['Café em grãos torra média 1 kg|1.1|1.5|15', 'Café em grãos especial 250 g|1.2|0.8|12', 'Café em grãos descafeinado 500 g|2|1.2|6', 'Café em grãos torra escura espresso|0.7|1.3|9']),
  m('Cápsulas compatíveis', 'Café', 1, 5600, 38, [0.02, -0.06], 'inverno', 140, [34, 39], 0, 8800, 0.35, ['Cápsula de café espresso intenso 50 un|1.2|1.4|12', 'Cápsula de chá compatível 10 un|0.8|0.5|7', 'Cápsula reutilizável inox|1.6|1.8|7', 'Cápsula de cappuccino compatível 16 un|0.8|0.8|8']),
  m('Moedores manuais', 'Café', 0, 980, 189, [0.2, 0.36], 'inverno', 130, [23, 18], 3, 540, 0.95, ['Moedor de café manual inox portátil|1.2|0.7|13', 'Moedor de café manual mó cerâmica|0.6|0.8|9', 'Moedor de café manual ajuste externo espresso|1.9|2.2|7', 'Moedor de café manual vintage madeira|0.6|1.1|6']),
  m('Filtros e coadores', 'Café', 0, 870, 32, [0.06, 0.08], 'inverno', 310, [18, 17], 1, 1900, 0.9, ['Filtro de papel cônico 02 100 un|1.2|0.7|11', 'Coador de pano reutilizável|0.9|0.5|8', 'Coador de inox dupla malha|1.6|1.9|8', 'Suporte coador de vidro|0.8|2.4|6']),
  m('Balanças de café', 'Café', 1, 520, 142, [0.25, 0.34], 'estavel', 74, [31, 27], 2, 310, 0.75, ['Balança de café com temporizador 3 kg|1.3|1|11', 'Balança de café recarregável bluetooth|1.4|2.3|5', 'Balança de precisão 0,1 g para espresso|0.9|0.8|8'], { falhas: { meses: [0, 1, 2, 3, 4], campos: ['vendedores', 'p25', 'p50', 'p75'] } }),
  m('Parafusadeiras', 'Ferramentas', 2, 9200, 312, [0.08, 0.05], 'estavel', 380, [33, 35], 0, 9600, 0.9, ['Parafusadeira furadeira 12 V com maleta|1.2|0.7|14', 'Parafusadeira de impacto 21 V brushless|1.5|1.7|9', 'Parafusadeira dobrável de precisão|1.4|0.4|8', 'Bateria para parafusadeira 12 V|0.6|0.4|7']),
  m('Brocas e bits', 'Ferramentas', 0, 2700, 44, [0.09, 0.13], 'estavel', 640, [12, 10], 2, 1300, 0.95, ['Jogo de brocas aço rápido 13 peças|1.1|0.9|12', 'Broca diamantada porcelanato 6 mm|2|0.7|9', 'Bits magnéticos longo jogo|0.9|0.6|9', 'Broca chata para madeira|0.6|0.8|7']),
  m('Organizadores de oficina', 'Ferramentas', 0, 1700, 97, [0.15, 0.31], 'estavel', 230, [13, 9], 4, 380, 1.05, ['Organizador gaveteiro plástico 30 gavetas|1|1|11', 'Painel perfurado para ferramentas aço|2|1.7|8', 'Maleta organizadora com divisórias|0.9|0.6|12', 'Suporte magnético de parede para ferramentas|1.3|0.7|7']),
  m('Trenas a laser', 'Ferramentas', 1, 1150, 176, [0.14, 0.1], 'estavel', 96, [36, 33], 1, 2100, 0.8, ['Trena a laser 40 m recarregável|1.4|1|12', 'Trena a laser 100 m com câmera|0.8|2.6|6', 'Trena digital com fita e laser|1.1|0.9|7']),
  m('Lixadeiras', 'Ferramentas', 2, 1900, 268, [0.04, -0.03], 'estavel', 120, [39, 38], 0, 3900, 0.7, ['Lixadeira orbital 300 W|1.2|1|12', 'Lixadeira de cinta profissional|0.7|1.9|6', 'Lixadeira de parede com iluminação|1.3|2|6', 'Lixa para lixadeira orbital 125 mm|1|0.2|9']),
  m('Vasos autoirrigáveis', 'Plantas', 0, 1450, 53, [0.16, 0.33], 'primavera', 290, [14, 10], 3, 450, 1, ['Vaso autoirrigável redondo 20 cm|1.1|1|13', 'Vaso autoirrigável de parede|1.9|1.3|7', 'Jardineira autoirrigável retangular 60 cm|1.5|1.8|7', 'Mini vaso autoirrigável suculenta|0.6|0.4|11']),
  m('Substratos', 'Plantas', 1, 1050, 36, [0.1, 0.12], 'primavera', 210, [20, 19], 1, 1700, 0.75, ['Substrato para suculentas 5 kg|1|0.9|10', 'Substrato para orquídeas casca de pinus|1.4|1|9', 'Húmus de minhoca 2 kg|0.9|0.7|9', 'Perlita expandida 10 litros|1.3|1.1|6']),
  m('Luz de cultivo', 'Plantas', 1, 890, 158, [0.24, 0.42], 'inverno', 85, [26, 19], 3, 290, 1.15, ['Luz de cultivo LED espectro completo 100 W|0.9|1.9|10', 'Lâmpada de cultivo E27 LED|1.6|0.3|9', 'Luz de cultivo com garra e temporizador|1.7|0.7|8', 'Barra LED de cultivo para prateleira|1.2|0.9|5']),
  m('Kokedamas', 'Plantas', 0, 95, 64, [0.4, 0.4], 'primavera', 28, [34, 34], 0, 40, 0.8, ['Kokedama de samambaia pendente|1.2|1|5', 'Kokedama de suculenta com base|0.9|0.8|5', 'Musgo para kokedama 500 g|1.3|0.4|4'], { idade: 5 }),
  m('Sementes de ervas', 'Plantas', 1, 430, 19, [0.07, 0.02], 'primavera', 180, [17, 18], 1, 1100, 0.65, ['Semente de manjericão|1.3|0.7|9', 'Semente de lavanda|1.4|0.9|8', 'Sementes de temperos 10 envelopes|1.1|2.1|8', 'Semente de hortelã|0.6|0.7|7'], { falhas: { meses: [1, 4, 5, 8, 9], campos: ['faturamento', 'unidades'] } }),
  m('Elásticos de treino', 'Esporte', 0, 2300, 41, [0.03, 0.07], 'janeiro', 720, [11, 11], 2, 3100, 0.8, ['Elástico de treino mini band 5 peças|1.1|0.8|13', 'Elástico de treino tubular com alças|1.3|1.6|10', 'Faixa elástica super band 208 cm|1.2|1.4|8', 'Faixa elástica para fisioterapia|0.5|0.6|8']),
  m('Garrafas esportivas', 'Esporte', 0, 7400, 84, [0.19, 0.11], 'verao', 830, [16, 21], 1, 5200, 0.9, ['Garrafa térmica inox 1 L esportiva|1.1|1|15', 'Garrafa térmica com canudo 500 ml|1.5|0.7|11', 'Garrafa térmica infusor de chá|0.6|0.9|7', 'Galão térmico 2 L com alça|1.6|1.7|7']),
  m('Tapetes de ioga', 'Esporte', 0, 1300, 118, [0.06, 0.18], 'janeiro', 200, [15, 13], 2, 860, 1.1, ['Tapete de ioga TPE 6 mm|1.1|0.8|13', 'Tapete de ioga borracha natural|1.5|2.3|7', 'Tapete de ioga cortiça|1.6|2|6', 'Bolsa para tapete de ioga|0.5|0.5|7']),
  m('Cordas de pular', 'Esporte', 0, 780, 39, [0.12, 0.09], 'janeiro', 410, [13, 14], 1, 1600, 0.85, ['Corda de pular speed rolamento|1.2|0.8|13', 'Corda de pular com contador digital|1.5|1.3|8', 'Corda de pular com peso 500 g|0.8|1.5|7']),
  m('Joelheiras', 'Esporte', 1, 1600, 72, [0.11, 0.2], 'estavel', 240, [18, 15], 2, 1200, 0.85, ['Joelheira de compressão unissex par|1|0.7|13', 'Joelheira articulada com hastes|1.7|1.9|7', 'Joelheira para corrida patelar|1.4|0.5|8', 'Joelheira para agachamento 7 mm|0.8|1.6|7']),
]

const LOJAS = ['Nanquim', 'Vila Bruma', 'Quatro Ventos', 'Serrilha', 'Boa Prosa', 'Pedra Lume', 'Marolinha', 'Ponto Cardeal', 'Trilho Azul', 'Girândola', 'Alto Relevo', 'Maré Mansa', 'Campo Largo', 'Fagulha', 'Tico Oficina', 'Barlavento', 'Sol a Pino', 'Contraponto', 'Porta Sete', 'Lua de Zinco']

export function gerarHistorico(mod: Modelo, i: number, fim: string): Mes[] {
  const r = sorteio(1000 + i * 77)
  const entre = (a: number, b: number) => a + (b - a) * r()
  const meses = janela(fim, 36)
  const perfil = PERFIS[mod.perfil]
  // Taxa que vai da antiga à recente; somada mês a mês e ancorada para o último mês valer `fat`.
  const nivel: number[] = []
  meses.reduce((s, _, t) => (nivel[t] = s + Math.log(1 + mod.cresce[0] + (mod.cresce[1] - mod.cresce[0]) * Math.min(1, Math.max(0, (t - 19) / 14))) / 12), 0)
  const lojas = LOJAS.map((n) => [r(), n] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  const antigas = lojas.slice(0, 5)
  const novas = [...antigas.slice(0, 5 - mod.troca), ...lojas.slice(5, 5 + mod.troca)]
  const quando = novas.map(() => 25 + Math.floor(r() * 9))
  const serie = meses.map((mes, t): Mes => {
    const f = t / 35
    const faturamento = Math.round(mod.fat * 100_000 * Math.exp(nivel[t]! - nivel[35]!) * perfil[mesDoAno(mes)]! * entre(0.93, 1.07))
    const p50 = Math.round((mod.preco * (0.92 + 0.08 * f) * entre(0.985, 1.015)) * 10) * 10
    const amplitude = mod.amplitude * entre(0.95, 1.05)
    let fatia = (mod.lider[0] + (mod.lider[1] - mod.lider[0]) * f) * entre(0.96, 1.04)
    const lideres = novas.map((nova, k) => {
      const l = { nome: t >= quando[k]! ? nova : antigas[k]!, fatia: Math.round(fatia * 100) }
      fatia *= [0.52, 0.68, 0.76, 0.8, 1][k]!
      return l
    })
    return {
      mes, faturamento, unidades: Math.round(faturamento / (p50 * 1.04)),
      vendedores: Math.round(mod.vendedores * (0.8 + 0.2 * f) * entre(0.97, 1.03)),
      p25: Math.round(p50 * (1 - amplitude * 0.38)), p50, p75: Math.round(p50 * (1 + amplitude * 0.62)),
      avaliacoes: Math.round(mod.avaliacoes * (0.7 + 0.3 * f)), lideres,
    }
  })
  for (const k of mod.falhas?.meses ?? []) for (const campo of mod.falhas!.campos) Object.assign(serie[35 - k]!, { [campo]: null })
  return mod.idade ? serie.slice(-mod.idade) : serie
}

const ENFEITES = ['Premium', 'Original', 'Envio Rápido', 'Pronta Entrega', 'Profissional', 'Promoção', '', '', '']
const DETALHES = ['Loja Oficial', 'Lançamento', 'Presente', 'Atacado', 'Qualidade', '', '', '', '', '', '', '']

export function gerarAnuncios(mod: Modelo, i: number) {
  const r = sorteio(9000 + i * 131)
  const um = (l: string[]) => l[Math.floor(r() * l.length)]!
  return mod.sub.flatMap((s) => {
    const [base = '', procura, preco, quantos] = s.split('|')
    return Array.from({ length: Number(quantos) }, () => ({
      titulo: [base, um(DETALHES), um(ENFEITES)].filter(Boolean).join(' '),
      preco: Math.round(mod.preco * Number(preco) * (0.8 + r() * 0.45)) * 100 - 10,
      vendas: Math.round((((mod.fat * 1000) / mod.preco) * Number(procura) * (0.3 + 1.6 * r() ** 2)) / 130),
    }))
  })
}
