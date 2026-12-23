import type { KpiVariant } from '../../shared/components/kpi-card/kpi-card';
import type { PontoOficina } from '../../shared/models/oficina.models';
import type { SerieLinha } from '../../shared/models/graficos.models';

export const medidas: Record<string, [string, string, string, KpiVariant]> = {
  total: ['OS recebidas', 'Ordens que entraram no período, sem orçamentos.', '📋', 'info'],
  abertas: ['Abertas', 'Entradas que continuam na situação Aberta.', '🔧', 'info'],
  fechadas: ['OS fechadas', 'Fechamento no período e situação atual fechada.', '✅', 'success'],
  canceladas: ['Canceladas', 'Cancelamento no período e situação atual cancelada.', '⚠️', 'danger'],
  liberacao: ['Aguardam liberação', 'Pendentes com solicitação ativa ou situação 4.', '⏰', 'warning'],
  andamento: ['Em andamento', 'Entradas pendentes sem indicação de espera por liberação.', 'activity', 'info'],
  reabertas: ['Reabertas', 'Última reabertura registrada no período, uma vez por OS.', 'refresh', 'warning'],
  orcamentos: ['Orçamentos em aberto', 'Orçamentos pendentes por data de entrada, quando disponíveis.', '📄', 'info'],
  faturamento: ['Faturamento', 'Valor total das OS fechadas no período. Não representa recebimentos ou emissão fiscal.', '💰', 'success'],
  pecas: ['Peças', 'Valor de peças nas OS fechadas.', '🔧', 'info'],
  servicos: ['Serviços', 'Valor de serviços nas OS fechadas.', 'activity', 'info'],
  descontos: ['Descontos', 'Descontos informados nas OS fechadas. O total não é recalculado.', '🏷️', 'warning'],
  ticket: ['Ticket médio', 'Faturamento dividido pelo número de OS fechadas.', '🧾', 'success'],
  pct_pecas: ['Participação de peças', 'Peças sobre o faturamento das OS fechadas.', '📊', 'info'],
  pct_servicos: ['Participação de serviços', 'Serviços sobre o faturamento das OS fechadas.', '📊', 'info'],
  horas_permanencia: ['Permanência média', 'Saída menos entrada, entre OS recebidas com datas válidas.', '⏰', 'info'],
  horas_fechamento: ['Tempo de fechamento', 'Fechamento menos entrada entre as OS fechadas com ambas as datas válidas.', '⏰', 'info'],
  atrasadas: ['Previsão vencida', 'OS pendentes com previsão anterior ao horário da consulta.', '⏰', 'danger'],
  pct_prazo: ['Entregas no prazo', 'Fechadas até a previsão entre as fechadas com previsão válida.', '✅', 'success'],
  pct_canceladas: ['Taxa de cancelamento', 'Entradas atualmente canceladas sobre o total recebido.', '⚠️', 'danger'],
  pct_reabertas: ['Taxa de reabertura', 'Entradas com registro de reabertura sobre o total recebido.', 'refresh', 'warning'],
  pendentes: ['Pendentes', 'Entradas em situação aberta, aguardando liberação ou reservada.', '🔧', 'info'],
  horas_atraso: ['Atraso médio', 'Horas desde a previsão entre as OS pendentes vencidas.', '⏰', 'warning'],
  pct_atrasadas: ['Pendentes em atraso', 'Pendentes vencidas sobre todas as pendentes.', '⚠️', 'danger'],
};

export const secoes = [
  { nome: 'Atendimento', chaves: ['total','abertas','fechadas','canceladas','liberacao','andamento','reabertas','orcamentos'] },
  { nome: 'Financeiro', chaves: ['faturamento','pecas','servicos','descontos','ticket','pct_pecas','pct_servicos'] },
  { nome: 'Operação', chaves: ['pendentes','atrasadas','pct_atrasadas','horas_atraso','horas_permanencia','horas_fechamento','pct_prazo','pct_canceladas','pct_reabertas'] },
];

