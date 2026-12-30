export type FrequenciaMeta = 'mensal' | 'trimestral' | 'anual';
export const simboloMeta = {
  acumulado: '', minimo: '≥', maximo: '≤', abaixo_de: '<', acima_de: '>', igual: '=',
};
export type CriterioMeta = keyof typeof simboloMeta;

export function situacaoMeta(atingida: boolean | null): string {
  return atingida == null ? 'Sem medição' : atingida ? 'Atingida' : 'Fora da meta';
}
