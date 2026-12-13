export interface EstoqueApiItem {
  tenant_id: number;
  id_empresa: number;
  empresa_nome: string;
  codigo_produto: number;
  produto_descricao: string;
  categoria: string;
  grupo: string;
  data_processamento: string;
  qtd_estoque: number;
  valor_estoque_custo: number;
  valor_estoque_venda: number;
  qtd_reservada: number;
  custo_medio: number | null;
  status_estoque: 'COM_SALDO' | 'SEM_SALDO' | 'NEGATIVO' | 'INATIVO';
  ultima_atualizacao: string;
}

export interface EstoqueFiltros {
  id_empresa?: number[];
  sem_empresas?: boolean;
  busca?: string;
  categoria?: string;
  grupo?: string;
  categorias?: string[];
  grupos?: string[];
  status?: 'COM_SALDO' | 'SEM_SALDO' | 'NEGATIVO' | 'INATIVO';
  pagina?: number;
  limite?: number;
  ordenar?: 'codigo_produto' | 'descricao' | 'qtd_estoque' | 'valor_custo' | 'empresa_nome';
  direcao?: 'asc' | 'desc';
}

export interface EstoqueOpcoes {
  categorias: string[];
  grupos: string[];
}

export interface EstoquePaginaResponse {
  total: number;
  pagina: number;
  limite: number;
  paginas: number;
  data: EstoqueApiItem[];
}

export interface EstoqueResumoResponse {
  totais: {
    quantidade_total: number;
    produtos: number;
    valor_custo: number;
    valor_venda: number;
    produtos_com_saldo: number;
    itens_sem_saldo: number;
    itens_saldo_negativo: number;
    itens_sem_custo: number;
    itens_sem_preco_venda: number;
    ultima_atualizacao: string | null;
  };
  por_empresa: Array<{ codigo: number; nome: string; valor: number }>;
  por_grupo: Array<{ nome: string; valor: number }>;
  maiores_produtos: Array<{ nome: string; valor: number }>;
}

export interface ItemEstoque {
  id_empresa: number;
  codigo_empresa: number;
  empresa_nome: string;
  codigo_produto: number;
  produto_descricao: string;
  categoria: string;
  grupo: string;
  data_processamento: string;
  qtd_estoque: number;
  valor_estoque_custo: number;
  valor_estoque_venda: number;
  qtd_reservada: number;
  custo_medio: number | null;
  status_estoque: 'COM_SALDO' | 'SEM_SALDO' | 'NEGATIVO' | 'INATIVO';
  possui_saldo: boolean;
  ultima_atualizacao: string;
}

export interface KpiEstoque {
  qtdItens: number;
  produtos: number;
  valorEstoqueTotal: number;
  produtosComSaldo: number;
  itensSaldoNegativo: number;
}

export interface RankingEstoqueItem {
  nome: string;
  valor: number;
  percentual: number;
  diasAtrasoMedio: number;
}

export interface GrupoFatia {
  label: string;
  percentual: number;
  cor: string;
}

export interface EstoqueVeiculoApiItem {
  tenant_id: number;
  codigo: number;
  veiculo_id: number | null;
  id_empresa: number | null;
  nome_empresa: string | null;
  placa: string | null;
  chassi: string | null;
  modelo: string | null;
  marca?: string | null;
  modelo_catalogo?: string | null;
  serie_nf_compra?: string | null;
  pipeline_offset_id?: number | null;
  pipeline_execucao_id?: number | null;
  ultima_atualizacao?: string | null;
  proxima_atualizacao?: string | null;
  valor_compra?: number | null;
  ano_fabricacao: number | null;
  ano_modelo: number | null;
  quilometragem: number | null;
  situacao: string | null;
  disponibilidade: string | null;
  status_estoque: string | null;
  ativo_no_estoque: boolean | number | null;
  reservado: boolean | number;
  consignado: boolean | number;
  preco_venda: number | null;
  preco_promocional: number | null;
  preco_efetivo: number | null;
  fipe_valor: number | null;
  custo_total: number | null;
  margem_bruta: number | null;
  margem_percentual: number | null;
  dias_estoque: number | null;
  faixa_estoque: string | null;
  atualizado_em: string | null;
}

export interface EstoqueVeiculoFiltros {
  id_empresa?: number[];
  sem_empresas?: boolean;
  saldo?: 'COM_SALDO' | 'SEM_SALDO';
  busca?: string;
  situacao?: string;
  disponibilidade?: string;
  modelo?: string;
  marcas?: string[];
  modelos?: string[];
  marca_modelos?: string[];
  ano?: number;
  reservado?: boolean;
  consignado?: boolean;
  pagina?: number;
  limite?: number;
}

export interface EstoqueVeiculosPagina {
  total: number;
  pagina: number;
  limite: number;
  paginas: number;
  data: EstoqueVeiculoApiItem[];
}

export interface EstoqueVeiculosOpcoes {
  marca_modelos: MarcaModeloEstoque[];
  situacoes: string[];
  disponibilidades: string[];
}

export interface MarcaModeloEstoque {
  marca: string | null;
  modelo: string | null;
}

export interface EstoqueVeiculosResumo {
  totais: {
    veiculos: number;
    ativos: number;
    reservados: number;
    consignados: number;
    custo_total: number;
    valor_venda_potencial: number;
    margem_bruta_potencial: number;
    tempo_medio_dias: number | null;
    sem_custo: number;
    sem_preco: number;
    ultima_atualizacao: string | null;
  };
  por_situacao: Array<{ nome: string; quantidade: number }>;
  por_disponibilidade: Array<{ nome: string; quantidade: number }>;
  por_marca_modelo?: Array<MarcaModeloEstoque & { quantidade: number; custo_total: number | null }>;
  por_empresa: Array<{ codigo: number; nome: string; quantidade: number; custo: number }>;
  por_permanencia: Array<{ nome: string; quantidade: number }>;
  atualizacoes?: { ultima: string | null; proxima: string | null; pipeline_offset_id?: number | null; pipeline_execucao_id?: number | null };
}
