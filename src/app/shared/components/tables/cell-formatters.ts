import { ICellRendererParams, ValueFormatterParams, CellClassParams, ValueFormatterFunc } from 'ag-grid-community';
import { ValueFormatterFactory } from '../../formaters/value-formaters';

export class CellFormatters {
  static data(valor: string | null | undefined): string {
    if (!valor) return '—';
    const parte = valor.split(' ')[0].split('T')[0];
    const [a, m, d] = parte.split('-');
    if (!a || !m || !d) return valor;
    return `${d}/${m}/${a}`;
  }

  static currencyValueFormatter<T>(): (p: ValueFormatterParams<T, number>) => string {
    return (p) =>
      p.value != null
        ? p.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
        : '';
  }

  static currencyCellStyle(cor = 'var(--neg)') {
    return {
      fontFamily: "'JetBrains Mono', monospace",
      color: cor,
      fontWeight: '600',
    };
  }

  static dataValueFormatter<T>(): (p: ValueFormatterParams<T, string>) => string {
    return (p) => CellFormatters.data(p.value);
  }

  static diasAtrasoCellStyle<T>(): (p: CellClassParams<T, number>) => Record<string, string> {
    return (p) => {
      const value = Number(p.value ?? 0);
      const base = { fontFamily: "'JetBrains Mono', monospace" };

      if (value > 90) return { ...base, color: 'var(--neg)', fontWeight: '600' };
      if (value > 60) return { ...base, color: 'var(--chart-orange)', fontWeight: '500' };
      if (value > 30) return { ...base, color: 'var(--warn)', fontWeight: '400' };
      return { ...base, color: 'var(--muted)', fontWeight: '400' };
    };
  }

  static statusBadgeCellRenderer<T>(): (p: ICellRendererParams<T, string>) => HTMLElement {
    return ({ value }) => {
      const badge = document.createElement('span');
      const status = value?.trim().toUpperCase();
      badge.className = 'status-financeiro';
      if (status === 'PAGO') badge.classList.add('pago');
      if (status === 'VENCIDO') badge.classList.add('vencido');
      badge.textContent = value ?? '';
      return badge;
    };
  }

  static nomeDestaqueCellRenderer<T>(): (p: ICellRendererParams<T, string>) => HTMLElement {
    return ({ value }) => {
      const nome = document.createElement('span');
      nome.style.fontWeight = '500';
      nome.textContent = value ?? '';
      return nome;
    };
  }

  static numberValueFormatter<T>(): ValueFormatterFunc<T> {
    return (params: ValueFormatterParams<T>) => {
      const valor = Number(params.value);

      if (!Number.isFinite(valor)) {
        return '';
      }

      return ValueFormatterFactory
        .get('number')
        .format(valor);
    };
  }
}
