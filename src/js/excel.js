(function (root) {
  const moneyFormat = '"R$" #,##0.00';

  function monthName(year, month) {
    const name = new Date(year, month, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return name.charAt(0).toUpperCase() + name.slice(1);
  }

  function archiveDate(entry) {
    if (typeof entry.archivedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.archivedDate)) {
      const [year, month, day] = entry.archivedDate.split('-');
      return `${day}/${month}/${year}`;
    }
    if (!entry.archivedAt) return 'Data não registrada';
    const date = new Date(entry.archivedAt);
    if (Number.isNaN(date.getTime())) return 'Data não registrada';
    return `${date.toLocaleDateString('pt-BR')} às ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  }

  function createWorkbook(history, ExcelJS) {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Mercadinho do Mês';
    workbook.calcProperties.fullCalcOnLoad = true;

    const summary = workbook.addWorksheet('Resumo', {
      views: [{ state: 'frozen', xSplit: 2, ySplit: 7, showGridLines: false }],
    });
    summary.getColumn('A').width = 2;
    summary.getColumn('B').width = 25;
    summary.getColumn('C').width = 22;
    summary.getColumn('D').width = 25;
    summary.getCell('B2').value = 'Gastos por mês';
    summary.getCell('B2').font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF233B50' } };
    summary.getCell('B3').value = 'Resumo';
    summary.getCell('B7').value = 'Mês';
    summary.getCell('C7').value = 'Total do mês (R$)';
    summary.getCell('D7').value = 'Arquivado em';
    summary.getRow(7).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    summary.getRow(7).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF233B50' } };
    summary.getCell('B5').value = 'Total dos meses';
    summary.getCell('B5').font = { name: 'Arial', size: 10, bold: true };

    const sorted = [...history].sort((a, b) => a.year - b.year || a.month - b.month);
    const usedNames = new Set(['Resumo']);
    sorted.forEach((entry, index) => {
      const baseName = `M${entry.year}-${String(entry.month + 1).padStart(2, '0')}`;
      let sheetName = baseName;
      let suffix = 2;
      while (usedNames.has(sheetName)) sheetName = `${baseName}-${suffix++}`;
      usedNames.add(sheetName);

      const sheet = workbook.addWorksheet(sheetName, {
        views: [{ state: 'frozen', xSplit: 2, ySplit: 7, showGridLines: false }],
      });
      for (const [column, width] of [['A', 2], ['B', 34], ['C', 15], ['D', 22], ['E', 22], ['F', 12], ['G', 27]]) {
        sheet.getColumn(column).width = width;
      }
      sheet.getColumn('D').numFmt = moneyFormat;
      sheet.getColumn('E').numFmt = moneyFormat;
      sheet.getColumn('G').numFmt = moneyFormat;
      sheet.getCell('B2').value = `Compras de ${monthName(entry.year, entry.month)}`;
      sheet.getCell('B2').font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF233B50' } };
      sheet.getCell('B3').value = sheetName;
      sheet.getCell('B4').value = `Arquivado em: ${archiveDate(entry)}`;
      sheet.getCell('B5').value = 'Total do mês';
      sheet.getCell('B5').font = { name: 'Arial', size: 10, bold: true };
      sheet.getCell('G5').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF233B50' } };
      sheet.getCell('G5').numFmt = moneyFormat;

      if (Array.isArray(entry.items) && entry.items.length > 0) {
        const tableName = `Itens${index + 1}`;
        sheet.getCell('B6').value = 'Edite quantidade e valor unitário para atualizar os totais.';
        sheet.getCell('B6').font = { name: 'Arial', size: 10, italic: true };
        const rows = entry.items.map((item, itemIndex) => {
          const row = 8 + itemIndex;
          const subtotal = Number.isFinite(item.pricePerUnit)
            ? item.boughtQuantity * item.pricePerUnit : null;
          const included = entry.totalMode === 'allItems' || item.bought;
          return [
            item.name,
            item.boughtQuantity,
            item.pricePerUnit,
            { formula: `IF(D${row}="","",C${row}*D${row})`, result: subtotal === null ? '' : subtotal },
            item.bought ? 'Sim' : 'Não',
            {
              formula: entry.totalMode === 'allItems'
                ? `IF(E${row}="","",E${row})`
                : `IF(E${row}="","",IF(F${row}="Sim",E${row},0))`,
              result: subtotal === null ? '' : (included ? subtotal : 0),
            },
          ];
        });
        sheet.addTable({
          name: tableName,
          ref: 'B7',
          headerRow: true,
          totalsRow: false,
          style: { theme: 'TableStyleMedium2', showRowStripes: true },
          columns: [
            { name: 'Produto', filterButton: true },
            { name: 'Quantidade', filterButton: true },
            { name: 'Valor unitário (R$)', filterButton: true },
            { name: 'Subtotal (R$)', filterButton: true },
            { name: 'Pego', filterButton: true },
            { name: 'Valor no total', filterButton: true },
          ],
          rows,
        });
        sheet.getCell('G5').value = { formula: `SUM(${tableName}[Valor no total])`, result: entry.total };
        for (let row = 8; row < 8 + entry.items.length; row++) {
          const inputFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
          sheet.getCell(`C${row}`).fill = inputFill;
          sheet.getCell(`D${row}`).fill = inputFill;
          sheet.getCell(`C${row}`).dataValidation = {
            type: 'decimal', operator: 'greaterThan', formulae: [0], showErrorMessage: true,
            error: 'Informe uma quantidade maior que zero.',
          };
          sheet.getCell(`D${row}`).dataValidation = {
            type: 'decimal', operator: 'greaterThanOrEqual', formulae: [0], allowBlank: true, showErrorMessage: true,
            error: 'Informe um valor igual ou maior que zero.',
          };
          sheet.getCell(`F${row}`).dataValidation = {
            type: 'list', formulae: ['"Sim,Não"'], showErrorMessage: true,
            error: 'Escolha Sim ou Não.',
          };
        }
      } else {
        sheet.getCell('G5').value = entry.total;
        sheet.getCell('B8').value = Array.isArray(entry.items)
          ? 'Nenhum item registrado neste mês.'
          : 'Os itens deste mês não foram salvos na versão anterior.';
      }

      const summaryRow = 8 + index;
      summary.getCell(`B${summaryRow}`).value = monthName(entry.year, entry.month);
      summary.getCell(`C${summaryRow}`).value = { formula: `'${sheetName}'!G5`, result: entry.total };
      summary.getCell(`C${summaryRow}`).numFmt = moneyFormat;
      summary.getCell(`D${summaryRow}`).value = archiveDate(entry);
    });

    if (sorted.length > 0) {
      const lastRow = 7 + sorted.length;
      const total = sorted.reduce((sum, entry) => sum + entry.total, 0);
      summary.getCell('C5').value = { formula: `SUM(C8:C${lastRow})`, result: total };
      summary.autoFilter = `B7:D${lastRow}`;
    } else {
      summary.getCell('C5').value = 0;
    }
    summary.getCell('C5').numFmt = moneyFormat;
    summary.getCell('C5').font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF233B50' } };

    return workbook;
  }

  const api = { createWorkbook };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MercadinhoExcel = api;
})(typeof window !== 'undefined' ? window : globalThis);
