const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'index.js'), 'utf8');

function openApp({ current, history = [], confirmArchive = true, confirmRestore = true, failCurrentSave = false, excelRuntime = {}, chartRuntime = {}, today = { year: 2026, month: 11, day: 6 } }) {
  const storage = new Map([
    ['shoppingCurrentMonth', JSON.stringify(current)],
    ['shoppingHistory', JSON.stringify(history)],
  ]);
  const elements = new Map();
  const downloads = [];
  const alerts = [];
  let shouldFailCurrentSave = failCurrentSave;
  let onReady;
  const modal = { shown: false };

  function createElement(tagName = 'div') {
    return {
      tagName,
      children: [],
      textContent: '',
      dataset: {},
      style: {},
      attributes: {},
      get classList() { return { contains: (name) => (this.className || '').split(/\s+/).includes(name) }; },
      appendChild(child) { this.children.push(child); },
      replaceChildren() { this.children = []; },
      addEventListener(event, callback) { this[event] = callback; },
      setAttribute(name, value) { this.attributes[name] = value; },
      focus() {},
      click() { if (this.tagName === 'a') downloads.push({ filename: this.download, blob: blobs.get(this.href) }); },
      remove() {},
    };
  }

  const blobs = new Map();
  const URL = {
    createObjectURL(blob) {
      const url = `blob:${blobs.size}`;
      blobs.set(url, blob);
      return url;
    },
    revokeObjectURL(url) { blobs.delete(url); },
  };
  const document = {
    addEventListener(event, callback) {
      if (event === 'DOMContentLoaded') onReady = callback;
    },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, createElement());
      return elements.get(id);
    },
    createElement,
    body: createElement('body'),
    documentElement: { getAttribute() { return 'light'; }, setAttribute() {} },
  };
  const localStorage = {
    getItem(key) { return storage.get(key) ?? null; },
    setItem(key, value) {
      if (shouldFailCurrentSave && key === 'shoppingCurrentMonth') {
        shouldFailCurrentSave = false;
        throw new Error('Storage full');
      }
      storage.set(key, value);
    },
    removeItem(key) { storage.delete(key); },
  };
  const Swal = {
    fire(options) {
      alerts.push(options);
      if (options.title?.startsWith('Arquivar ')) {
        return Promise.resolve({ isConfirmed: confirmArchive });
      }
      if (options.title === 'Restaurar backup?') {
        return Promise.resolve({ isConfirmed: confirmRestore });
      }
      return Promise.resolve({ isConfirmed: true });
    },
  };
  const bootstrap = {
    Modal: class {
      show() { modal.shown = true; }
      static getInstance() { return { hide() {} }; }
    },
  };

  class TestDate extends Date {
    constructor(...args) {
      if (args.length === 0) super(today.year, today.month, today.day, 12);
      else super(...args);
    }
    static now() { return new Date(today.year, today.month, today.day, 12).getTime(); }
  }

  vm.runInNewContext(script, { document, localStorage, Swal, bootstrap, console, Date: TestDate, Blob, URL, setTimeout: (callback) => callback(), ...excelRuntime, ...chartRuntime });
  onReady();
  document.getElementById('newItemName');
  document.getElementById('newItemQuantity');
  document.getElementById('newItemPrice');
  return { storage, elements, modal, downloads, alerts };
}

const current = {
  year: 2026,
  month: 11,
  items: [
    { id: '1', name: 'Arroz', bought: true, boughtQuantity: 2, pricePerUnit: 5, createdAt: 1, boughtAt: 2 },
    { id: '2', name: 'Feijão', bought: false, boughtQuantity: 0, pricePerUnit: 0, createdAt: 3, boughtAt: null },
  ],
};

