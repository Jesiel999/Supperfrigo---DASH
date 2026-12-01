
import { ColDef, ColDefField } from 'ag-grid-community';

export type DataTableFormat =
  | 'currency'
  | 'date'
  | 'number'
  | 'percent'
  | 'text';

export interface DataTableColumn<T> {
  field: ColDefField<T>;
  headerName: string;

  width?: number;
  minWidth?: number;
  maxWidth?: number;
  flex?: number;

  pinned?: 'left' | 'right';

  sortable?: boolean;
  filter?: boolean;
  resizable?: boolean;
  hide?: boolean;

  type?: string;
  format?: DataTableFormat;

  align?: 'left' | 'center' | 'right';

  cellStyle?: ColDef<T>['cellStyle'];

  valueFormatter?: (
    value: unknown,
    row: T
  ) => string;
}

export interface DataTableConfig<T> {
  columns: DataTableColumn<T>[];

  title?: string;

  pageSize?: number;
  pageSizeSelector?: number[];

  height?: string;

  showSearch?: boolean;
  showExport?: boolean;
  showCount?: boolean;

  exportFileName?: string;

  defaultSort?: {
    field: ColDefField<T>;
    direction: 'asc' | 'desc';
  };
}
