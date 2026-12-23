export const DashboardColors = {
  danger: 'var(--neg)',
  warning: 'var(--chart-orange)',
  info: 'var(--info)',
  success: 'var(--pos)',
  neutral: 'var(--muted)',

  inadimplencia: {
    valor: 'var(--neg)',
    diasAtraso: 'var(--chart-orange)',
    vencido: 'var(--neg)',
    pago: 'var(--pos)',
  },

  pagar: {
    valor: 'var(--chart-orange)',
  },

  receber: {
    valor: 'var(--info)',
  },

  fcp: {
    valor_pagar: 'var(--chart-orange)',
    valor_receber: 'var(--info)',
    pago: 'var(--chart-orange)',
    vencido: 'var(--info)',
  },

  dre: {
    valor_pagar: 'var(--chart-orange)',
    valor_receber: 'var(--info)',
  },

  estoque: {
    valor: 'var(--info)',
  },

  tabela: {
    texto: 'var(--text)',
    muted: 'var(--muted)',
  }
} as const;
