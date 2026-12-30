export type FiltroFiscal = Record<string,string|number|boolean|number[]>;
export interface FonteFiscal {
  tenant_id:number; ultima_execucao:string; ultimo_sucesso:string|null; atraso:number|null; status:string;
}
export interface Cobertura {
  fontes:FonteFiscal[]; completa:boolean; atrasada:boolean; comparavel:boolean; pode_exportar:boolean;
  anterior_inicio:string; anterior_fim:string; itens:string;
}
export interface Totais {
  entradas:number|null; saidas:number|null; valor_entradas:number|null; valor_saidas:number|null;
  contabil_entradas:number|null; contabil_saidas:number|null;
}
export interface Resumo {
  negativos:number|null;
  cobertura:Cobertura; atual:Totais; variacoes:Totais; anterior:Partial<Totais>;
  evolucao:(Totais & {periodo:string;inicio:string;fim:string})[];
  grupos:{grupo_cfop:number|null;descricao:string;documentos:number}[];
  operacoes:{operacao:string;documentos:number}[];
  situacoes:{origem:string;situacao:string;documentos:number}[];
  empresas:(Totais & {tenant_id:number;codigo_empresa:number;documentos:number})[];
  participantes:{tenant_id:number;codigo_cliente_fornecedor:number;participante:string|null;documentos:number;valor:number|null;ticket:number|null}[];
  alertas:Record<string,number>;
}
export interface Identificacao {
  tenant_id:number;codigo_empresa:number;origem:string;codigo_nota:number;numero_nota:number|null;
  data_entrada_saida:string;
}
export interface Nota extends Identificacao {
  entrada_saida:string;tipo:string|null;situacao:string;efetiva:number;data_emissao:string|null;
  participante:string|null;codigo_cliente_fornecedor:number|null;operacao:string|null;codigo_cfop:string|null;
  cfop_fornecedor:string|null;valor_total:number|null;valor_contabil:number|null;grupo_cfop:number|null;
  linhas_itens:number|null;cobertura_itens:string;
}
export interface Detalhe extends Nota {
  serie:string|null;chave_acesso:string|null;chave_referenciada:string|null;numero_referenciado:number|null;
  codigo_referenciado:number|null;referencia:Identificacao|null;descricao_grupo_cfop:string|null;grupo:string|null;
  centro_custo:number|null;conta_contabil:number|null;contabilizacao:string|null;condicao_pagamento:string|null;
  valores:Record<string,string>;historico:{capturada_em:string;situacao:string;valor_total:number|null;execucao_id:number}[];
}
export interface PaginaFiscal extends Totais { total:number; registros:Nota[]; cobertura:Cobertura }
export interface Posicao {
  tenant_id:number;codigo_empresa:number;codigo_produto:number;descricao:string;codigo_ean:string;
  unidade:string;categoria:string;grupo:string;subgrupo:string;qtd_estoque:number;qtd_reservada:number;
  atualizado_em:string;venda_varejo:number|null;preco_em:string;
}
export interface PaginaEstoque {total:number;registros:Posicao[];itens:string}
