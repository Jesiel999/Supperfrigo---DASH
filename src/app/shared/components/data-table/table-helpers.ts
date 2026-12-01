import { ColDef, ValueFormatterParams } from 'ag-grid-community';

export function fmtData(valor: string | null | undefined): string {
  if (!valor) return '—';
  const parte = valor.split(' ')[0].split('T')[0];
  const [a, m, d] = parte.split('-');
  if (!a || !m || !d) return valor;
  return `${d}/${m}/${a}`;
}

export function fmtMoeda(v: number | null | undefined): string {
  return v == null
    ? ''
    : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function colTexto<T = any>(
  field: string,
  headerName: string,
  extra: ColDef<T> = {},
): ColDef<T> {
  return { field, headerName, ...extra } as ColDef<T>;
}

export function colNumero<T = any>(
  field: string,
  headerName: string,
  extra: ColDef<T> = {},
): ColDef<T> {
  return {
    field,
    headerName,
    type: 'numericColumn',
    filter: 'agNumberColumnFilter',
    ...extra,
  } as ColDef<T>;
}

export function colMoeda<T = any>(
  field: string,
  headerName: string,
  extra: ColDef<T> = {},
): ColDef<T> {
  return {
    field,
    headerName,
    type: 'numericColumn',
    filter: 'agNumberColumnFilter',
    valueFormatter: (p: ValueFormatterParams) => fmtMoeda(p.value),
    cellStyle: { fontFamily: "'JetBrains Mono', monospace", fontWeight: '600' },
    ...extra,
  } as ColDef<T>;
}

export function colData<T = any>(
  field: string,
  headerName: string,
  extra: ColDef<T> = {},
): ColDef<T> {
  return {
    field,
    headerName,
    valueFormatter: (p: ValueFormatterParams) => fmtData(p.value),
    getQuickFilterText: (p: any) => `${p.value ?? ''} ${fmtData(p.value)}`,
    ...extra,
  } as ColDef<T>;
}