test('gráfico agrupa os gastos por mês e permite voltar à tabela', () => {
  const charts = [];
  let destroyed = 0;
  class Chart {
    constructor(canvas, config) { charts.push({ canvas, config }); }
    destroy() { destroyed += 1; }
  }
  const app = openApp({
    current,
    history: [
      { year: 2026, month: 10, total: 12.5 },
      { year: 2025, month: 2, total: 20 },
      { year: 2026, month: 10, total: 7.5 },
    ],
    chartRuntime: { Chart },
  });

  app.elements.get('toggleHistoryChartBtn').click();
  assert.equal(app.elements.get('historyTableView').hidden, true);
  assert.equal(app.elements.get('historyChartView').hidden, false);
  assert.equal(app.elements.get('toggleHistoryChartLabel').textContent, 'Voltar ao histórico');
  assert.equal(app.elements.get('toggleHistoryChartBtn').attributes['aria-pressed'], 'true');
  assert.equal(charts[0].config.type, 'bar');
  assert.deepEqual(Array.from(charts[0].config.data.datasets[0].data), [20, 20]);
  assert.match(charts[0].config.data.labels[0], /Março de 2025/);
  assert.match(charts[0].config.data.labels[1], /Novembro de 2026/);
  assert.match(app.elements.get('historyChartAccessibleData').children[1].textContent, /R\$\s20,00/);

  app.elements.get('toggleHistoryChartBtn').click();
  assert.equal(app.elements.get('historyTableView').hidden, false);
  assert.equal(app.elements.get('historyChartView').hidden, true);
  assert.equal(app.elements.get('toggleHistoryChartLabel').textContent, 'Gráfico de gastos');
  assert.equal(destroyed, 1);
});

test('gráfico vazio orienta o usuário e atualiza após arquivar', async () => {
  const charts = [];
  class Chart {
    constructor(canvas, config) { charts.push(config); }
    destroy() {}
  }
  const app = openApp({ current, chartRuntime: { Chart } });
  app.elements.get('toggleHistoryChartBtn').click();
  assert.equal(app.elements.get('historyChartContainer').hidden, true);
  assert.match(app.elements.get('historyChartMessage').textContent, /Nenhum mês arquivado/);
  assert.equal(charts.length, 0);

  await app.elements.get('archiveMonthBtn').click();
  assert.equal(app.elements.get('historyChartContainer').hidden, false);
  assert.equal(app.elements.get('historyChartMessage').hidden, true);
  assert.deepEqual(Array.from(charts[0].data.datasets[0].data), [10]);
});

test('arquiva os itens e permite consultar a lista após recarregar', async () => {
  const app = openApp({ current });
  await app.elements.get('archiveMonthBtn').click();

  const savedHistory = JSON.parse(app.storage.get('shoppingHistory'));
  assert.equal(savedHistory[0].total, 10);
  assert.equal(new Date(savedHistory[0].archivedAt).getDate(), 6);
  assert.deepEqual(savedHistory[0].items, current.items);
  const nextMonth = JSON.parse(app.storage.get('shoppingCurrentMonth'));
  assert.deepEqual({ year: nextMonth.year, month: nextMonth.month, items: nextMonth.items }, { year: 2026, month: 11, items: [] });

  const reloaded = openApp({ current: JSON.parse(app.storage.get('shoppingCurrentMonth')), history: savedHistory });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'view-history' } };
  reloaded.elements.get('historyBody').click({ target: { closest: () => button } });

  assert.equal(reloaded.modal.shown, true);
  assert.match(reloaded.elements.get('historyBody').innerHTML, /Dezembro de 2026.*06\/12\/2026/s);
  const details = reloaded.elements.get('historyDetailsBody').children;
  assert.match(details[0].textContent, /Arquivado em: 06\/12\/2026/);
  assert.match(details[1].children[0].textContent, /Arroz.*2.*R\$\s*5,00.*R\$\s*10,00/);
  assert.match(details[1].children[1].textContent, /Feijão.*Não pego/);
});

