# Radar de Nichos

Pontua categorias de mercado para achar onde vale competir, com a conta da nota à vista.

![Radar: cada bolha é uma categoria, mais perto do centro quanto maior a nota; ao lado, os pesos e a cascata da nota](docs/inicio.png)

As categorias, os vendedores, os anúncios e os números são fictícios. Não há integração com nenhuma fonte de dados: o histórico entra por CSV.

## O que faz

- **Radar**: mapa de bolhas em que a distância ao centro é a nota e a área é o faturamento. Mexer nos pesos move as bolhas na hora. A vista “Plano” cruza dois eixos à escolha.
- **Seis eixos**: tamanho, crescimento, abertura (concentração pelo HHI), preço médio, acesso (barreira) e dispersão de preço. Pesos, referências de 0 e 100 pontos e rigor com dado incompleto ficam guardados em lentes.
- **Por que esta nota**: quanto cada eixo somou, quanto a falta de dado tirou e entre que posições a categoria fica se um peso mudar 30%.
- **Movimento**: posição mês a mês, quem mais andou e por quê, e favoritas acompanhadas desde o mês em que foram marcadas.
- **Subnichos**: agrupa títulos de anúncios por termos e mostra onde há procura acima da média sem um anúncio dono.
- **Simular entrada**: preço, custos, investimento e fatia viram resultado em 12 meses, retorno, fatia que empata e uma grade de “e se”.
- **Comparar** até quatro categorias, e **Dados** com a cobertura mês a mês, importação e exportação.

![Subnichos: grupos de anúncios com a procura de cada um contra a média da categoria](docs/subnichos.png)

![Simulador de entrada: plano, resultado, divisão de cada venda e grade de preço por fatia](docs/entrada.png)

## Como rodar

Precisa de Node 22.18 ou mais novo e pnpm.

```sh
pnpm install
pnpm build
pnpm start      # http://localhost:3000
```

Para desenvolver, `pnpm dev` abre a interface em http://localhost:5173 com a API na porta 3000. O banco é um arquivo SQLite (`app.db`), criado com dados de exemplo na primeira vez. `GET /api/ranking?lente=1&mes=2026-06` devolve a classificação em JSON.

### Demo no navegador

`pnpm build:demo` gera `dist-demo/`, uma página estática em que a mesma API roda dentro do navegador, sobre SQLite em WebAssembly. Recarregar a página volta aos dados de exemplo.

## Decisões técnicas

**A nota é absoluta.** Cada eixo tem um valor que vale 0 e outro que vale 100, em vez de ser normalizado pelo melhor e pelo pior da lista. Assim, incluir uma categoria não muda a nota das outras, e a nota de março pode ser comparada com a de junho. O preço disso é que as referências são uma opinião; por isso são editáveis. Tamanho e preço usam escala logarítmica.

**O dado que falta tem preço explícito.** Ignorar um eixo vazio premia quem esconde o ponto fraco; contar como zero condena categoria nova. O rigor escolhe o ponto entre os dois, e a tela mostra a faixa em que a nota completa poderia cair. Com rigor 100, esconder um eixo nunca melhora a nota (há um teste com casos sorteados). Com rigor menor, pode melhorar. Abaixo de 45% de cobertura a categoria fica fora da classificação.

**Crescimento sem estimar sazonalidade.** Cada mês é comparado com o mesmo mês do ano anterior, e vale a mediana das 12 variações. A sazonalidade se cancela no par e um mês atípico não muda o resultado. Em troca, são precisos pelo menos 18 meses de histórico e a taxa demora a reagir a uma virada recente; a aceleração entre semestres dá essa pista.

**O HHI é uma faixa.** Só se conhecem os maiores vendedores. O mínimo supõe o resto dividido por igual, e o máximo, empilhado em vendedores do tamanho do menor líder. A nota usa o mínimo.

**O passado é recalculado com o critério de hoje.** A posição de cada mês usa só os dados até aquele mês, mas os pesos atuais. Uma mudança de posição vem do mercado, não de uma troca de pesos. Se um mês antigo for reimportado, a trajetória muda junto.

O que ele não resolve:

- O agrupamento de títulos usa TF-IDF e semelhança de cosseno: não sabe que duas palavras diferentes são sinônimas, e o plural é tratado por regras simples. O limite é de 300 anúncios por categoria.
- O simulador não modela a reação do mercado: preço maior não reduz a venda, e a fatia é uma suposição de quem simula. A tendência projetada é limitada a 30% ao ano.
- A importação só foi testada com arquivos sintéticos no formato do modelo.
- Não há login nem separação por usuário.

## Estrutura

```
src/core/     regras puras: indicadores, nota, movimento, texto, entrada e CSV
src/server/   esquema, semente, repositório e rotas (Hono + SQLite)
src/web/      telas em React; a nota é recalculada na tela com o mesmo core
src/demo/     adaptador de banco para o navegador
tests/        regras e API
```

## Testes

`pnpm check` roda tipos, testes e build. `CHROMIUM=/caminho/do/chromium pnpm captura` refaz as imagens de `docs/` e falha se houver erro no console ou rolagem lateral.

## Licença

MIT
