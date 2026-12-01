import { ColDef } from 'ag-grid-community';
import { TableColumnProvider } from '../table-column-provider';
import { CellFormatters } from '../cell-formatters';
import { PmrApiItem, PmpApiItem } from '../../../models/financeiro/financeiro.models';
import { DashboardColors } from '../../../config/dashboard-colors';

export class PmpColumnProviders implements TableColumnProvider<PmpApiItem> {
  getColunas(): ColDef<PmpApiItem>[] {
    return [
      { field: 'codigo_titulo', headerName: 'Código', width: 110, pinned: 'left' },
      { field: 'nome_empresa', headerName: 'Empresa', width: 150, pinned: 'left' },
      {
        field: 'nome_pessoa', headerName: 'Cliente', width: 400, pinned: 'left',
        cellRenderer: CellFormatters.nomeDestaqueCellRenderer<PmpApiItem>(),
      },
      { field: 'numero_documento', headerName: 'Documento', width: 170 },
      {
        field: 'valor_total', headerName: 'Valor esperado', width: 150, type: 'numericColumn',
        valueFormatter: CellFormatters.currencyValueFormatter<PmpApiItem>(),
        cellStyle: CellFormatters.currencyCellStyle(DashboardColors.pagar.valor),
      },
      {
        field: 'valor_pago', headerName: 'Valor Pago', width: 150, type: 'numericColumn',
        valueFormatter: CellFormatters.currencyValueFormatter<PmpApiItem>(),
        cellStyle: CellFormatters.currencyCellStyle(DashboardColors.pagar.valor),
      },
      {
        field: 'data_vencimento', headerName: 'Vencimento', width: 200, sort: 'asc',
        valueFormatter: CellFormatters.dataValueFormatter<PmpApiItem>(),
      },
      {
        field: 'data_baixa', headerName: 'Recebido em', width: 200,
        valueFormatter: CellFormatters.dataValueFormatter<PmpApiItem>(),
      },
      {
        field: 'status_financeiro', headerName: 'Status', width: 130,
        cellRenderer: CellFormatters.statusBadgeCellRenderer<PmpApiItem>({
          PAGO: 'background:rgba(52,211,153,.12);color:#34d399;border:1px solid rgba(52,211,153,.2)',
          ABERTO: 'background:rgba(100,116,139,.15);color:#cbd5e1;border:1px solid rgba(100,116,139,.3)',
          VENCIDO: 'background:rgba(244,63,94,.15);color:#f43f5e;border:1px solid rgba(244,63,94,.3)',
        }),
      },
    ];
  }

  getNomeArquivoExport(): string {
    return 'receber';
  }
}

export class PmrColumnProviders implements TableColumnProvider<PmrApiItem> {
  getColunas(): ColDef<PmrApiItem>[] {
    return [
      { field: 'codigo_titulo', headerName: 'Código', width: 110, pinned: 'left' },
      { field: 'nome_empresa', headerName: 'Empresa', width: 150, pinned: 'left' },
      {
        field: 'nome_pessoa', headerName: 'Fornecedor', width: 200, pinned: 'left',
        cellRenderer: CellFormatters.nomeDestaqueCellRenderer<PmrApiItem>(),
      },
      { field: 'numero_documento', headerName: 'Documento', width: 140 },
      {
        field: 'valor_total', headerName: 'Valor esperado', width: 150, type: 'numericColumn',
        valueFormatter: CellFormatters.currencyValueFormatter<PmrApiItem>(),
        cellStyle: CellFormatters.currencyCellStyle(DashboardColors.pagar.valor),
      },
      {
        field: 'valor_pago', headerName: 'Valor Pago', width: 150, type: 'numericColumn',
        valueFormatter: CellFormatters.currencyValueFormatter<PmrApiItem>(),
        cellStyle: CellFormatters.currencyCellStyle(DashboardColors.pagar.valor),
      },
      {
        field: 'data_vencimento', headerName: 'Vencimento', width: 120, sort: 'asc',
        valueFormatter: CellFormatters.dataValueFormatter<PmrApiItem>(),
      },
      {
        field: 'data_baixa', headerName: 'Pago em', width: 130,
        valueFormatter: CellFormatters.dataValueFormatter<PmrApiItem>(),
      },
      {
        field: 'status_financeiro', headerName: 'Status', width: 130,
        cellRenderer: CellFormatters.statusBadgeCellRenderer<PmrApiItem>({
          PAGO: 'background:rgba(52,211,153,.12);color:#34d399;border:1px solid rgba(52,211,153,.2)',
          ABERTO: 'background:rgba(100,116,139,.15);color:#cbd5e1;border:1px solid rgba(100,116,139,.3)',
          VENCIDO: 'background:rgba(244,63,94,.15);color:#f43f5e;border:1px solid rgba(244,63,94,.3)',
        }),
      },
    ];
  }

  getNomeArquivoExport(): string {
    return 'pagar';
  }
}