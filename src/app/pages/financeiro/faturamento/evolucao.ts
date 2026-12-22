import type { GranularidadePosVenda, PosVendaSeriePonto } from '../../../shared/models/financeiro/pos-venda.models';

import type { SerieLinha } from '../../../shared/models/graficos.models';

export function rotuloDataPosVenda(data: string, granularidade: GranularidadePosVenda, curto = false): string {
  const partes = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(data);
  if (!partes) return data;
  const [, ano, mes, dia] = partes;
  return granularidade === 'mes' || !dia ? mes + '/' + (curto ? ano.slice(-2) : ano)
    : dia + '/' + mes + (curto ? '' : '/' + ano);
}

export function montarSeriesPosVenda(serie: readonly PosVendaSeriePonto[], granularidade: GranularidadePosVenda): SerieLinha[] {
  return [
    { id: 'oficina-pecas', label: 'Peças', cor: 'var(--accent)', coluna: 'pecas' },
    { id: 'oficina-servicos', label: 'Serviços', cor: 'var(--info)', coluna: 'servicos' },
  ].map(({ id, label, cor, coluna }) => ({
    id, label, cor, formatador: 'currency',
    pontos: serie.map(ponto => ({ data: rotuloDataPosVenda(ponto.data, granularidade), valor: ponto[coluna as 'pecas' | 'servicos'] })),
  }));
}
