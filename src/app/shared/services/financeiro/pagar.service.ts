import { mensagemErroApi } from '../mensagem-erro-api';
import { Injectable, signal, computed, inject } from '@angular/core';
import { EmpresaFilterService } from '../empresa-filter.service';
import { ApiService } from '../api.service';
import { forkJoin } from 'rxjs';
import { TaxaApiItem } from '../../models/financeiro/taxa.models';
import { dataReferenciaFinanceira, faixasDoSaldo, rankingDeSaldoPorEmpresa, resumirSaldoPendente } from './saldo-pendente';
import { PontoGrafico, Serie } from '../../models/graficos.models';
import { FiltroOpcao } from '../../components/multi-select-filter/pessoa_filter';

const PALETA_EMPRESAS = [
  'var(--neg)', 'var(--chart-orange)', 'var(--info)', 'var(--purple)',
  'var(--pos)', 'var(--warn)', 'var(--chart-indigo)', 'var(--chart-pink)',
];

@Injectable({ providedIn: 'root' })
export class PagarService {
  private readonly api = inject(ApiService);
  readonly empresaFilter = inject(EmpresaFilterService);

  // ─── Período ────────────────────────────────────────────────
  private getPrimeiroDiaMes(): string {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth(), 1).toISOString().split('T')[0];
  }
  private getUltimoDiaMes(): string {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).toISOString().split('T')[0];
  }

  readonly dataInicio = signal<string>(this.getPrimeiroDiaMes());
  readonly dataFim    = signal<string>(this.getUltimoDiaMes());
  readonly periodo    = signal<string>('');

  // ─── Filtros locais ─────────────────────────────────────────
  readonly filtroStatusPagar   = signal<string>('todos');
  readonly buscaPagamento   = signal<string>('');

  readonly erro = signal('');
  readonly carregandoTaxaPagamento   = signal<boolean>(false);

  readonly filtroPessoas = signal<Set<number>>(new Set());

  // ─── Dados brutos (nunca filtrados) ────────────────────────
  private readonly _txPagarBruto      = signal<TaxaApiItem[]>([]);
  private readonly _txPagarBrutoAnt   = signal<TaxaApiItem[]>([]);

  private readonly _diasPeriodo = signal<string[]>([]);

  // ─── Atualização ────────────────────────────────────────────
  formatarDataHora(data: string | null | undefined): string {
    if (!data) return '-';
    const dt = new Date(data.replace(' ', 'T'));
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    }).format(dt);
  }

  proximaAtualizacao(data: string | null | undefined): string {
      if (!data) return '-';
      const dt = new Date(data.replace(' ', 'T'));
      dt.setMinutes(dt.getMinutes() + 30);
      return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
      }).format(dt);
  }

  readonly ultimaAtualizacao = computed(() => {
      const lista = this._txPagarBruto();
      if (!lista.length) return null;

      return lista
      .map(x => (x as any).ultima_atualizacao ?? (x as any)['ultima_atualização'])
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;
  });

  readonly ultimaAtualizacaoFormatada  = computed(() => this.formatarDataHora(this.ultimaAtualizacao()));
  readonly proximaAtualizacaoFormatada = computed(() => this.proximaAtualizacao(this.ultimaAtualizacao()));

  private _filtrarPorPessoa(lista: TaxaApiItem[]): TaxaApiItem[] {
    const pessoas = this.filtroPessoas();
    if (pessoas.size === 0) return lista;
    return lista.filter(c => pessoas.has(Number(c.id_pessoa)));
  }

  private readonly _pagamentoBaseEmpresa = computed(() => {
    const empresas = this.empresaFilter.selecionadas();
    const brutos = this._txPagarBruto();
    return empresas.size === 0 ? brutos : brutos.filter(c => empresas.has(Number(c.id_empresa)));
  });
  private readonly _pagamentoBaseEmpresaAnt = computed(() => {
    const empresas = this.empresaFilter.selecionadas();
    const brutos = this._txPagarBrutoAnt();
    return empresas.size === 0 ? brutos : brutos.filter(c => empresas.has(Number(c.id_empresa)));
  });

  private readonly _pagamentoBase = computed(() =>
    this._filtrarPorPessoa(this._pagamentoBaseEmpresa())
  );
  private readonly _pagamentoBaseAnt = computed(() =>
    this._filtrarPorPessoa(this._pagamentoBaseEmpresaAnt())
  );

  readonly pagamentoFiltrado = computed(() => {
    const status = this.filtroStatusPagar();
    const base = this._pagamentoBase();
    return status === 'todos' ? base : base.filter(c => c.status_financeiro === status);
  });

  readonly opcoesPessoa = computed((): FiltroOpcao[] => {
    const base = this._pagamentoBaseEmpresa();
    const map  = new Map<number, string>();

    base.forEach(c => {
      const id = Number(c.id_pessoa);
      if (!map.has(id)) map.set(id, c.nome_pessoa ?? `Cliente #${id}`);
    });

    return Array.from(map.entries())
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  });

  // ─── KPIs de topo ───────────────────────────────────────────
  private readonly _dataReferencia = signal(dataReferenciaFinanceira());

  readonly kpiPagar = computed(() => {
    const resumo = resumirSaldoPendente(this.pagamentoFiltrado(), this._dataReferencia());
    const saldoAnterior = this._pagamentoBaseAnt().reduce((total, titulo) => total + Number(titulo.valor_pendente), 0);
    return { ...resumo, variacaoSaldo: this._var(resumo.saldo, saldoAnterior) };
  });

  readonly rankingaPagarParaGrafico = computed(() => rankingDeSaldoPorEmpresa(this.pagamentoFiltrado()));
  readonly composicaoPagamento = computed(() => faixasDoSaldo(this.kpiPagar()));

  // ─── Evolução temporal (linha) ──────────────────────────────
  private _chaveData(data: string, granularidade: 'dia' | 'mes'): string {
    return granularidade === 'mes' ? data.slice(0, 7) : data;
  }
  private _formatarLabelMes(chave: string): string {
    const [ano, mes] = chave.split('-');
    return `${mes}/${ano}`;
  }
  private _chavesPeriodo(granularidade: 'dia' | 'mes'): string[] {
    const dias = this._diasPeriodo();
    if (granularidade === 'dia') return dias;
    const meses = new Set(dias.map(d => d.slice(0, 7)));
    return Array.from(meses).sort();
  }

  readonly granularidadeGraficoPagamento   = signal<'dia' | 'mes'>('dia');

  setGranularidadePagamento(v: 'dia' | 'mes'): void { this.granularidadeGraficoPagamento.set(v); }

  readonly seriesPagamento = computed((): Serie[] => {
    const granularidade = this.granularidadeGraficoPagamento();
    const totais = new Map<string, number>();
    for (const titulo of this.pagamentoFiltrado()) {
      if (!titulo.data_vencimento) continue;
      const chave = this._chaveData(titulo.data_vencimento, granularidade);
      totais.set(chave, (totais.get(chave) ?? 0) + Number(titulo.valor_pendente));
    }

    const pontos: PontoGrafico[] = this._chavesPeriodo(granularidade).map(chave => ({
      data: granularidade === 'mes' ? this._formatarLabelMes(chave) : chave,
      valor: totais.get(chave) ?? 0,
    }));
    return [{ id: 'saldo', label: 'Saldo a pagar', cor: 'var(--chart-orange)', formatador: 'currency', pontos }];
  });

  // ─── Carregar dados ─────────────────────────────────────────
  carregar(dataInicio?: string, dataFim?: string): void {
    const inicioAtual = dataInicio ?? this.dataInicio();
    const fimAtual    = dataFim ?? this.dataFim();

    const dtInicioAtual = this._parseDate(inicioAtual);
    const dtFimAtual    = this._parseDate(fimAtual);

    const diffDias = Math.floor((dtFimAtual.getTime() - dtInicioAtual.getTime()) / 86400000) + 1;
    const fimAnterior = new Date(dtInicioAtual);
    fimAnterior.setDate(fimAnterior.getDate() - 1);
    const inicioAnterior = new Date(fimAnterior);
    inicioAnterior.setDate(inicioAnterior.getDate() - (diffDias - 1));

    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    this.periodo.set(`${fmt(dtInicioAtual)} a ${fmt(dtFimAtual)}`);

    const dias: string[] = [];
    const cursor = new Date(dtInicioAtual);
    while (cursor <= dtFimAtual) {
      dias.push(fmt(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    this._diasPeriodo.set(dias);

    this._dataReferencia.set(dataReferenciaFinanceira());
    this.erro.set('');
    this.carregandoTaxaPagamento.set(true);

    forkJoin({
      pagamentoAtual:      this.api.getPagar(fmt(dtInicioAtual), fmt(dtFimAtual)),
      pagamentoAnterior:   this.api.getPagar(fmt(inicioAnterior), fmt(fimAnterior)),
    }).subscribe({
      next: ({ pagamentoAtual, pagamentoAnterior }) => {
        this._txPagarBruto.set(pagamentoAtual.data ?? []);
        this._txPagarBrutoAnt.set(pagamentoAnterior.data ?? []);

        this.carregandoTaxaPagamento.set(false);
      },
      error: err => {
        this._txPagarBruto.set([]);
        this._txPagarBrutoAnt.set([]);
        this.erro.set(mensagemErroApi(err, 'Não foi possível carregar Contas a Pagar.'));
        this.carregandoTaxaPagamento.set(false);
      },
    });
  }

  // ─── Actions ────────────────────────────────────────────────
  setBuscaPagamento(v: string)   { this.buscaPagamento.set(v); }
  setFiltroStatusPagar(v: string)   { this.filtroStatusPagar.set(v); }

  togglePessoa(id: number): void {
    const nova = new Set(this.filtroPessoas());
    nova.has(id) ? nova.delete(id) : nova.add(id);
    this.filtroPessoas.set(nova);
  }

  toggleTodasPessoas(): void {
    const atual   = this.filtroPessoas();
    const opcoes  = this.opcoesPessoa();

    if (atual.size > 0 && atual.size === opcoes.length) {
      this.filtroPessoas.set(new Set());
    } else {
      this.filtroPessoas.set(new Set(opcoes.map(o => o.id)));
    }
  }

  // ─── Helpers privados ───────────────────────────────────────
  private _var(atual: number, anterior: number): number {
    if (anterior === 0) return atual > 0 ? 100 : 0;
    return Number(((atual - anterior) / anterior * 100).toFixed(2));
  }

  private _parseDate(s: string): Date {
    const [ano, mes, dia] = s.split('-').map(Number);
    return new Date(ano, mes - 1, dia);
  }
}