test('arquiva no mês do calendário mesmo que a lista salva esteja em maio', async () => {
  const app = openApp({ current: { ...current, year: 2026, month: 4 } });
  await app.elements.get('archiveMonthBtn').click();

  assert.equal(app.alerts[0].title, 'Arquivar Dezembro de 2026?');
  assert.deepEqual(
    JSON.parse(app.storage.get('shoppingHistory')).map(({ year, month }) => ({ year, month })),
    [{ year: 2026, month: 11 }],
  );
  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), { year: 2026, month: 11, items: [] });

  await app.elements.get('archiveMonthBtn').click();
  assert.equal(app.alerts[2].title, 'Arquivar Dezembro de 2026?');
});

test('virada do ano usa janeiro atual em vez de avançar o mês salvo', async () => {
  const app = openApp({ current, today: { year: 2027, month: 0, day: 3 } });
  await app.elements.get('archiveMonthBtn').click();

  assert.equal(app.alerts[0].title, 'Arquivar Janeiro de 2027?');
  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), { year: 2027, month: 0, items: [] });
  assert.deepEqual(
    JSON.parse(app.storage.get('shoppingHistory')).map(({ year, month }) => ({ year, month })),
    [{ year: 2027, month: 0 }],
  );
});

test('cancelamento mantém o mês e o histórico', async () => {
  const app = openApp({ current, confirmArchive: false });
  await app.elements.get('archiveMonthBtn').click();

  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), current);
  assert.deepEqual(JSON.parse(app.storage.get('shoppingHistory')), []);
});

test('falha ao salvar o novo mês mantém os dados anteriores', async () => {
  const app = openApp({ current, failCurrentSave: true });
  await app.elements.get('archiveMonthBtn').click();

  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), current);
  assert.deepEqual(JSON.parse(app.storage.get('shoppingHistory')), []);
});

test('registros antigos informam que os itens não foram salvos', () => {
  const app = openApp({ current, history: [{ year: 2025, month: 3, total: 25 }] });
  assert.match(app.elements.get('historyBody').innerHTML, /Abril de 2025.*Data não registrada/s);
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'view-history' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });

  assert.match(app.elements.get('historyDetailsBody').children[1].textContent, /não foram salvos/);
});

test('permite corrigir o mês de um registro antigo sem inventar a data', async () => {
  const original = { year: 2026, month: 4, total: 25, items: [current.items[0]] };
  const charts = [];
  class Chart {
    constructor(canvas, config) { charts.push(config); }
    destroy() {}
  }
  const app = openApp({ current, history: [original], chartRuntime: { Chart } });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'edit-history-date' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });

  assert.equal(app.elements.get('historyEditMonth').value, '2026-05');
  assert.equal(app.elements.get('historyEditDate').value, '');
  app.elements.get('historyEditMonth').value = '2026-12';
  app.elements.get('saveHistoryDateBtn').click();

  const corrected = JSON.parse(app.storage.get('shoppingHistory'))[0];
  assert.equal(corrected.year, 2026);
  assert.equal(corrected.month, 11);
  assert.equal(corrected.archivedDate, undefined);
  assert.equal(corrected.total, 25);
  assert.deepEqual(corrected.items, original.items);
  assert.match(app.elements.get('historyBody').innerHTML, /Dezembro de 2026.*Data não registrada/s);

  app.elements.get('exportHistoryBtn').click();
  const csv = await app.downloads[0].blob.text();
  assert.match(csv, /Dezembro de 2026;;25,00/);

  app.elements.get('toggleHistoryChartBtn').click();
  assert.match(charts[0].data.labels[0], /Dezembro de 2026/);
});

test('data antiga informada manualmente aparece no histórico e no CSV', async () => {
  const app = openApp({ current, history: [{ year: 2026, month: 4, total: 25 }] });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'edit-history-date' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });
  app.elements.get('historyEditMonth').value = '2026-05';
  app.elements.get('historyEditDate').value = '2026-12-06';
  app.elements.get('saveHistoryDateBtn').click();

  const corrected = JSON.parse(app.storage.get('shoppingHistory'))[0];
  assert.equal(corrected.month, 4);
  assert.equal(corrected.archivedDate, '2026-12-06');
  assert.match(app.elements.get('historyBody').innerHTML, /Maio de 2026.*06\/12\/2026/s);
  app.elements.get('exportHistoryBtn').click();
  assert.match(await app.downloads[0].blob.text(), /Maio de 2026;06\/12\/2026;25,00/);

  app.elements.get('exportBackupBtn').click();
  const backup = JSON.parse(await app.downloads[1].blob.text());
  assert.equal(backup.history[0].archivedDate, '2026-12-06');
});

