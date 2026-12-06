; (function () {
  // ----- Estruturas de dados -----
  let currentMonth = {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
    items: [],
  };

  let history = [];

  // Estado da interface
  let currentSort = 'default'; // 'default', 'boughtLast', 'alphabetical'
  let currentSearch = '';
  let showingHistoryChart = false;
  let spendingChart = null;

  // ----- Inicialização (carregar do localStorage) -----
  function loadFromStorage() {
    const savedCurrent = localStorage.getItem('shoppingCurrentMonth');
    if (savedCurrent) {
      try {
        const parsed = JSON.parse(savedCurrent);
        currentMonth = parsed;
        if (!currentMonth.items) currentMonth.items = [];

        // Adaptar itens antigos para o novo formato
        currentMonth.items.forEach(item => {
          if (item.bought === undefined) item.bought = false;
          if (item.boughtQuantity === undefined) item.boughtQuantity = 0;
          if (item.pricePerUnit === undefined) item.pricePerUnit = null;
          if (item.createdAt === undefined) item.createdAt = Date.now();
          if (item.boughtAt === undefined) item.boughtAt = null;
        });
      } catch (e) {
        console.warn('Erro ao carregar mês atual');
      }
    } else {
      currentMonth = {
        year: new Date().getFullYear(),
        month: new Date().getMonth(),
        items: [],
      };
    }

    const savedHistory = localStorage.getItem('shoppingHistory');
    if (savedHistory) {
      try {
        history = JSON.parse(savedHistory);
      } catch (e) {
        console.warn('Erro ao carregar histórico');
      }
    }
  }

  function saveToStorage() {
    localStorage.setItem('shoppingCurrentMonth', JSON.stringify(currentMonth));
    localStorage.setItem('shoppingHistory', JSON.stringify(history));
  }

  // ----- Utilitários de formatação -----
  function formatMonthYear(year, month) {
    const date = new Date(year, month, 1);
    return date
      .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
      .replace(/^[a-z]/, (l) => l.toUpperCase());
  }

  function formatCurrency(value) {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function isValidArchiveDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function dateToInput(date) {
    if (Number.isNaN(date.getTime())) return '';
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function formatArchivedAt(entry) {
    if (entry.archivedDate && isValidArchiveDate(entry.archivedDate)) {
      const [year, month, day] = entry.archivedDate.split('-');
      return `${day}/${month}/${year}`;
    }
    if (!entry.archivedAt) return 'Data não registrada';
    const date = new Date(entry.archivedAt);
    if (Number.isNaN(date.getTime())) return 'Data não registrada';
    return `${date.toLocaleDateString('pt-BR')} às ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  function parseDecimal(value, maxDecimalPlaces) {
    const text = String(value).trim();
    const pattern = new RegExp(`^\\d+(?:[.,]\\d{1,${maxDecimalPlaces}})?$`);
    return pattern.test(text) ? Number(text.replace(',', '.')) : NaN;
  }

  function getItemValues(quantityText, priceText) {
    const quantity = parseDecimal(quantityText, 3);
    const price = String(priceText).trim() === '' ? null : parseDecimal(priceText, 2);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      Swal.fire({ icon: 'warning', title: 'Quantidade inválida', text: 'Informe uma quantidade maior que zero (até 3 casas decimais).' });
      return null;
    }
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      Swal.fire({ icon: 'warning', title: 'Valor inválido', text: 'Informe o valor unitário com até 2 casas decimais.' });
      return null;
    }
    return { quantity, price };
  }

  // ----- Total a pagar por todos os produtos da lista -----
  function calculateTotal() {
    return currentMonth.items.reduce(
      (sum, item) => sum + (item.boughtQuantity * (Number.isFinite(item.pricePerUnit) ? item.pricePerUnit : 0)),
      0
    );
  }

  function countPendingPrices() {
    return currentMonth.items.filter((item) => !Number.isFinite(item.pricePerUnit)).length;
  }

  function renderTotal() {
    const pending = countPendingPrices();
    document.getElementById('totalAmount').textContent = formatCurrency(calculateTotal());
    document.getElementById('totalLabel').textContent = pending ? 'Total informado:' : 'Total a pagar:';
    document.getElementById('pendingPricesMessage').textContent = pending
      ? `${pending} ${pending === 1 ? 'produto sem preço' : 'produtos sem preço'}. O total ainda pode mudar.` : '';
  }

  // ----- Funções de filtro e ordenação -----
  function getFilteredAndSortedItems() {
    // Primeiro filtra por pesquisa
    let filtered = currentMonth.items;
    if (currentSearch.trim() !== '') {
      const term = currentSearch.trim().toLowerCase();
      filtered = filtered.filter(item => item.name.toLowerCase().includes(term));
    }

    // Depois ordena
    const sorted = [...filtered]; // cópia para não modificar original
    switch (currentSort) {
      case 'alphabetical':
        sorted.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'boughtLast':
        // Não pegos primeiro (bought = false), depois pegos ordenados pelo boughtAt (mais recente por último)
        sorted.sort((a, b) => {
          if (a.bought !== b.bought) {
            return a.bought ? 1 : -1; // não pegos (false) vêm antes
          }
          if (a.bought && b.bought) {
            // ambos pegos: ordenar pelo boughtAt, mais recente por último
            return (a.boughtAt || 0) - (b.boughtAt || 0);
          }
          // ambos não pegos: manter ordem de criação
          return (a.createdAt || 0) - (b.createdAt || 0);
        });
        break;
      case 'default':
      default:
        sorted.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        break;
    }
    return sorted;
  }

  // ----- Atualizar interface da lista de itens e total -----
  function renderItems() {
    const container = document.getElementById('itemsContainer');
    const itemsToShow = getFilteredAndSortedItems();
    container.replaceChildren();

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    if (itemsToShow.length === 0) {
      const message = currentMonth.items.length === 0
        ? 'Nenhum item adicionado ainda.'
        : 'Nenhum item corresponde à pesquisa.';
      container.appendChild(element('p', 'text-muted text-center mb-0', message));
      renderTotal();
      return;
    }

    itemsToShow.forEach((item, index) => {
      const row = element('div', `item-row${item.bought ? ' item-bought' : ''}`);
      row.dataset.id = item.id;
      const grid = element('div', 'row align-items-center g-2');
      row.appendChild(grid);

      const nameColumn = element('div', 'col-12 col-sm-5 col-md-4');
      nameColumn.appendChild(element('span', 'fw-bold', item.name));
      grid.appendChild(nameColumn);

      const checkColumn = element('div', 'col-6 col-sm-3 col-md-3');
      const checkWrapper = element('div', 'form-check');
      const checkbox = element('input', 'form-check-input item-bought-checkbox');
      checkbox.type = 'checkbox';
      checkbox.id = `item-bought-${index}`;
      checkbox.dataset.id = item.id;
      checkbox.checked = item.bought;
      const label = element('label', 'form-check-label', 'Pego');
      label.htmlFor = checkbox.id;
      checkWrapper.appendChild(checkbox);
      checkWrapper.appendChild(label);
      checkColumn.appendChild(checkWrapper);
      grid.appendChild(checkColumn);

      const priceColumn = element('div', 'col-6 col-sm-3 col-md-3');
      const pricing = element('div', 'item-pricing');
      const hasPrice = Number.isFinite(item.pricePerUnit);
      pricing.appendChild(element('span', 'small', `${String(item.boughtQuantity).replace('.', ',')} × ${hasPrice ? formatCurrency(item.pricePerUnit) : 'preço pendente'}`));
      pricing.appendChild(element('span', 'item-total', hasPrice
        ? `Total: ${formatCurrency(item.boughtQuantity * item.pricePerUnit)}` : 'Total: pendente'));
      priceColumn.appendChild(pricing);
      grid.appendChild(priceColumn);

      const actions = element('div', 'col-12 col-sm-1 col-md-2 text-end');
      for (const [action, color, icon, title] of [
        ['edit-item', 'primary', 'pencil', 'Editar'],
        ['delete-item', 'danger', 'trash', 'Excluir'],
      ]) {
        const button = element('button', `btn btn-sm btn-outline-${color} btn-circle ${action}`);
        button.type = 'button';
        button.dataset.id = item.id;
        button.title = title;
        button.setAttribute('aria-label', `${title} ${item.name}`);
        button.appendChild(element('i', `bi bi-${icon}`));
        actions.appendChild(button);
      }
      grid.appendChild(actions);
      container.appendChild(row);
    });

    renderTotal();
  }

  // ----- Visualizar os totais arquivados por mês -----
  function renderSpendingChart() {
    if (!showingHistoryChart) return;

    if (spendingChart) {
      spendingChart.destroy();
      spendingChart = null;
    }

    const message = document.getElementById('historyChartMessage');
    const container = document.getElementById('historyChartContainer');
    const accessibleData = document.getElementById('historyChartAccessibleData');
    accessibleData.replaceChildren();

    if (history.length === 0) {
      message.textContent = 'Nenhum mês arquivado para mostrar no gráfico.';
      message.hidden = false;
      container.hidden = true;
      return;
    }

    if (typeof Chart === 'undefined') {
      message.textContent = 'Não foi possível carregar o gráfico. Confira a conexão e tente novamente.';
      message.hidden = false;
      container.hidden = true;
      return;
    }

    const monthlyTotals = new Map();
    history.forEach((entry) => {
      const key = `${entry.year}-${entry.month}`;
      const month = monthlyTotals.get(key) || { year: entry.year, month: entry.month, total: 0 };
      month.total += entry.total;
      monthlyTotals.set(key, month);
    });
    const months = [...monthlyTotals.values()]
      .sort((a, b) => a.year - b.year || a.month - b.month);

    months.forEach((month) => {
      const item = document.createElement('li');
      item.textContent = `${formatMonthYear(month.year, month.month)}: ${formatCurrency(month.total)}`;
      accessibleData.appendChild(item);
    });

    message.hidden = true;
    container.hidden = false;
    spendingChart = new Chart(document.getElementById('monthlySpendingChart'), {
      type: 'bar',
      data: {
        labels: months.map((month) => formatMonthYear(month.year, month.month)),
        datasets: [{
          label: 'Gastos do mês',
          data: months.map((month) => month.total),
          backgroundColor: '#0d6efd',
          borderRadius: 5,
          maxBarThickness: 64,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        locale: 'pt-BR',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (context) => formatCurrency(context.parsed.y) } },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (value) => formatCurrency(Number(value)), color: '#6c757d' },
            grid: { color: 'rgba(108, 117, 125, 0.18)' },
          },
          x: { ticks: { color: '#6c757d' }, grid: { display: false } },
        },
      },
    });
  }

  function toggleHistoryChart() {
    showingHistoryChart = !showingHistoryChart;
    document.getElementById('historyTableView').hidden = showingHistoryChart;
    document.getElementById('historyChartView').hidden = !showingHistoryChart;
    document.getElementById('historyViewTitle').textContent = showingHistoryChart
      ? 'Gráfico de gastos mensais' : 'Histórico mensal';
    document.getElementById('toggleHistoryChartLabel').textContent = showingHistoryChart
      ? 'Voltar ao histórico' : 'Gráfico de gastos';
    document.getElementById('toggleHistoryChartBtn').setAttribute('aria-pressed', String(showingHistoryChart));

    if (showingHistoryChart) {
      renderSpendingChart();
    } else if (spendingChart) {
      spendingChart.destroy();
      spendingChart = null;
    }
  }

  // ----- Atualizar tabela de histórico e média -----
  function renderHistory() {
    const tbody = document.getElementById('historyBody');
    const avgSpan = document.getElementById('averageSpending');

    if (history.length === 0) {
      tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Nenhum mês arquivado.</td></tr>';
      avgSpan.textContent = formatCurrency(0);
      renderSpendingChart();
      return;
    }

    const sorted = history
      .map((entry, index) => ({ entry, index }))
      .sort((a, b) => b.entry.year - a.entry.year || b.entry.month - a.entry.month);

    let rows = '';
    let sum = 0;
    sorted.forEach(({ entry, index }) => {
      sum += entry.total;
      rows += `
        <tr>
          <td>${formatMonthYear(entry.year, entry.month)}</td>
          <td>${formatArchivedAt(entry)}</td>
          <td>${formatCurrency(entry.total)}</td>
          <td class="text-end">
            <button class="btn btn-sm btn-outline-primary view-history" data-index="${index}" title="Ver itens" aria-label="Ver itens de ${formatMonthYear(entry.year, entry.month)}">
              <i class="bi bi-eye"></i>
            </button>
            <button class="btn btn-sm btn-outline-primary edit-history-date" data-index="${index}" title="Corrigir mês e data" aria-label="Corrigir mês e data de ${formatMonthYear(entry.year, entry.month)}">
              <i class="bi bi-calendar-event"></i>
            </button>
            <button class="btn btn-sm btn-outline-secondary export-month-csv" data-index="${index}" title="Exportar CSV do mês" aria-label="Exportar CSV de ${formatMonthYear(entry.year, entry.month)}">
              <i class="bi bi-filetype-csv"></i>
            </button>
            <button class="btn btn-sm btn-outline-danger delete-history" data-index="${index}" title="Excluir" aria-label="Excluir ${formatMonthYear(entry.year, entry.month)}">
              <i class="bi bi-trash"></i>
            </button>
          </td>
        </tr>
      `;
    });

    tbody.innerHTML = rows;
    const average = history.length > 0 ? sum / history.length : 0;
    avgSpan.textContent = formatCurrency(average);
    renderSpendingChart();
  }

  // ----- Adicionar produto com quantidade e valor unitário -----
  function addItem(name, quantityText, priceText) {
    if (!name.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Atenção',
        text: 'O nome do item não pode estar vazio.',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
      });
      return false;
    }

    const values = getItemValues(quantityText, priceText);
    if (!values) return false;

    const newItem = {
      id: Date.now() + Math.random().toString(36).substr(2, 5),
      name: name.trim(),
      bought: false,
      boughtQuantity: values.quantity,
      pricePerUnit: values.price,
      createdAt: Date.now(),
      boughtAt: null,
    };
    currentMonth.items.push(newItem);
    saveToStorage();
    renderItems();
    return true;
  }

  // ----- Excluir item com confirmação SweetAlert2 -----
  function deleteItem(id) {
    Swal.fire({
      title: 'Remover item?',
      text: 'Esta ação não pode ser desfeita.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sim, remover!',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        currentMonth.items = currentMonth.items.filter((item) => item.id != id);
        saveToStorage();
        renderItems();
        Swal.fire({
          icon: 'success',
          title: 'Removido!',
          text: 'Item excluído com sucesso.',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 2000,
        });
      }
    });
  }

  // ----- Editar nome, quantidade e valor unitário -----
  function editItem(id, newName, quantityText, priceText) {
    if (!newName.trim()) {
      Swal.fire({
        icon: 'warning',
        title: 'Atenção',
        text: 'O nome do item não pode estar vazio.',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
      });
      return false;
    }
    const values = getItemValues(quantityText, priceText);
    if (!values) return false;
    const item = currentMonth.items.find((i) => i.id == id);
    if (item) {
      item.name = newName.trim();
      item.boughtQuantity = values.quantity;
      item.pricePerUnit = values.price;
      saveToStorage();
      renderItems();
      Swal.fire({
        icon: 'success',
        title: 'Atualizado!',
        text: 'Item editado com sucesso.',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2000,
      });
      return true;
    }
    return false;
  }

  // ----- Marcar item como pego -----
  function markItemBought(id) {
    const item = currentMonth.items.find((i) => i.id == id);
    if (!item) return;
    if (!Number.isFinite(item.boughtQuantity) || item.boughtQuantity <= 0) {
      Swal.fire({ icon: 'warning', title: 'Edite o item', text: 'Informe uma quantidade válida antes de marcar como pego.' });
      renderItems();
      return;
    }
    item.bought = true;
    item.boughtAt = Date.now();
    saveToStorage();
    renderItems();
  }

  // ----- Desmarcar item como pego -----
  function unmarkItemBought(id) {
    const item = currentMonth.items.find((i) => i.id == id);
    if (item) {
      item.bought = false;
      item.boughtAt = null;
      saveToStorage();
      renderItems();
    }
  }

  // ----- Atualizar estado de compra -----
  function handleItemChange(e) {
    const target = e.target;

    if (target.classList.contains('item-bought-checkbox')) {
      const id = target.dataset.id;
      if (target.checked) {
        markItemBought(id);
      } else {
        unmarkItemBought(id);
      }
    }
  }

  // ----- Arquivar mês -----
  async function archiveMonth() {
    const today = new Date();
    const archiveYear = today.getFullYear();
    const archiveMonthIndex = today.getMonth();
    const pending = countPendingPrices();
    const confirmation = await Swal.fire({
      title: `Arquivar ${formatMonthYear(archiveYear, archiveMonthIndex)}?`,
      text: pending
        ? `${pending} ${pending === 1 ? 'produto está sem preço' : 'produtos estão sem preço'}. O total arquivado incluirá apenas os preços informados. A lista atual será limpa.`
        : 'Os itens serão guardados no histórico e a lista atual será limpa.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Arquivar mês',
      cancelButtonText: 'Cancelar',
    });
    if (!confirmation.isConfirmed) return;

    const total = calculateTotal();
    const monthEntry = {
      year: archiveYear,
      month: archiveMonthIndex,
      total,
      totalMode: 'allItems',
      archivedAt: today.toISOString(),
      items: currentMonth.items.map((item) => ({ ...item })),
    };

    const nextHistory = [...history, monthEntry];
    const nextCurrentMonth = {
      year: archiveYear,
      month: archiveMonthIndex,
      items: [],
    };

    // Salvar o histórico antes de limpar o mês atual. Se a segunda gravação falhar,
    // manter o mês aberto e tentar desfazer a primeira gravação.
    try {
      localStorage.setItem('shoppingHistory', JSON.stringify(nextHistory));
      localStorage.setItem('shoppingCurrentMonth', JSON.stringify(nextCurrentMonth));
    } catch (error) {
      try {
        localStorage.setItem('shoppingHistory', JSON.stringify(history));
      } catch (rollbackError) {
        console.error('Não foi possível restaurar o histórico após falha ao arquivar.', rollbackError);
      }
      Swal.fire({ icon: 'error', title: 'Não foi possível arquivar', text: 'Verifique o armazenamento do navegador e tente novamente.' });
      return;
    }

    history = nextHistory;
    currentMonth = nextCurrentMonth;
    renderItems();
    renderHistory();

    Swal.fire({
      icon: 'success',
      title: 'Mês arquivado!',
      text: `Total do mês: ${formatCurrency(total)}`,
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 3000,
    });
  }

  // ----- Consultar itens de um mês arquivado -----
  function viewHistoryEntry(index) {
    const entry = history[index];
    if (!entry) return;

    document.getElementById('historyDetailsTitle').textContent = formatMonthYear(entry.year, entry.month);
    const body = document.getElementById('historyDetailsBody');
    body.replaceChildren();

    const summary = document.createElement('p');
    summary.className = 'fw-bold mb-3';
    summary.textContent = `Total do mês: ${formatCurrency(entry.total)}. Arquivado em: ${formatArchivedAt(entry)}.`;
    body.appendChild(summary);

    if (!Array.isArray(entry.items)) {
      const message = document.createElement('p');
      message.textContent = 'Os itens deste mês não foram salvos na versão anterior.';
      body.appendChild(message);
    } else if (entry.items.length === 0) {
      const message = document.createElement('p');
      message.textContent = 'Nenhum item foi registrado neste mês.';
      body.appendChild(message);
    } else {
      const list = document.createElement('ul');
      list.className = 'list-group';
      entry.items.forEach((item) => {
        const row = document.createElement('li');
        row.className = 'list-group-item';
        const amount = Number.isFinite(item.pricePerUnit)
          ? `${String(item.boughtQuantity).replace('.', ',')} × ${formatCurrency(item.pricePerUnit)} = ${formatCurrency(item.boughtQuantity * item.pricePerUnit)}`
          : `${String(item.boughtQuantity).replace('.', ',')} × preço pendente`;
        row.textContent = `${item.name} — ${amount} — ${item.bought ? 'Pego' : 'Não pego'}`;
        list.appendChild(row);
      });
      body.appendChild(list);
    }

    new bootstrap.Modal(document.getElementById('historyDetailsModal')).show();
  }

  function editHistoryDate(index) {
    const entry = history[index];
    if (!entry) return;
    document.getElementById('historyEditIndex').value = String(index);
    document.getElementById('historyEditMonth').value = `${entry.year}-${String(entry.month + 1).padStart(2, '0')}`;
    document.getElementById('historyEditDate').value = entry.archivedDate
      || (entry.archivedAt ? dateToInput(new Date(entry.archivedAt)) : '');
    new bootstrap.Modal(document.getElementById('editHistoryDateModal')).show();
  }

  function saveHistoryDate() {
    const index = Number(document.getElementById('historyEditIndex').value);
    const entry = history[index];
    if (!Number.isInteger(index) || !entry) return false;

    const monthValue = document.getElementById('historyEditMonth').value;
    const dateValue = document.getElementById('historyEditDate').value;
    const monthMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(monthValue);
    if (!monthMatch || Number(monthMatch[1]) < 1000) {
      Swal.fire({ icon: 'warning', title: 'Mês inválido', text: 'Selecione o mês e o ano das compras.' });
      return false;
    }
    if (dateValue && !isValidArchiveDate(dateValue)) {
      Swal.fire({ icon: 'warning', title: 'Data inválida', text: 'Informe uma data de arquivamento válida ou deixe o campo vazio.' });
      return false;
    }

    const updated = { ...entry, year: Number(monthMatch[1]), month: Number(monthMatch[2]) - 1 };
    const recordedDate = entry.archivedAt ? dateToInput(new Date(entry.archivedAt)) : '';
    if (dateValue && dateValue !== recordedDate) updated.archivedDate = dateValue;
    else delete updated.archivedDate;

    const nextHistory = [...history];
    nextHistory[index] = updated;
    try {
      localStorage.setItem('shoppingHistory', JSON.stringify(nextHistory));
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Não foi possível salvar', text: 'Verifique o armazenamento do navegador e tente novamente.' });
      return false;
    }
    history = nextHistory;
    renderHistory();
    Swal.fire({ icon: 'success', title: 'Mês corrigido!' });
    return true;
  }

  // ----- Deletar entrada do histórico -----
  function deleteHistoryEntry(index) {
    if (!history[index]) return;
    Swal.fire({
      title: 'Remover registro?',
      text: 'Esta ação não pode ser desfeita.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Sim, remover!',
      cancelButtonText: 'Cancelar',
    }).then((result) => {
      if (result.isConfirmed) {
        history.splice(index, 1);
        saveToStorage();
        renderHistory();
        Swal.fire({
          icon: 'success',
          title: 'Removido!',
          text: 'Registro excluído com sucesso.',
          toast: true,
          position: 'top-end',
          showConfirmButton: false,
          timer: 2000,
        });
      }
    });
  }

  function downloadFile(contents, type, filename) {
    const blob = new Blob([contents], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ----- Exportar totais numéricos para planilhas em pt-BR -----
  function exportHistoryToCSV() {
    if (history.length === 0) {
      Swal.fire({
        icon: 'info',
        title: 'Sem dados',
        text: 'Nenhum mês arquivado para exportar.',
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 3000,
      });
      return;
    }

    const sorted = [...history].sort((a, b) => b.year - a.year || b.month - a.month);

    const rows = ['Mês/Ano;Arquivado em;Total do mês'];
    sorted.forEach((entry) => {
      const monthYear = formatMonthYear(entry.year, entry.month);
      const total = entry.total.toFixed(2).replace('.', ',');
      rows.push(`${monthYear};${entry.archivedAt || entry.archivedDate ? formatArchivedAt(entry) : ''};${total}`);
    });

    const sum = history.reduce((acc, entry) => acc + entry.total, 0);
    const average = (sum / history.length).toFixed(2).replace('.', ',');
    rows.push(`Média geral;;${average}`);

    const date = new Date().toISOString().split('T')[0];
    downloadFile(`\uFEFF${rows.join('\r\n')}\r\n`, 'text/csv;charset=utf-8', `historico-compras-${date}.csv`);

    Swal.fire({
      icon: 'success',
      title: 'Exportado!',
      text: 'Arquivo CSV gerado com sucesso.',
      toast: true,
      position: 'top-end',
      showConfirmButton: false,
      timer: 2000,
    });
  }

  function csvText(value) {
    const text = String(value);
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function csvNumber(value) {
    return Number.isFinite(value) ? value.toFixed(2).replace('.', ',') : '';
  }

  function exportMonthToCSV(index) {
    const entry = history[index];
    if (!entry) return;

    const rows = ['Produto;Quantidade;Valor unitário (R$);Subtotal (R$);Pego;Incluído no total (R$)'];
    if (Array.isArray(entry.items)) {
      entry.items.forEach((item) => {
        const subtotal = Number.isFinite(item.pricePerUnit) ? item.boughtQuantity * item.pricePerUnit : null;
        const included = subtotal === null ? null : (entry.totalMode === 'allItems' || item.bought ? subtotal : 0);
        rows.push([
          csvText(item.name),
          String(item.boughtQuantity).replace('.', ','),
          csvNumber(item.pricePerUnit),
          csvNumber(subtotal),
          item.bought ? 'Sim' : 'Não',
          csvNumber(included),
        ].join(';'));
      });
    } else {
      rows.push('"Detalhes indisponíveis na versão anterior";;;;;');
    }
    rows.push(`Total do mês;;;;;${csvNumber(entry.total)}`);
    const month = `${entry.year}-${String(entry.month + 1).padStart(2, '0')}`;
    downloadFile(`\uFEFF${rows.join('\r\n')}\r\n`, 'text/csv;charset=utf-8', `compras-${month}.csv`);
  }

  async function exportHistoryToExcel() {
    if (history.length === 0) {
      Swal.fire({ icon: 'info', title: 'Sem dados', text: 'Arquive um mês antes de exportar para Excel.' });
      return;
    }
    if (typeof ExcelJS === 'undefined' || typeof MercadinhoExcel === 'undefined') {
      Swal.fire({ icon: 'error', title: 'Excel indisponível', text: 'Não foi possível carregar o gerador de planilhas. Verifique a conexão e tente novamente.' });
      return;
    }
    try {
      const workbook = MercadinhoExcel.createWorkbook(history, ExcelJS);
      const buffer = await workbook.xlsx.writeBuffer();
      const date = new Date().toISOString().split('T')[0];
      downloadFile(buffer, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', `compras-mensais-${date}.xlsx`);
    } catch (error) {
      console.error('Erro ao gerar planilha Excel.', error);
      Swal.fire({ icon: 'error', title: 'Falha na exportação', text: 'Não foi possível gerar a planilha Excel.' });
    }
  }

  // ----- Backup completo da lista atual e do histórico -----
  function exportBackup() {
    const backup = {
      format: 'mercadinho-do-mes',
      version: 1,
      exportedAt: new Date().toISOString(),
      currentMonth,
      history,
    };
    const date = new Date().toISOString().split('T')[0];
    downloadFile(JSON.stringify(backup, null, 2), 'application/json;charset=utf-8', `backup-mercadinho-${date}.json`);
  }

  function isValidBackup(backup) {
    const validMonth = (month) => month && Number.isInteger(month.year)
      && Number.isInteger(month.month) && month.month >= 0 && month.month <= 11;
    const validItem = (item) => item && (typeof item.id === 'string' || typeof item.id === 'number')
      && typeof item.name === 'string' && typeof item.bought === 'boolean'
      && Number.isFinite(item.boughtQuantity) && item.boughtQuantity >= 0
      && (item.pricePerUnit === null || (Number.isFinite(item.pricePerUnit) && item.pricePerUnit >= 0));

    return backup && backup.format === 'mercadinho-do-mes' && backup.version === 1
      && validMonth(backup.currentMonth) && Array.isArray(backup.currentMonth.items)
      && backup.currentMonth.items.every(validItem)
      && Array.isArray(backup.history)
      && backup.history.every((entry) => validMonth(entry)
        && Number.isFinite(entry.total) && entry.total >= 0
        && (entry.archivedAt === undefined || (typeof entry.archivedAt === 'string' && Number.isFinite(Date.parse(entry.archivedAt))))
        && (entry.archivedDate === undefined || (typeof entry.archivedDate === 'string' && isValidArchiveDate(entry.archivedDate)))
        && (entry.items === undefined || (Array.isArray(entry.items) && entry.items.every(validItem))));
  }

  async function importBackup() {
    const input = document.getElementById('backupFileInput');
    const file = input.files && input.files[0];
    if (!file) return;

    try {
      const backup = JSON.parse(await file.text());
      if (!isValidBackup(backup)) throw new Error('Arquivo de backup inválido ou incompatível.');

      const confirmation = await Swal.fire({
        title: 'Restaurar backup?',
        text: 'A lista atual e o histórico serão substituídos pelos dados deste arquivo.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Restaurar',
        cancelButtonText: 'Cancelar',
      });
      if (!confirmation.isConfirmed) return;

      const previousCurrent = localStorage.getItem('shoppingCurrentMonth');
      const previousHistory = localStorage.getItem('shoppingHistory');
      try {
        localStorage.setItem('shoppingHistory', JSON.stringify(backup.history));
        localStorage.setItem('shoppingCurrentMonth', JSON.stringify(backup.currentMonth));
      } catch (error) {
        for (const [key, value] of [
          ['shoppingHistory', previousHistory],
          ['shoppingCurrentMonth', previousCurrent],
        ]) {
          try {
            if (value === null) localStorage.removeItem(key);
            else localStorage.setItem(key, value);
          } catch (rollbackError) {
            console.error(`Não foi possível restaurar ${key}.`, rollbackError);
          }
        }
        throw new Error('Não foi possível salvar o backup no navegador.');
      }

      currentMonth = backup.currentMonth;
      history = backup.history;
      currentSearch = '';
      currentSort = 'default';
      document.getElementById('searchInput').value = '';
      document.getElementById('sortSelect').value = 'default';
      renderItems();
      renderHistory();
      Swal.fire({ icon: 'success', title: 'Backup restaurado!' });
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Falha ao restaurar', text: error.message });
    } finally {
      input.value = '';
    }
  }

  // ----- Inicialização -----
  document.addEventListener('DOMContentLoaded', function () {
    loadFromStorage();
    renderItems();
    renderHistory();

    // Enviar produto pelo botão ou pela tecla Enter
    document.getElementById('addItemForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const nameInput = document.getElementById('newItemName');
      const quantityInput = document.getElementById('newItemQuantity');
      const priceInput = document.getElementById('newItemPrice');
      if (addItem(nameInput.value, quantityInput.value, priceInput.value)) {
        nameInput.value = '';
        quantityInput.value = '1';
        priceInput.value = '';
        nameInput.focus();
      }
    });

    // Pesquisa e ordenação
    const searchInput = document.getElementById('searchInput');
    const sortSelect = document.getElementById('sortSelect');

    searchInput.addEventListener('input', (e) => {
      currentSearch = e.target.value;
      renderItems();
    });

    sortSelect.addEventListener('change', (e) => {
      currentSort = e.target.value;
      renderItems();
    });

    // Delegação de eventos para itens
    document.getElementById('itemsContainer').addEventListener('change', handleItemChange);
    document.getElementById('itemsContainer').addEventListener('click', (e) => {
      const target = e.target.closest('button');
      if (!target) return;

      if (target.classList.contains('delete-item')) {
        const id = target.dataset.id;
        deleteItem(id);
      } else if (target.classList.contains('edit-item')) {
        const id = target.dataset.id;
        const item = currentMonth.items.find((i) => i.id == id);
        if (item) {
          document.getElementById('editItemId').value = id;
          document.getElementById('editItemName').value = item.name;
          document.getElementById('editItemQuantity').value = String(item.boughtQuantity).replace('.', ',');
          document.getElementById('editItemPrice').value = Number.isFinite(item.pricePerUnit)
            ? item.pricePerUnit.toFixed(2).replace('.', ',') : '';
          const modal = new bootstrap.Modal(document.getElementById('editItemModal'));
          modal.show();
        }
      }
    });

    // Salvar edição do modal
    document.getElementById('saveEditBtn').addEventListener('click', () => {
      const id = document.getElementById('editItemId').value;
      const newName = document.getElementById('editItemName').value;
      const quantity = document.getElementById('editItemQuantity').value;
      const price = document.getElementById('editItemPrice').value;
      if (editItem(id, newName, quantity, price)) {
        bootstrap.Modal.getInstance(document.getElementById('editItemModal')).hide();
      }
    });

    // Arquivar mês
    document.getElementById('archiveMonthBtn').addEventListener('click', archiveMonth);
    document.getElementById('toggleHistoryChartBtn').addEventListener('click', toggleHistoryChart);

    // Histórico: consulta, correção de data, exportação mensal e exclusão
    document.getElementById('historyBody').addEventListener('click', (e) => {
      const btn = e.target.closest('button.view-history, button.edit-history-date, button.export-month-csv, button.delete-history');
      if (btn) {
        const index = Number(btn.dataset.index);
        if (btn.classList.contains('view-history')) {
          viewHistoryEntry(index);
        } else if (btn.classList.contains('edit-history-date')) {
          editHistoryDate(index);
        } else if (btn.classList.contains('export-month-csv')) {
          exportMonthToCSV(index);
        } else {
          deleteHistoryEntry(index);
        }
      }
    });

    document.getElementById('saveHistoryDateBtn').addEventListener('click', () => {
      if (saveHistoryDate()) {
        bootstrap.Modal.getInstance(document.getElementById('editHistoryDateModal')).hide();
      }
    });

    document.getElementById('exportHistoryBtn').addEventListener('click', exportHistoryToCSV);
    document.getElementById('exportExcelBtn').addEventListener('click', exportHistoryToExcel);
    document.getElementById('exportBackupBtn').addEventListener('click', exportBackup);
    document.getElementById('importBackupBtn').addEventListener('click', () => {
      document.getElementById('backupFileInput').click();
    });
    document.getElementById('backupFileInput').addEventListener('change', importBackup);

  });
})();
