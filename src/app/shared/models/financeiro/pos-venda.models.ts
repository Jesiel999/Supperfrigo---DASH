export type GranularidadePosVenda = 'dia' | 'mes';

export interface PosVendaGerencialFiltros {
  inicio: string;
  fim: string;
  id_empresa?: readonly number[];
  sem_empresas?: boolean;
  granularidade?: GranularidadePosVenda;
}

export interface PosVendaSeriePonto {
  data: string;
  pecas: number;
  servicos: number;
}

export interface PosVendaComissao {
  tenant_id: number;
  id: number | string | null;
  nome: string | null;
  pecas: number | null;
  servicos: number | null;
  total: number | null;
}

export interface PosVendaOrdemAberta {
  tenant_id: number;
  id_empresa: number | string;
  codigo: number;
  tipo: number;
  numero: number | string | null;
  situacao: string | null;
  data_entrada: string | null;
  consultor_id: number | null;
}

export interface PosVendaGerencial {
  periodo: { inicio: string; fim: string; granularidade: GranularidadePosVenda };
  resumo: {
    os_abertas: number;
    documentos_faturados: number;
    pecas: number;
    servicos: number;
    faturamento: number;
    faturados_sem_data: number;
    os_status_indefinido: number;
  };
  serie: PosVendaSeriePonto[];
  comissoes: {
    acesso?: 'total' | 'parcial' | 'restrito';
    mecanicos: PosVendaComissao[];
    consultores: PosVendaComissao[];
  };
  ordens_abertas: PosVendaOrdemAberta[];
  empresas: Array<{ id_empresa: string | number; nome: string | null }>;
}
