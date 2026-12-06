# 🛒 Mercadinho do Mês - Sistema de Compras

## 📋 Sobre o Projeto

Sistema dinâmico e responsivo para gerenciar compras mensais de supermercado com controle de gastos, histórico e exportação para CSV/Excel.

Use gratuitamente em [raphaeltw.github.io/mercadinho_do_mes](https://raphaeltw.github.io/mercadinho_do_mes/). Não é necessário criar uma conta: a lista e o histórico ficam no navegador utilizado.

## ✨ Principais Melhorias

### 1. **Produto com Quantidade e Valor**
- Ao criar a lista, informe o nome e a quantidade; o valor unitário pode ficar vazio até você chegar ao mercado
- Cada linha mostra "preço pendente" enquanto não há valor e, depois, o subtotal (`quantidade × valor unitário`)
- É possível cadastrar o mesmo produto novamente com outro valor unitário

### 2. **Total a Pagar**
- Cada produto mostra quantidade, valor unitário e subtotal
- Enquanto houver itens sem preço, o sistema mostra o total informado e quantos preços faltam
- Quando todos os preços são preenchidos, o total a pagar soma todos os subtotais da lista, inclusive itens ainda não marcados como "Pego"
- "Pego" acompanha o andamento da compra sem alterar o valor a pagar
- Ao arquivar, o total do mês e os itens ficam no histórico; a lista atual é limpa

### 3. **Visual Aprimorado**
- Itens marcados como "Pego" ganham **fundo verde bem leve**
- Transição suave entre estados
- Tema claro/escuro totalmente suportado
- Interface totalmente **responsiva** (mobile, tablet, desktop)

### 4. **Exportação e Backup**
- CSV com valores numéricos, separador `;` e vírgula decimal para planilhas em pt-BR
- CSV com os totais de todos os meses e CSV de cada mês com seus produtos
- Excel com resumo mensal, uma aba por mês, filtros e fórmulas que recalculam subtotais ao editar quantidade ou preço
- Backup JSON com a lista atual e todo o histórico, incluindo os itens dos meses arquivados
- Inclui média geral de gastos
- Datas formatadas em português

### 5. **Tecnologias Utilizadas**
- **HTML5** semântico
- **CSS3** com variáveis CSS e temas
- **Bootstrap 5.3** para responsividade
- **JavaScript Vanilla** com bibliotecas carregadas por CDN
- **SweetAlert2** para confirmações elegantes
- **ExcelJS** para gerar arquivos `.xlsx`
- **LocalStorage** para persistência de dados

### 6. **Apoio ao projeto**
- A página [Apoiar o projeto](https://raphaeltw.github.io/mercadinho_do_mes/apoio.html) mostra o QR Code e a chave Pix para contribuições voluntárias
- O uso da lista continua gratuito, independentemente de contribuição

## 🚀 Como Usar

### Adicionar Item
1. Digite o nome e a quantidade; deixe o valor unitário vazio se ainda não souber o preço
2. Clique em "Adicionar" ou pressione Enter
3. O item aparece como "preço pendente" até você informar o valor pelo botão de editar

### Marcar Item como Pego
1. Ao pegar o produto no mercado, marque "Pego" e informe o preço unitário pelo botão de editar; você pode fazer isso em qualquer ordem
2. O item fica marcado como comprado; o total a pagar continua somando toda a lista
3. Para outra compra do mesmo produto a outro preço, adicione uma nova linha

### Editar Item
1. Clique no ícone de lápis ao lado do item
2. Altere o nome, a quantidade ou o valor unitário
3. Clique em "Salvar"

### Excluir Item
1. Clique no ícone de lixeira
2. Confirme a exclusão

### Pesquisar e Ordenar
- **Pesquisa**: Digite no campo "Pesquisar itens..."
- **Ordenação**:
  - Padrão (ordem de adição)
  - Pegos por último (não pegos primeiro, depois pegos)
  - Ordem alfabética

### Arquivar Mês
1. Clique em "Arquivar mês e começar novo"
2. Confirme o arquivamento
3. O total e uma cópia dos itens serão guardados no mês atual do calendário, e a lista será limpa

Se a lista tiver sido iniciada meses atrás, o arquivamento ainda usa o mês atual. Uma nova lista criada após arquivar continua no mês atual até o calendário mudar.

Se houver itens sem preço, a confirmação avisa que o total arquivado incluirá apenas os valores informados.

### Consultar Mês Arquivado
1. Clique no ícone de olho ao lado do mês no histórico
2. Consulte o mês que foi salvo, a data completa do arquivamento e os itens com suas quantidades e preços

Registros antigos mantêm o mês/ano gravado. Quando não existe uma data exata salva, o histórico mostra "Data não registrada", sem inventar um dia.

Se um registro antigo ficou no mês errado, clique no ícone de calendário na coluna **Ações**. Ajuste o **mês das compras** e, se souber, informe a **data do arquivamento**. Os itens e o total são preservados; o gráfico e as exportações passam a usar o mês corrigido.

### Ver gráfico de gastos
1. Clique em "Gráfico de gastos", ao lado de "Arquivar mês e começar novo"
2. Compare os totais arquivados em barras, por mês, do mais antigo ao mais recente
3. Clique em "Voltar ao histórico" para consultar, exportar ou excluir registros na tabela

Se houver mais de um registro no mesmo mês, o gráfico soma seus totais em uma única barra. Ele é atualizado após arquivar, excluir ou restaurar dados.

Registros criados antes desta versão mostram apenas o total, pois os itens não foram salvos na época.

### Exportar Histórico
1. Clique em "CSV do histórico" para baixar os totais dos meses e a média geral
2. Clique no ícone CSV ao lado de um mês para baixar seus produtos, quantidades, valores e total
3. Clique em "Exportar Excel" para baixar uma pasta de trabalho com resumo e abas mensais

No Excel, filtre os produtos e edite quantidade ou valor unitário. Os subtotais e totais são fórmulas. Meses antigos que não guardaram itens mostram apenas o total registrado.

### Fazer e Restaurar Backup
1. Clique em "Baixar backup" para salvar um arquivo JSON com o mês atual e o histórico completo
2. Para recuperar os dados, clique em "Restaurar backup" e selecione esse arquivo
3. Confira a confirmação: a restauração substitui a lista atual e o histórico deste navegador

Os CSVs servem para analisar os totais e os produtos arquivados. Use o backup JSON para preservar e restaurar todos os dados, inclusive a lista atual.

## 📊 Estrutura de Dados

### Item
```javascript
{
  id: "unique-id",
  name: "Nome do Item",
  bought: false,
  boughtQuantity: 2,
  pricePerUnit: null, // até informar o preço; depois, por exemplo, 5.50
  createdAt: timestamp,
  boughtAt: null
}
```

### Mês Atual
```javascript
{
  year: 2026,
  month: 2,
  items: [...]
}
```

### Histórico
```javascript
[
  { year: 2025, month: 3, total: 450.75, totalMode: "allItems", archivedAt: "2025-04-06T15:30:00.000Z", items: [...] }
]
```

Registros anteriores podem não ter `archivedAt`. Quando você informa manualmente apenas o dia, o sistema grava `archivedDate` no formato `AAAA-MM-DD`.

## 🎨 Customização

### Cores
Edite `/src/css/styles.css` para alterar as cores:
```css
:root {
  --item-row-bought-light: rgba(40, 167, 69, 0.08);
  --item-row-bought-dark: rgba(40, 167, 69, 0.15);
}
```

### Temas
O sistema suporta tema claro e escuro automaticamente via Bootstrap

## 📱 Responsividade

- ✅ Mobile (até 576px)
- ✅ Tablet (576px - 992px)
- ✅ Desktop (acima de 992px)

## 💾 Armazenamento

Todos os dados são salvos em **LocalStorage** do navegador:
- `shoppingCurrentMonth`: dados do mês atual
- `shoppingHistory`: histórico de meses anteriores

## 🔧 Instalação

1. Extraia os arquivos
2. Abra `index.html` em um navegador moderno
3. Comece a usar!

Não requer servidor ou instalação de dependências. As bibliotecas carregadas por CDN exigem conexão com a internet.

Para executar os testes automatizados, use `node --test tests/*.test.cjs`.

## 📝 Notas

- Os dados são persistidos localmente no navegador
- Limpar o cache do navegador apagará todos os dados
- Compatível com navegadores modernos (Chrome, Firefox, Safari, Edge)

---

**Desenvolvido com ❤️ para facilitar o controle de compras mensais**
