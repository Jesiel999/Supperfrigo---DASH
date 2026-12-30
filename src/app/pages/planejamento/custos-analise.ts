export interface DadosCusto {
  grupo: string;
  empresa: string;
  fornecedor: string;
  competencia: string;
  previsto: number | null;
  realizado: number | null;
}

export const novosFiltros = () => ({
  canal: '', titulo: '', situacao: '', cnpj: '', email: '', descricao: '', observacao: '',
  dia: null as number | null,
  pai: null as number | null,
  previstoMin: null as number | null, previstoMax: null as number | null,
  realizadoMin: null as number | null, realizadoMax: null as number | null,
});

export type FiltrosAdicionais = ReturnType<typeof novosFiltros>;

export function dentroDaFaixa(valor: number | null, minimo: number | null, maximo: number | null) {
  if (minimo == null && maximo == null) return true;
  return valor != null && (minimo == null || valor >= minimo) && (maximo == null || valor <= maximo);
}

export function centavos(valor: number | null) {
  return Math.round((valor ?? 0) * 100);
}

// Valores sem lançamento ficam fora da diferença. Um realizado de zero é um lançamento.
export function resumirCustos(linhas: DadosCusto[]) {
  let previsto = 0, realizado = 0, comparavel = 0, pendentes = 0;
  for (const linha of linhas) {
    previsto += centavos(linha.previsto);
    if (linha.realizado == null) {
      pendentes++;
    } else {
      comparavel += centavos(linha.previsto);
      realizado += centavos(linha.realizado);
    }
  }
  const lancado = linhas.length > pendentes;
  return {
    cobrancas: linhas.length, pendentes, previsto: previsto / 100,
    realizado: lancado ? realizado / 100 : null,
    diferenca: lancado ? (realizado - comparavel) / 100 : null,
  };
}

export function porMes(linhas: DadosCusto[]) {
  const grupos = Array.from({length: 12}, (): DadosCusto[] => []);
  for (const linha of linhas) grupos[Number(linha.competencia.slice(5, 7)) - 1].push(linha);
  return grupos.map((grupo, i) => ({ mes: i + 1, ...resumirCustos(grupo) }));
}

export function totaisExcel(resumo: ReturnType<typeof resumirCustos>) {
  return {
    'Cobranças': resumo.cobrancas,
    'Sem realizado': resumo.pendentes,
    'Valor previsto': resumo.previsto,
    'Valor realizado': resumo.realizado,
    'Valor da diferença (lançados)': resumo.diferenca,
  };
}

export function agruparCustos(linhas: DadosCusto[], campo: 'grupo' | 'empresa' | 'fornecedor', rotulo: string) {
  const grupos = new Map<string, DadosCusto[]>();
  for (const linha of linhas) {
    const chave = linha[campo];
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave)!.push(linha);
  }
  return Array.from(grupos, ([nome, grupo]) => ({ [rotulo]: nome, ...totaisExcel(resumirCustos(grupo)) }))
    .sort((a, b) => b['Valor previsto'] - a['Valor previsto']);
}
