
export interface TaxaApiItem {
  codigo: number;
  id_empresa: number; 
  nome_empresa: string; 
  id_pessoa: number;
  nome_pessoa: string;
  valor_baixa: number;
  valor_pendente: number;
  valor_total: number; 
  data_vencimento: string;
  dias_atraso: number; 
  status_financeiro: string; 
  data_baixa?: string | null;
  numero_documento?: string;
  ordem?: number;
  descricao_forma_cobranca?: string;
  origem?: string;
  valor_pago?: number | null;
  data_movimentacao?: string | null;
  ultima_atualizacao: string | null;
}

export interface KpiTaxaValores {
  valorEsperado: number;
  valorRealizado: number;
  valorTotal: number;
  variacaoEsperado: number;
  variacaoRealizado: number;
  variacaoTotal: number;
}

export interface RankingTaxaEmpresa {
  nome: string;
  valorEsperado: number;
  valorRealizado: number;
  taxaEsperado: number;
  percentualDoTotal: number;
}

export interface AgrupamentoTaxaPorCliente {
  codigo: number;

  nomePessoa: string;
  nomeEmpresa: string;

  numeroDocumento?: string;
  ordem?: number;
  origem?: string;
  formaCobranca?: string;
  statusFinanceiro?: string;

  dataVencimento?: string;
  dataBaixa?: string | null;
  dataMovimentacao?: string | null;

  label: string;

  valorEsperado: number;
  valorPago: number;
  taxaPagamento: number;
  percentualDoTotal: number;
}

export interface AgrupamentoTaxaPorFornecedor {
  codigo: number;

  nomePessoa: string;
  nomeEmpresa: string;

  numeroDocumento?: string;
  ordem?: number;
  origem?: string;
  formaCobranca?: string;
  statusFinanceiro?: string;

  dataVencimento?: string;
  dataBaixa?: string | null;
  dataMovimentacao?: string | null;

  label: string;

  valorEsperado: number;
  valorPago: number;
  taxaPagamento: number;
  percentualDoTotal: number;
}