test('correção recusa datas impossíveis sem alterar o histórico', () => {
  const original = [{ year: 2026, month: 4, total: 25 }];
  const app = openApp({ current, history: original });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'edit-history-date' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });
  app.elements.get('historyEditMonth').value = '2026-12';
  app.elements.get('historyEditDate').value = '2026-02-30';
  app.elements.get('saveHistoryDateBtn').click();

  assert.deepEqual(JSON.parse(app.storage.get('shoppingHistory')), original);
  assert.ok(app.alerts.some((alert) => alert.title === 'Data inválida'));
});

test('corrigir só o mês preserva o horário já registrado', () => {
  const archivedAt = '2026-12-06T15:00:00.000Z';
  const app = openApp({ current, history: [{ year: 2026, month: 11, total: 10, archivedAt }] });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'edit-history-date' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });
  app.elements.get('historyEditMonth').value = '2026-11';
  app.elements.get('saveHistoryDateBtn').click();

  const corrected = JSON.parse(app.storage.get('shoppingHistory'))[0];
  assert.equal(corrected.month, 10);
  assert.equal(corrected.archivedAt, archivedAt);
  assert.equal(corrected.archivedDate, undefined);
});

test('nome com HTML é exibido como texto ao carregar e ao adicionar', () => {
  const payload = '<img src=x onerror=alert(1)>';
  const initial = { ...current, items: [{ ...current.items[0], name: payload }] };
  const app = openApp({ current: initial });

  function descendants(node) {
    return [node, ...node.children.flatMap(descendants)];
  }

  const container = app.elements.get('itemsContainer');
  assert.ok(descendants(container).some((node) => node.textContent === payload));
  assert.ok(descendants(container).every((node) => node.tagName !== 'img'));

  app.elements.get('newItemName').value = payload;
  app.elements.get('newItemQuantity').value = '2';
  app.elements.get('newItemPrice').value = '5,50';
  app.elements.get('addItemForm').submit({ preventDefault() {} });
  assert.equal(descendants(container).filter((node) => node.textContent === payload).length, 2);
  assert.ok(descendants(container).every((node) => node.tagName !== 'img'));
});

test('edição do nome mantém o texto literal e os botões da lista funcionam', () => {
  const app = openApp({ current });
  const payload = '<svg onload=alert(1)>';
  const container = app.elements.get('itemsContainer');
  const row = container.children[0];
  const actions = row.children[0].children[3];
  const editButton = actions.children[0];

  assert.equal(editButton.dataset.id, '1');
  container.click({ target: { closest: () => editButton } });
  assert.equal(app.elements.get('editItemName').value, 'Arroz');
  app.elements.get('editItemName').value = payload;
  app.elements.get('editItemQuantity').value = '3';
  app.elements.get('editItemPrice').value = '7,50';
  app.elements.get('saveEditBtn').click();

  const item = JSON.parse(app.storage.get('shoppingCurrentMonth')).items[0];
  assert.equal(item.name, payload);
  assert.equal(item.boughtQuantity, 3);
  assert.equal(item.pricePerUnit, 7.5);
  assert.equal(container.children[0].children[0].children[0].children[0].textContent, payload);
  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 22,50');
});

