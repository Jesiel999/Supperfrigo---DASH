export interface TaxaApiItem {
  codigo: number;
  id_empresa: number; 
  nome_empresa: string; 
  id_pessoa: number;
  nome_pessoa: string;
  valor_pendente: number;
  data_vencimento: string | null;
  dias_atraso: number; 
  status_financeiro: string; 
  numero_documento?: string;
  ordem?: number;
  descricao_forma_cobranca?: string;
  origem?: string;
  ultima_atualizacao: string | null;
}
