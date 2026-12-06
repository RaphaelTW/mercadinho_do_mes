# Histórico de versões

## v4.5.98 — 2026-12-06

- Cada registro do histórico pode ter o mês das compras corrigido manualmente, preservando itens e total.
- A data do arquivamento pode ser preenchida nos registros antigos quando o usuário souber o dia; datas desconhecidas continuam sem data inventada.
- Tabela, gráfico, CSV, Excel e backup passam a refletir a correção salva.

## v4.5.97 — 2026-12-06

- Produtos podem ser adicionados com valor unitário vazio e receber o preço depois, na edição.
- A lista indica preços pendentes e identifica o total informado como parcial até todos os valores serem preenchidos.
- Arquivamento, CSV, backup e Excel preservam preços ainda não informados sem tratá-los como preços zero.

## v4.5.96 — 2026-12-06

- O histórico mantém o mês/ano originalmente salvo e mostra a data e hora completas dos novos arquivamentos.
- Registros anteriores sem data exata mostram “Data não registrada”; a informação também aparece nas exportações CSV e Excel.

## v4.5.95 — 2026-12-06

- O arquivamento passa a usar o mês atual do dispositivo e mantém a nova lista nesse mesmo mês.
- A URL do JavaScript foi versionada para evitar que navegadores reutilizem o arquivo antigo em cache.

## v4.5.94 — 2026-12-05

- Incluído gráfico de barras dos gastos mensais com Chart.js, acessível pelo botão ao lado de "Arquivar mês e começar novo".
- A visualização soma registros do mesmo mês, acompanha alterações no histórico e permite voltar à tabela.

## v4.5.92 — 2026-12-05

- A lista inicia sem gastos fictícios e mostra preço unitário, quantidade, subtotal por produto e total a pagar.
- O arquivamento pede confirmação, preserva os itens do mês e permite consultá-los e exportá-los em CSV.
- Os nomes dos produtos são inseridos no DOM como texto para impedir a execução de HTML digitado pelo usuário.
- A exportação CSV usa valores numéricos; o backup JSON inclui a lista atual e o histórico; o Excel tem resumo, abas mensais, filtros e fórmulas.
- A página inicial ganhou conteúdo e metadados para buscas por lista de compras gratuita, além de sitemap e dados estruturados.
- A página de apoio oferece QR Code e chave Pix com opção de copiar; contribuições são voluntárias.
