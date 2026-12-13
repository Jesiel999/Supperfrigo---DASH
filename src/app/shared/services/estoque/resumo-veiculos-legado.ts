import { EstoqueVeiculoApiItem, EstoqueVeiculosOpcoes, EstoqueVeiculosResumo } from '../../models/estoque/estoque.models';

export function parMarcaModelo(veiculo: EstoqueVeiculoApiItem) {
  return { marca: veiculo.marca?.trim() || null, modelo: veiculo.modelo_catalogo?.trim() || veiculo.modelo?.trim() || null };
}

export function chaveMarcaModelo(marca: string | null, modelo: string | null): string {
  return JSON.stringify([marca ?? '', modelo ?? '']);
}

function contarPor(linhas: EstoqueVeiculoApiItem[], nome: (v: EstoqueVeiculoApiItem) => string) {
  const contagem = new Map<string, number>();
  for (const linha of linhas) {
    const chave = nome(linha);
    contagem.set(chave, (contagem.get(chave) ?? 0) + 1);
  }
  return [...contagem].map(([nome, quantidade]) => ({ nome, quantidade })).sort((a, b) => b.quantidade - a.quantidade);
}

export function catalogoLegado(linhas: EstoqueVeiculoApiItem[]): EstoqueVeiculosOpcoes {
  const pares = new Map(linhas.map(veiculo => {
    const par = parMarcaModelo(veiculo);
    return [chaveMarcaModelo(par.marca, par.modelo), par] as const;
  }));
  return {
    marca_modelos: [...pares.values()].sort((a, b) => (a.marca ?? '').localeCompare(b.marca ?? '', 'pt-BR')
      || (a.modelo ?? '').localeCompare(b.modelo ?? '', 'pt-BR')),
    situacoes: [...new Set(linhas.flatMap(v => v.situacao ? [v.situacao] : []))].sort(),
    disponibilidades: [...new Set(linhas.flatMap(v => v.disponibilidade ? [v.disponibilidade] : []))].sort(),
  };
}

export function resumirVeiculosLegado(linhas: EstoqueVeiculoApiItem[]): EstoqueVeiculosResumo {
  type Grupo = NonNullable<EstoqueVeiculosResumo['por_marca_modelo']>[number];
  const grupos = new Map<string, Grupo>();
  const empresas = new Map<number, EstoqueVeiculosResumo['por_empresa'][number]>();
  const ativos = linhas.filter(v => v.ativo_no_estoque);
  const dias = ativos.flatMap(v => v.dias_estoque == null ? [] : [v.dias_estoque]);
  const carga = linhas.find(v => v.pipeline_execucao_id);
  const totais: EstoqueVeiculosResumo['totais'] = {
    veiculos: linhas.length, ativos: ativos.length, reservados: 0, consignados: 0,
    custo_total: 0, valor_venda_potencial: 0, margem_bruta_potencial: 0, sem_custo: 0, sem_preco: 0,
    tempo_medio_dias: dias.length ? dias.reduce((soma, dia) => soma + dia, 0) / dias.length : null,
    ultima_atualizacao: carga?.ultima_atualizacao ?? null,
  };
  for (const v of linhas) {
    const par = parMarcaModelo(v);
    const chave = chaveMarcaModelo(par.marca, par.modelo);
    const grupo = grupos.get(chave) ?? { ...par, quantidade: 0, custo_total: null };
    const custo = v.valor_compra ?? v.custo_total;
    grupo.quantidade++;
    if (custo != null) grupo.custo_total = (grupo.custo_total ?? 0) + custo;
    grupos.set(chave, grupo);
    if (v.id_empresa != null) {
      const empresa = empresas.get(v.id_empresa) ?? { codigo: v.id_empresa, nome: v.nome_empresa ?? String(v.id_empresa), quantidade: 0, custo: 0 };
      empresa.quantidade++;
      empresa.custo += custo ?? 0;
      empresas.set(v.id_empresa, empresa);
    }
    totais.custo_total += custo ?? 0;
    totais.reservados += Number(Boolean(v.reservado));
    totais.consignados += Number(Boolean(v.consignado));
    totais.sem_custo += Number(custo == null);
    totais.sem_preco += Number(v.preco_efetivo == null);
    totais.valor_venda_potencial += v.preco_efetivo ?? 0;
    totais.margem_bruta_potencial += v.margem_bruta ?? 0;
  }
  return {
    totais,
    por_situacao: contarPor(linhas, v => v.situacao || 'Não informado'),
    por_disponibilidade: contarPor(linhas, v => v.disponibilidade || 'Não informado'),
    por_marca_modelo: [...grupos.values()].sort((a, b) => b.quantidade - a.quantidade),
    por_empresa: [...empresas.values()].sort((a, b) => b.quantidade - a.quantidade),
    por_permanencia: contarPor(ativos, v => v.faixa_estoque || 'Sem data'),
    atualizacoes: carga ? {
      ultima: carga.ultima_atualizacao ?? null,
      proxima: carga.proxima_atualizacao ?? null,
      pipeline_offset_id: carga.pipeline_offset_id,
      pipeline_execucao_id: carga.pipeline_execucao_id,
    } : undefined,
  };
}
