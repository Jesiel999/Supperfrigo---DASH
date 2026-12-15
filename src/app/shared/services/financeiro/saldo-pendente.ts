import { MaioresDevedores } from '../../models/financeiro/financeiro.models';
import { TaxaApiItem } from '../../models/financeiro/taxa.models';

const formatoData = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function dataReferenciaFinanceira(agora = new Date()): string {
  const partes = formatoData.formatToParts(agora);
  return ['year', 'month', 'day'].map(tipo => partes.find(parte => parte.type === tipo)?.value).join('-');
}

export function resumirSaldoPendente(titulos: TaxaApiItem[], hoje: string) {
  const dataLimite = new Date(`${hoje}T00:00:00Z`);
  dataLimite.setUTCDate(dataLimite.getUTCDate() + 7);
  const limite = dataLimite.toISOString().slice(0, 10);
  const resumo = { saldo: 0, vencido: 0, venceEmAteSeteDias: 0, aposSeteDias: 0, semVencimento: 0 };

  for (const titulo of titulos) {
    const valor = Number(titulo.valor_pendente);
    const vencimento = titulo.data_vencimento;
    resumo.saldo += valor;
    if (!vencimento) resumo.semVencimento += valor;
    else if (vencimento < hoje) resumo.vencido += valor;
    else if (vencimento <= limite) resumo.venceEmAteSeteDias += valor;
    else resumo.aposSeteDias += valor;
  }

  return resumo;
}

export function faixasDoSaldo(resumo: ReturnType<typeof resumirSaldoPendente>): MaioresDevedores[] {
  const faixas = [
    { nome: 'Vencido', valor: resumo.vencido },
    { nome: 'Em até 7 dias', valor: resumo.venceEmAteSeteDias },
    { nome: 'Após 7 dias', valor: resumo.aposSeteDias },
  ];
  if (resumo.semVencimento > 0) faixas.push({ nome: 'Sem vencimento', valor: resumo.semVencimento });

  return faixas.map(faixa => ({
    ...faixa,
    percentual: resumo.saldo > 0 ? (faixa.valor / resumo.saldo) * 100 : 0,
    diasAtrasoMedio: 0,
  }));
}

export function rankingDeSaldoPorEmpresa(titulos: TaxaApiItem[]): MaioresDevedores[] {
  const saldos = new Map<string, number>();
  let total = 0;

  for (const titulo of titulos) {
    const empresa = titulo.nome_empresa?.trim().split(/\s+/)[0] || 'Sem empresa';
    const saldo = Number(titulo.valor_pendente);
    saldos.set(empresa, (saldos.get(empresa) ?? 0) + saldo);
    total += saldo;
  }

  return Array.from(saldos, ([nome, valor]) => ({
    nome, valor, percentual: total > 0 ? (valor / total) * 100 : 0, diasAtrasoMedio: 0,
  })).sort((a, b) => b.valor - a.valor);
}
