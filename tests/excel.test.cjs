const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createWorkbook } = require('../src/js/excel.js');

class Sheet {
  constructor(name) {
    this.name = name;
    this.cells = new Map();
    this.columns = new Map();
    this.rows = new Map();
    this.tables = [];
  }
  getCell(address) {
    if (!this.cells.has(address)) this.cells.set(address, {});
    return this.cells.get(address);
  }
  getColumn(address) {
    if (!this.columns.has(address)) this.columns.set(address, {});
    return this.columns.get(address);
  }
  getRow(number) {
    if (!this.rows.has(number)) this.rows.set(number, {});
    return this.rows.get(number);
  }
  addTable(table) { this.tables.push(table); }
}

class Workbook {
  constructor() {
    this.calcProperties = {};
    this.sheets = new Map();
  }
  addWorksheet(name) {
    const sheet = new Sheet(name);
    this.sheets.set(name, sheet);
    return sheet;
  }
  getWorksheet(name) { return this.sheets.get(name); }
}

test('Excel contém resumo, abas mensais, filtros e fórmulas editáveis', () => {
  const history = [
    { year: 2025, month: 3, total: 25 },
    { year: 2026, month: 11, total: 5, archivedAt: '2026-12-06T12:00:00', totalMode: 'allItems', items: [
      { name: 'Sabonete', boughtQuantity: 2, pricePerUnit: 2.5, bought: false },
    ] },
  ];
  const workbook = createWorkbook(history, { Workbook });
  const summary = workbook.getWorksheet('Resumo');
  const month = workbook.getWorksheet('M2026-12');

  assert.equal(workbook.calcProperties.fullCalcOnLoad, true);
  assert.equal(month.tables.length, 1);
  assert.equal(month.tables[0].columns[0].filterButton, true);
  assert.deepEqual(month.tables[0].rows[0].slice(0, 3), ['Sabonete', 2, 2.5]);
  assert.deepEqual(month.tables[0].rows[0][3], { formula: 'IF(D8="","",C8*D8)', result: 5 });
  assert.deepEqual(month.tables[0].rows[0][5], { formula: 'IF(E8="","",E8)', result: 5 });
  assert.equal(month.getCell('G5').value.result, 5);
  assert.equal(summary.getCell('C9').value.result, 5);
  assert.match(summary.getCell('D9').value, /06\/12\/2026/);
  assert.equal(summary.getCell('D8').value, 'Data não registrada');
  assert.equal(summary.getCell('C5').value.result, 30);
  assert.equal(workbook.getWorksheet('M2025-04').getCell('G5').value, 25);
});

test('meses antigos com itens usam apenas os marcados no total histórico', () => {
  const history = [{ year: 2026, month: 1, total: 5, items: [
    { name: 'Sabonete', boughtQuantity: 2, pricePerUnit: 2.5, bought: true },
    { name: 'Arroz', boughtQuantity: 1, pricePerUnit: 10, bought: false },
  ] }];
  const workbook = createWorkbook(history, { Workbook });
  const rows = workbook.getWorksheet('M2026-02').tables[0].rows;

  assert.equal(rows[0][5].result, 5);
  assert.equal(rows[1][5].result, 0);
  assert.equal(rows[1][5].formula, 'IF(E9="","",IF(F9="Sim",E9,0))');
});

test('Excel preserva preço vazio para preencher depois', () => {
  const history = [{ year: 2026, month: 11, total: 0, totalMode: 'allItems', items: [
    { name: 'Sabonete', boughtQuantity: 2, pricePerUnit: null, bought: false },
  ] }];
  const workbook = createWorkbook(history, { Workbook });
  const sheet = workbook.getWorksheet('M2026-12');
  const row = sheet.tables[0].rows[0];

  assert.equal(row[2], null);
  assert.equal(row[3].result, '');
  assert.equal(row[5].result, '');
  assert.equal(sheet.getCell('D8').dataValidation.allowBlank, true);
});

test('Excel usa a data preenchida manualmente em registro antigo', () => {
  const workbook = createWorkbook([
    { year: 2026, month: 4, total: 25, archivedDate: '2026-12-06' },
  ], { Workbook });

  assert.equal(workbook.getWorksheet('Resumo').getCell('D8').value, '06/12/2026');
  assert.match(workbook.getWorksheet('M2026-05').getCell('B4').value, /06\/12\/2026/);
});
