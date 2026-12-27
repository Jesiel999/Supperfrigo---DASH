export type ParametrosComerciais = Record<string,string|number|boolean|number[]>;
export type Medidas = Record<string, number|null>;
export interface GrupoComercial {
  codigo: number|string|null;
  nome?: string|null;
  tenant_id?: number;
  total: number;
  abertas: number;
  fechadas: number;
  canceladas: number;
  veiculos?: number;
  vendas: number|null;
  compras: number|null;
  conversao: number|null;
}
export interface EventoComercial {
  inicio: string;
  fim: string;
  criadas: number;
  finalizadas: number;
  canceladas: number;
}
export interface PainelComercial {
  atual: Medidas;
  anterior: Medidas;
  variacoes: Medidas;
  inicio_anterior: string;
  fim_anterior: string;
  sincronizacao: {tenant_id:number; status:string; inicio:string|null; sucesso:string|null; atrasada:number}[];
  evolucao: EventoComercial[];
  situacoes: GrupoComercial[];
  operacoes: GrupoComercial[];
  empresas: GrupoComercial[];
  vendedores: GrupoComercial[];
}
export interface Veiculo {
  placa: string|null;
  chassi: string|null;
  operacao: string;
  valor: number|null;
}
export interface Negociacao extends Veiculo {
  tenant_id: number;
  codigo_empresa: number;
  empresa: string|null;
  codigo_negociacao: number;
  nome_cliente: string|null;
  codigo_cliente: number|null;
  documento_cliente: string|null;
  nome_vendedor: string|null;
  codigo_vendedor: number|null;
  situacao_codigo: number;
  data_negociacao: string|null;
  data_finalizacao: string|null;
  data_cancelamento: string|null;
  data_aprovacao: string|null;
  total_venda: number|null;
  total_compra: number|null;
  aguardando_liberacao: boolean|null;
  orcamento: boolean|null;
  pedido_tipo_descricao: string|null;
  pedido_situacao_descricao: string|null;
  operacao_veiculo: string;
  dias: number|null;
  itens: string|null;
  veiculos: Veiculo[]|number;
}
export interface PaginaComercial {
  pagina: number;
  paginas: number;
  total: number;
  data: Negociacao[];
  movimentos?: Medidas;
}
