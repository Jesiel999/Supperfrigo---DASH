export const AREAS_OFICINA = [
  ['gerencial', 'Dashboard Gerencial'],
  ['ordens', 'Ordens de Serviço'],
  ['operacional', 'Acompanhamento Operacional'],
  ['financeiro', 'Análise Financeira'],
  ['consultores', 'Desempenho por Consultor'],
  ['empresas', 'Comparativo por Empresa'],
  ['alertas', 'Alertas Gerenciais'],
] as const;

export type ParametrosOficina = Record<string, string | number | boolean | number[]>;
export type Medidas = Record<string, number | null>;
export interface GrupoOficina {
  tenant_id: number;
  codigo: number | null;
  nome: string | null;
  [campo: string]: number | string | null;
}
export interface PontoOficina {
  data: string;
  [campo: string]: string | number | null;
}
export interface PainelOficina {
  agora: string;
  inicio: string;
  fim: string;
  inicio_anterior: string;
  fim_anterior: string;
  atual: Medidas;
  anterior: Medidas;
  variacao: Medidas;
  alertas: Record<string, number>;
  crescimento: boolean;
  limites: Record<string, number>;
  serie: PontoOficina[];
  meses: PontoOficina[];
  empresas?: GrupoOficina[];
  consultores?: GrupoOficina[];
}
export interface OrdemOficina {
  tenant_id: number;
  id_empresa: number;
  codigo_os: number;
  numero_os: number | null;
  empresa: string | null;
  nome_cliente: string | null;
  nome_consultor: string | null;
  placa: string | null;
  codigo_veiculo: number | null;
  veiculo: string | null;
  codigo_situacao: number | null;
  situacao: string | null;
  atrasada?: boolean;
  orcamento: boolean | null;
  veiculos_adicionais?: { codigo_veiculo: number | null; placa: string | null }[];
  [campo: string]: unknown;
}
export interface PaginaOficina {
  data: OrdemOficina[];
  total: number;
  pagina: number;
  paginas: number;
  limite: number;
  referencia: string;
}
