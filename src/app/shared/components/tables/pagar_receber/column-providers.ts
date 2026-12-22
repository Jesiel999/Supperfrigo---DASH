import { ColDef } from 'ag-grid-community';
import { TableColumnProvider } from '../table-column-provider';
import { CellFormatters } from '../cell-formatters';
import { TaxaApiItem } from '../../../models/financeiro/taxa.models';
import { DashboardColors } from '../../../config/dashboard-colors';

export class TaxaRecebimentoColumnProvider implements TableColumnProvider<TaxaApiItem> {
  getColunas(): ColDef<TaxaApiItem>[] {
    return [
      { field: 'codigo', headerName: 'Código', width: 110, pinned: 'left' },
      { field: 'nome_empresa', headerName: 'Empresa', width: 150, pinned: 'left' },
      {
        field: 'nome_pessoa', headerName: 'Cliente', width: 400, pinned: 'left',
        cellRenderer: CellFormatters.nomeDestaqueCellRenderer<TaxaApiItem>(),
      },
      { field: 'numero_documento', headerName: 'Documento', width: 170 },
      { field: 'origem', headerName: 'Origem', width: 130 },
      { field: 'descricao_forma_cobranca', headerName: 'Cobrança', width: 150 },
      {
        field: 'valor_pendente', headerName: 'Saldo a Receber', width: 150, type: 'numericColumn',
        valueFormatter: CellFormatters.currencyValueFormatter<TaxaApiItem>(),
        cellStyle: CellFormatters.currencyCellStyle(DashboardColors.receber.valor),
      },
      {
        field: 'data_vencimento', headerName: 'Vencimento', width: 200, sort: 'asc',
        valueFormatter: CellFormatters.dataValueFormatter<TaxaApiItem>(),
      },
      {
        field: 'status_financeiro', headerName: 'Status', width: 130,
        cellRenderer: CellFormatters.statusBadgeCellRenderer<TaxaApiItem>({
          'EM ABERTO': 'background:rgba(100,116,139,.15);color:#cbd5e1;border:1px solid rgba(100,116,139,.3)',
          VENCIDO: 'background:rgba(244,63,94,.15);color:#f43f5e;border:1px solid rgba(244,63,94,.3)',
        }),
      },
    ];
  }

  getNomeArquivoExport(): string {
    return 'receber';
  }
}
