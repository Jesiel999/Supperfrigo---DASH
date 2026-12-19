import { ColDef } from 'ag-grid-community';

export const categoriasNota = {
  veiculo: 'Veículo', pecas: 'Peças', uso_consumo: 'Uso e consumo', credito_debito: 'Crédito/débito',
} as const;

export type RegraFornecedor = {
  id?: number; nome: string; cnpj: string; categoria: keyof typeof categoriasNota; ativo: boolean | number;
  pessoa_id?: number | null;
};

export function correspondeBusca(busca: string, campos: ReadonlyArray<unknown>): boolean {
  const normalizar = (valor: unknown) => String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const termo = normalizar(busca.trim());
  if (!termo) return true;
  const cnpj = termo.replace(/[./-]/g, '');
  return campos.some(campo => normalizar(campo).includes(termo) || (/^(?:\d{11}|\d{14})$/.test(cnpj) && campo === cnpj));
}

export function colunaAcoes<T>(acoes: readonly { texto: string; executar: (registro: T) => void }[]): ColDef<T> {
  return {
    colId: 'acoes', headerName: 'Ações', width: acoes.length === 1 ? 110 : 245,
    pinned: 'right', sortable: false, filter: false, suppressSizeToFit: true,
    cellRenderer: ({ data }: { data?: T }) => {
      const grupo = document.createElement('div');
      grupo.style.cssText = 'display:flex;gap:6px;align-items:center;height:100%';
      if (!data) return grupo;
      for (const acao of acoes) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.textContent = acao.texto;
        botao.style.cssText = 'background:var(--card);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:4px 7px;font:inherit;cursor:pointer';
        botao.onclick = () => acao.executar(data);
        grupo.append(botao);
      }
      return grupo;
    },
    suppressKeyboardEvent: ({ event }) => {
      if (!(event.target instanceof HTMLElement)) return false;
      const cell = event.target.closest('.ag-cell');
      const botoes = Array.from(cell?.querySelectorAll('button') ?? []);
      if ((event.key === 'Enter' || event.key === ' ') && event.target === cell && botoes[0]) {
        event.preventDefault();
        botoes[0].focus();
        return true;
      }
      if (event.key === 'Enter' || event.key === ' ') return event.target instanceof HTMLButtonElement;
      if (event.key !== 'Tab') return false;
      const indice = botoes.findIndex(botao => botao === event.target);
      const proximo = botoes[indice + (event.shiftKey ? -1 : 1)];
      if (!proximo) return false;
      event.preventDefault();
      proximo.focus();
      return true;
    },
  };
}