export const situacoes = [
  ['abertas','Abertas','pct_abertas','info'], ['encerradas_entrada','Fechadas','pct_fechadas','pos'],
  ['canceladas_entrada','Canceladas','pct_canceladas','neg'], ['aguardando_entrada','Aguardam liberação','pct_aguardando','warn'],
  ['reservadas','Reservadas','pct_reservadas','purple'], ['outras','Não classificadas','pct_outras','muted'],
];

export const alertas: Record<string,string> = {
  atrasadas: 'Previsão vencida', liberacao: 'Aguardando liberação', antigas: 'Abertas há muitos dias',
  sem_previsao: 'Sem previsão de entrega', desconto_alto: 'Desconto elevado', reabertas: 'Reabertas',
  canceladas: 'Canceladas', pendentes: 'Pendentes', proximas: 'Entrega próxima', no_prazo: 'Dentro do prazo',
};
export const colunas = [
  ['numero_os','Nº OS'], ['empresa','Empresa'], ['nome_cliente','Cliente'], ['placa','Placa'],
  ['veiculo','Veículo'], ['nome_consultor','Consultor'], ['situacao','Situação'], ['data_hora_entrada','Entrada'],
  ['previsao_entrega','Previsão'], ['data_hora_saida','Saída'], ['total_pecas','Peças'], ['total_servicos','Serviços'],
  ['total_desconto','Desconto'], ['total_geral','Total'], ['aguardando_liberacao','Aguarda liberação'],
];
export const detalhes = [
  { titulo: 'Identificação', campos: [['codigo_os','Código da OS'],['empresa','Empresa'],['tipo_os','Tipo de OS'],['situacao','Situação']] },
  { titulo: 'Cliente', campos: [['nome_cliente','Nome'],['codigo_cliente','Código'],['documento_mascarado','CPF/CNPJ']] },
  { titulo: 'Veículo', campos: [['veiculo','Modelo'],['placa','Placa'],['codigo_veiculo','Código'],['km_entrada','Km de entrada'],['km_saida','Km de saída']] },
  { titulo: 'Atendimento', campos: [['nome_consultor','Consultor'],['data_hora_entrada','Entrada'],['previsao_entrega','Previsão'],['data_hora_saida','Saída'],['data_hora_fechamento','Fechamento'],['data_hora_cancelamento','Cancelamento'],['data_hora_reabertura','Reabertura']] },
  { titulo: 'Financeiro', campos: colunas.slice(10,14) },
  { titulo: 'Controle', campos: [['data_hora_inclusao','Inclusão'],['data_hora_alteracao','Alteração'],['orcamento','Orçamento'],['aguardando_liberacao','Aguarda liberação']] },
];

const brl = new Intl.NumberFormat('pt-BR', { style:'currency', currency:'BRL' });
const numero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits:2 });
const moeda = ['faturamento','ticket','pecas','servicos','descontos'];
export function formato(k: string, v: unknown): string {
  if (v == null || v === '') return '—';
  if (k === 'orcamento' || k === 'aguardando_liberacao') return v ? 'Sim' : 'Não';
  if (k.startsWith('data_') || k === 'previsao_entrega' || k === 'dia') {
    const [dia, hora] = String(v).split('T');
    return dia.split('-').reverse().join('/') + (hora ? ' ' + hora.slice(0,5) : '');
  }
  if (moeda.includes(k) || k.startsWith('total_')) return brl.format(Number(v));
  if (k.startsWith('pct_')) return numero.format(Number(v)) + '%';
  if (k.startsWith('horas_')) return numero.format(Number(v)) + ' h';
  return typeof v === 'number' && k in medidas ? numero.format(v) : String(v);
}
export function linhas(pontos: PontoOficina[], campos: string[], financeiro = false): SerieLinha[] {
  return campos.map((id, i) => ({
    id, label: medidas[id][0], formatador: financeiro ? 'currency' : 'number',
    cor: ['var(--info)','var(--pos)','var(--neg)'][i],
    pontos: pontos.map(p => ({data: formato('dia',p.data), valor: p[id] as number | null})),
  }));
}
