/** Mês no formato AAAA-MM. */
const indice = (mes: string) => Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1
const deIndice = (i: number) => `${String(Math.floor(i / 12)).padStart(4, '0')}-${String((i % 12) + 1).padStart(2, '0')}`

export const mesValido = (t: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(t)
export const somarMeses = (mes: string, n: number) => deIndice(indice(mes) + n)
export const mesDoAno = (mes: string) => Number(mes.slice(5, 7)) - 1
/** Os `n` meses que terminam em `fim`, do mais antigo para o mais novo. */
export const janela = (fim: string, n: number) => Array.from({ length: n }, (_, i) => somarMeses(fim, i - n + 1))
/** O mês corrente ainda está aberto: o último utilizável é o anterior. */
export const ultimoFechado = (agora: Date) => deIndice(agora.getFullYear() * 12 + agora.getMonth() - 1)