test('compras repetidas somam subtotais de preços diferentes mesmo sem marcar Pego', () => {
  const app = openApp({ current: { year: 2026, month: 11, items: [] } });
  const form = app.elements.get('addItemForm');
  for (const [quantity, price] of [['2', '5,00'], ['3', '7,50']]) {
    app.elements.get('newItemName').value = 'Arroz';
    app.elements.get('newItemQuantity').value = quantity;
    app.elements.get('newItemPrice').value = price;
    form.submit({ preventDefault() {} });
  }

  const container = app.elements.get('itemsContainer');
  const rows = container.children;
  assert.equal(rows.length, 2);
  assert.match(rows[0].children[0].children[2].children[0].children[1].textContent, /10,00/);
  assert.match(rows[1].children[0].children[2].children[0].children[1].textContent, /22,50/);
  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 32,50');

  for (let index = 0; index < 2; index++) {
    const checkbox = container.children[index].children[0].children[1].children[0].children[0];
    checkbox.checked = true;
    container.change({ target: checkbox });
  }
  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 32,50');

  const firstCheckbox = container.children[0].children[0].children[1].children[0].children[0];
  firstCheckbox.checked = false;
  container.change({ target: firstCheckbox });
  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 32,50');
  const saved = JSON.parse(app.storage.get('shoppingCurrentMonth')).items;
  assert.equal(saved[0].boughtQuantity, 2);
  assert.equal(saved[0].pricePerUnit, 5);
});

test('produto pode ser adicionado sem preço e atualizado no mercado', () => {
  const app = openApp({ current: { year: 2026, month: 11, items: [] } });
  app.elements.get('newItemName').value = 'Sabonete';
  app.elements.get('newItemQuantity').value = '2';
  app.elements.get('newItemPrice').value = '';
  app.elements.get('addItemForm').submit({ preventDefault() {} });

  const container = app.elements.get('itemsContainer');
  assert.equal(JSON.parse(app.storage.get('shoppingCurrentMonth')).items[0].pricePerUnit, null);
  assert.match(container.children[0].children[0].children[2].children[0].children[0].textContent, /preço pendente/);
  assert.equal(app.elements.get('totalLabel').textContent, 'Total informado:');
  assert.match(app.elements.get('pendingPricesMessage').textContent, /1 produto sem preço/);

  const checkbox = container.children[0].children[0].children[1].children[0].children[0];
  checkbox.checked = true;
  container.change({ target: checkbox });
  assert.equal(container.children[0].children[0].children[1].children[0].children[0].checked, true);

  const editButton = container.children[0].children[0].children[3].children[0];
  container.click({ target: { closest: () => editButton } });
  assert.equal(app.elements.get('editItemPrice').value, '');
  app.elements.get('editItemPrice').value = '2,50';
  app.elements.get('saveEditBtn').click();

  assert.equal(JSON.parse(app.storage.get('shoppingCurrentMonth')).items[0].pricePerUnit, 2.5);
  assert.equal(JSON.parse(app.storage.get('shoppingCurrentMonth')).items[0].bought, true);
  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 5,00');
  assert.equal(app.elements.get('totalLabel').textContent, 'Total a pagar:');
  assert.equal(app.elements.get('pendingPricesMessage').textContent, '');
});

test('arquivamento avisa sobre preço pendente e CSV mantém a célula vazia', async () => {
  const unpriced = { ...current.items[0], pricePerUnit: null, bought: false };
  const app = openApp({ current: { ...current, items: [unpriced] } });
  await app.elements.get('archiveMonthBtn').click();

  assert.match(app.alerts[0].text, /1 produto está sem preço/);
  const archived = JSON.parse(app.storage.get('shoppingHistory'))[0];
  assert.equal(archived.total, 0);
  assert.equal(archived.items[0].pricePerUnit, null);

  const viewButton = { dataset: { index: '0' }, classList: { contains: (name) => name === 'view-history' } };
  app.elements.get('historyBody').click({ target: { closest: () => viewButton } });
  assert.match(app.elements.get('historyDetailsBody').children[1].children[0].textContent, /preço pendente/);

  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'export-month-csv' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });
  const csv = await app.downloads[0].blob.text();
  assert.match(csv, /"Arroz";2;;;Não;/);
});

