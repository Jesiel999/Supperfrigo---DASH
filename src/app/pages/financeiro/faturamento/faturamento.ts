import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { ApiService } from '../../../shared/services/api.service';
import { EmpresaFilterService } from '../../../shared/services/empresa-filter.service';
import type {
  GranularidadePosVenda,
  PosVendaComissao,
  PosVendaGerencial,
  PosVendaGerencialFiltros,
} from '../../../shared/models/financeiro/pos-venda.models';
import { montarSeriesPosVenda, rotuloDataPosVenda } from './evolucao';

type FiltrosPeriodo = Pick<PosVendaGerencialFiltros, 'inicio' | 'fim' | 'granularidade'>;

function dataLocal(data: Date): string {
  const digitos = (numero: number) => String(numero).padStart(2, '0');
  return data.getFullYear() + '-' + digitos(data.getMonth() + 1) + '-' + digitos(data.getDate());
}

@Component({
  standalone: true,
  imports: [CommonModule, KpiCardComponent, LineChartComponent],
  selector: 'app-faturamento',
  templateUrl: './faturamento.html',
  styleUrl: './faturamento.scss',
})
export class FaturamentoComponent {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly empresaFilter = inject(EmpresaFilterService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  private readonly inteiros = new Intl.NumberFormat('pt-BR');
  private pedido?: Subscription;
  private filtrosAplicados: FiltrosPeriodo;

  readonly inicio = signal('');
  readonly fim = signal('');
  readonly granularidade = signal<GranularidadePosVenda | ''>('');
  readonly carregando = signal(false);
  readonly dado = signal<PosVendaGerencial | null>(null);
  readonly semEmpresas = computed(() => !this.empresaFilter.todasSelecionadas() && this.empresaFilter.selecionadas().size === 0);
  readonly erro = signal('');
  readonly rotuloData = rotuloDataPosVenda;
  readonly series = computed(() => {
    const atual = this.dado();
    return montarSeriesPosVenda(atual?.serie ?? [], atual?.periodo.granularidade ?? 'dia');
  });
  readonly temMovimento = computed(() => this.dado()?.serie.some(ponto => ponto.pecas !== 0 || ponto.servicos !== 0) ?? false);
  readonly tabelas = computed(() => {
    const comissoes = this.dado()?.comissoes;
    return [
      { chave: 'mecanicos', titulo: 'Mecânicos', coluna: 'Mecânico', linhas: comissoes?.mecanicos ?? [] },
      { chave: 'consultores', titulo: 'Consultores', coluna: 'Consultor', linhas: comissoes?.consultores ?? [] },
    ];
  });

  constructor() {
    this.restaurarPeriodo();
    this.filtrosAplicados = this.filtrosPeriodo();
    effect(() => {
      const logado = this.auth.logado();
      this.auth.tenantAtual();
      this.empresaFilter.selecionadas();
      this.empresaFilter.todasSelecionadas();
      untracked(() => logado ? this.consultar(this.filtrosAplicados) : this.limparConsulta());
    });
  }

  restaurarPeriodo(): void {
    const hoje = new Date();
    const inicio = new Date(hoje);
    inicio.setDate(hoje.getDate() - 29);
    this.inicio.set(dataLocal(inicio));
    this.fim.set(dataLocal(hoje));
    this.granularidade.set('');
  }

  carregar(): void {
    const filtros = this.filtrosPeriodo();
    if (!filtros.inicio || !filtros.fim || filtros.inicio > filtros.fim) {
      this.erro.set('Informe um período válido. A data inicial não pode ser maior que a final.');
      return;
    }

    this.filtrosAplicados = filtros;
    if (this.auth.logado()) this.consultar(filtros);
  }

  private filtrosPeriodo(): FiltrosPeriodo {
    return { inicio: this.inicio(), fim: this.fim(), granularidade: this.granularidade() || undefined };
  }

  private limparConsulta(): void {
    this.pedido?.unsubscribe();
    this.carregando.set(false);
    this.dado.set(null);
    this.erro.set('');
  }

  private consultar(filtros: FiltrosPeriodo): void {
    this.limparConsulta();
    const todas = this.empresaFilter.todasSelecionadas();
    const selecionadas = [...this.empresaFilter.selecionadas()].sort((a, b) => a - b);

    this.carregando.set(true);
    this.pedido = this.api.getPosVendaGerencial({
      ...filtros,
      id_empresa: todas ? undefined : selecionadas,
      sem_empresas: !todas && selecionadas.length === 0,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: resposta => {
        this.dado.set(resposta);
        this.carregando.set(false);
      },
      error: erro => {
        const detalhe = erro?.error?.detail;
        this.erro.set(typeof detalhe === 'string' && erro?.status >= 400 && erro?.status < 500
          ? detalhe : 'Não foi possível consultar o pós-venda. Atualize para tentar novamente.');
        this.carregando.set(false);
      },
    });
  }

  moeda(valor: number | null): string { return valor === null ? 'Não disponível' : this.brl.format(valor); }
  quantidade(valor: number): string { return this.inteiros.format(valor); }

  empresaNome(id: number | string): string {
    return this.empresaFilter.empresasVisiveis().find(empresa => String(empresa.codigo) === String(id))?.nome
      || this.dado()?.empresas.find(empresa => String(empresa.id_empresa) === String(id))?.nome
      || 'Empresa ' + id;
  }

  profissional(linha: PosVendaComissao): string {
    return linha.nome || (linha.id == null ? 'Não identificado' : 'Código ' + linha.id);
  }
}