test('cadastro exige quantidade e valor válidos', () => {
  const app = openApp({ current: { year: 2026, month: 11, items: [] } });
  app.elements.get('newItemName').value = 'Arroz';
  app.elements.get('newItemQuantity').value = '0';
  app.elements.get('newItemPrice').value = '5,00';
  app.elements.get('addItemForm').submit({ preventDefault() {} });
  assert.equal(JSON.parse(app.storage.get('shoppingCurrentMonth')).items.length, 0);

  app.elements.get('newItemQuantity').value = '2';
  app.elements.get('newItemPrice').value = 'abc';
  app.elements.get('addItemForm').submit({ preventDefault() {} });
  assert.equal(JSON.parse(app.storage.get('shoppingCurrentMonth')).items.length, 0);
});

test('item antigo sem quantidade precisa ser editado antes de marcar como pego', () => {
  const app = openApp({ current });
  const container = app.elements.get('itemsContainer');
  const checkbox = container.children[1].children[0].children[1].children[0].children[0];
  checkbox.checked = true;
  container.change({ target: checkbox });

  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 10,00');
  assert.equal(container.children[1].children[0].children[1].children[0].children[0].checked, false);
  assert.ok(app.alerts.some((alert) => alert.title === 'Edite o item'));
});

test('arquivar inclui todos os produtos no total do mês e limpa a lista', async () => {
  const withUnpicked = { ...current, items: [current.items[0], { ...current.items[1], boughtQuantity: 2, pricePerUnit: 2.5 }] };
  const app = openApp({ current: withUnpicked });
  assert.equal(app.elements.get('totalAmount').textContent, 'R$ 15,00');
  await app.elements.get('archiveMonthBtn').click();

  const archived = JSON.parse(app.storage.get('shoppingHistory'))[0];
  assert.equal(archived.total, 15);
  assert.equal(archived.totalMode, 'allItems');
  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')).items, []);
});

test('CSV contém números utilizáveis em planilhas pt-BR', async () => {
  const history = [{ year: 2026, month: 10, total: 12.5 }, { year: 2026, month: 11, total: 20 }];
  const app = openApp({ current, history });
  app.elements.get('exportHistoryBtn').click();

  const csv = await app.downloads[0].blob.text();
  const bytes = new Uint8Array(await app.downloads[0].blob.arrayBuffer());
  assert.match(app.downloads[0].filename, /\.csv$/);
  assert.deepEqual(Array.from(bytes.slice(0, 3)), [0xef, 0xbb, 0xbf]);
  assert.equal(csv, 'Mês/Ano;Arquivado em;Total do mês\r\nDezembro de 2026;;20,00\r\nNovembro de 2026;;12,50\r\nMédia geral;;16,25\r\n');
  assert.ok(!csv.includes('R$'));
});

test('CSV mensal contém produtos e valor arquivado', async () => {
  const items = [current.items[0], { ...current.items[1], name: '=SOMA(1+1)', boughtQuantity: 2, pricePerUnit: 2.5 }];
  const app = openApp({ current, history: [{ year: 2026, month: 11, total: 15, totalMode: 'allItems', items }] });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'export-month-csv' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });

  assert.equal(app.downloads[0].filename, 'compras-2026-12.csv');
  const csv = await app.downloads[0].blob.text();
  assert.match(csv, /"Arroz";2;5,00;10,00;Sim;10,00/);
  assert.match(csv, /"'=SOMA\(1\+1\)";2;2,50;5,00;Não;5,00/);
  assert.match(csv, /Total do mês;;;;;15,00/);
});

test('CSV de mês antigo mantém o total sem inventar produtos', async () => {
  const app = openApp({ current, history: [{ year: 2025, month: 3, total: 25 }] });
  const button = { dataset: { index: '0' }, classList: { contains: (name) => name === 'export-month-csv' } };
  app.elements.get('historyBody').click({ target: { closest: () => button } });

  const csv = await app.downloads[0].blob.text();
  assert.match(csv, /Detalhes indisponíveis na versão anterior/);
  assert.match(csv, /Total do mês;;;;;25,00/);
});

test('botão Excel baixa a pasta de trabalho gerada', async () => {
  const history = [{ year: 2026, month: 11, total: 5, totalMode: 'allItems', items: current.items }];
  let passedHistory;
  const excelRuntime = {
    ExcelJS: {},
    MercadinhoExcel: {
      createWorkbook(entries) {
        passedHistory = entries;
        return { xlsx: { writeBuffer: async () => new Uint8Array([0x50, 0x4b]) } };
      },
    },
  };
  const app = openApp({ current, history, excelRuntime });
  await app.elements.get('exportExcelBtn').click();

  assert.equal(passedHistory.length, 1);
  assert.match(app.downloads[0].filename, /^compras-mensais-.*\.xlsx$/);
  assert.deepEqual(Array.from(new Uint8Array(await app.downloads[0].blob.arrayBuffer())), [0x50, 0x4b]);
});

test('backup JSON preserva a lista atual e os itens arquivados', async () => {
  const history = [{ year: 2025, month: 3, total: 10, items: current.items }];
  const app = openApp({ current, history });
  app.elements.get('exportBackupBtn').click();

  const backup = JSON.parse(await app.downloads[0].blob.text());
  assert.equal(backup.format, 'mercadinho-do-mes');
  assert.equal(backup.version, 1);
  assert.deepEqual(backup.currentMonth, current);
  assert.deepEqual(backup.history, history);
});

test('restaurar backup substitui os dados somente após confirmação', async () => {
  const backup = {
    format: 'mercadinho-do-mes', version: 1,
    currentMonth: { year: 2027, month: 0, items: [] },
    history: [{ year: 2026, month: 11, total: 10, items: current.items }],
  };
  const app = openApp({ current });
  const input = app.elements.get('backupFileInput');
  input.files = [{ text: async () => JSON.stringify(backup) }];
  await input.change();

  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), backup.currentMonth);
  assert.deepEqual(JSON.parse(app.storage.get('shoppingHistory')), backup.history);
  assert.equal(input.value, '');
  assert.match(app.elements.get('itemsContainer').children[0].textContent, /Nenhum item/);
});

test('backup aceita produto sem preço e mantém o total parcial', async () => {
  const backup = {
    format: 'mercadinho-do-mes', version: 1,
    currentMonth: { year: 2026, month: 11, items: [{ ...current.items[0], pricePerUnit: null }] },
    history: [],
  };
  const app = openApp({ current });
  const input = app.elements.get('backupFileInput');
  input.files = [{ text: async () => JSON.stringify(backup) }];
  await input.change();

  assert.equal(JSON.parse(app.storage.get('shoppingCurrentMonth')).items[0].pricePerUnit, null);
  assert.equal(app.elements.get('totalLabel').textContent, 'Total informado:');
  assert.match(app.elements.get('pendingPricesMessage').textContent, /1 produto sem preço/);
});

test('cancelar ou selecionar backup inválido mantém os dados', async () => {
  const backup = { format: 'mercadinho-do-mes', version: 1, currentMonth: { year: 2027, month: 0, items: [] }, history: [] };
  const app = openApp({ current, confirmRestore: false });
  const input = app.elements.get('backupFileInput');
  input.files = [{ text: async () => JSON.stringify(backup) }];
  await input.change();
  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), current);

  input.files = [{ text: async () => '{"history":[]}' }];
  await input.change();
  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), current);
  assert.ok(app.alerts.some((alert) => alert.title === 'Falha ao restaurar'));
});

test('falha de armazenamento durante restauração mantém os dados anteriores', async () => {
  const backup = {
    format: 'mercadinho-do-mes', version: 1,
    currentMonth: { year: 2027, month: 0, items: [] },
    history: [{ year: 2025, month: 3, total: 25 }],
  };
  const app = openApp({ current, failCurrentSave: true });
  const input = app.elements.get('backupFileInput');
  input.files = [{ text: async () => JSON.stringify(backup) }];
  await input.change();

  assert.deepEqual(JSON.parse(app.storage.get('shoppingCurrentMonth')), current);
  assert.deepEqual(JSON.parse(app.storage.get('shoppingHistory')), []);
  assert.ok(app.alerts.some((alert) => alert.title === 'Falha ao restaurar'));
});
