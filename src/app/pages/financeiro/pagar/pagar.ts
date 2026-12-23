import { DashboardHelpComponent } from '../../../shared/components/dashboard-help/dashboard-help';
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PagarService } from '../../../shared/services/financeiro/pagar.service';
import { HelpItem } from '../../../shared/models/config.models';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { TopDevedoresBarComponent } from '../../../shared/components/line-bar/line-bar';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';
import { DataTableComponent, TotalConfig } from '../../../shared/components/data-table/data-table';
import { ColDef } from 'ag-grid-community';
import { colTexto, colMoeda, colData } from '../../../shared/components/data-table/table-helpers';

@Component({
  selector: 'app-pagar',
  standalone: true,
  imports: [
    DashboardHelpComponent,
    CommonModule,
    KpiCardComponent,
    TopDevedoresBarComponent,
    LineChartComponent,
    DataTableComponent,
    MultiSelectFilterComponent,
  ],
  template: `
    <div class="page dashboard-bi">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1 class="page-title">Análise <span>Contas a Pagar</span></h1>
          <p class="page-sub">
            Última atualização: <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong>
            • Próxima atualização: <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong>
          </p>
        </div>

        <div class="header-right">
          <app-multi-select-filter
            label="Fornecedor"
            icon="🙋"
            [opcoes]="svc.opcoesPessoa()"
            [selecionados]="svc.filtroPessoas()"
            (toggleId)="svc.togglePessoa($event)"
            (toggleTodasEvt)="svc.toggleTodasPessoas()"
          />

          <div class="periodo-picker">
            <input type="date" aria-label="Data inicial" class="input-date" [value]="svc.dataInicio()" (change)="onDataInicio($any($event.target).value)" />
            <span class="sep">→</span>
            <input type="date" aria-label="Data final" class="input-date" [value]="svc.dataFim()" (change)="onDataFim($any($event.target).value)" />
            <button class="btn-filtrar" [disabled]="svc.carregandoTaxaPagamento()" (click)="recarregar()">Filtrar</button>
            <app-dashboard-help [itens]="ajuda" painel="Contas a Pagar" rotulo="Ajuda do Dashboard"
              titulo="Como interpretar este painel"
              descricao="Entenda o significado de cada indicador apresentado nesta tela."
              dica="Os indicadores respeitam o período de vencimento, as empresas e as pessoas selecionadas." />
          </div>
        </div>
      </div>
      @if (svc.erro()) {
        <p class="erro-consulta" role="alert">{{ svc.erro() }}</p>
      } @else {
        <div class="kpi-grid">
          <app-kpi-card
            label="Saldo a Pagar" icon="💸" variant="danger"
            [value]="svc.kpiPagar().saldo"
            [delta]="svc.kpiPagar().variacaoSaldo"
            valueColor="var(--chart-orange)"
            [isCurrency]="true"
          />
          <app-kpi-card
            label="Saldo vencido" icon="⚠️" variant="danger"
            [value]="svc.kpiPagar().vencido"
            [showDelta]="false"
            [isCurrency]="true"
          />
          <app-kpi-card
            label="Vence em até 7 dias" icon="📅" variant="warning"
            [value]="svc.kpiPagar().venceEmAteSeteDias"
            [showDelta]="false"
            [isCurrency]="true"
          />
        </div>

        <div class="charts-row">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Rank por Empresa</h2>
                <p class="card-sub">Valor a Pagar por Empresa</p>
              </div>
            </div>
            <app-top-devedores-bar 
              [data]="svc.rankingaPagarParaGrafico()" 
              [valueColors]="[
                'var(--pos)',
                'var(--pos)'
              ]"
              [showDays]="false"
              [showPercentage]="true"
              [barColors]="[
                'var(--pos)',
                'var(--pos)'
              ]"
            />
          </div>

          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Saldo por faixa de vencimento</h2>
              </div>
            </div>
            <app-top-devedores-bar
              [data]="svc.composicaoPagamento()"
              [showDays]="false"
              [showPercentage]="true"
              [barColors]="['var(--neg)', 'var(--chart-orange)', 'var(--info)', 'var(--muted)']"
            />
          </div>
        </div>

        <div class="card chart-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">
                Evolução {{ svc.granularidadeGraficoPagamento() === 'mes' ? 'Mensal' : 'Diária' }}
              </h2>
              <p class="card-sub">Por data de vencimento</p>
            </div>
            <select class="select-mini" aria-label="Período do gráfico" [value]="svc.granularidadeGraficoPagamento()" (change)="onGranularidadePagamentoChange($any($event.target).value)">
              <option value="dia">Por dia</option>
              <option value="mes">Por mês</option>
            </select>
          </div>
          <app-line-chart [series]="svc.seriesPagamento()" />
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Títulos a pagar</h2>
            </div>
            <button class="btn-export-mini" (click)="exportarTaxaPorFornecedor()">Exportar Excel</button>
          </div>
          <app-data-table
            [dados]="svc.pagamentoFiltrado()"
            [colunas]="colunasPagamento"
            [totais]="totaisPagamento"
            nomeArquivo="pagar"
            rotulo="títulos"
          />
        </div>
      }
    </div>
  `,
})
export class PagarComponent implements OnInit {

  protected readonly svc = inject(PagarService);
  private readonly excelExport = inject(ExcelExportService);


  readonly ajuda: HelpItem[] = [
    { titulo: 'Saldo a pagar', descricao: 'Saldo em aberto no período filtrado pelo vencimento. Em títulos baixados parcialmente, considera somente o saldo restante.' },
    { titulo: 'Saldo vencido', descricao: 'Saldo de títulos com vencimento anterior a hoje, dentro dos filtros selecionados.' },
    { titulo: 'Vence em até 7 dias', descricao: 'Saldo de títulos com vencimento de hoje até sete dias corridos à frente, dentro dos filtros selecionados.' },
  ];


  ngOnInit(): void {
    this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim());
  }

  onDataInicio(v: string): void { this.svc.dataInicio.set(v); }
  onDataFim(v: string): void { this.svc.dataFim.set(v); }
  recarregar(): void { this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim()); }
  onGranularidadePagamentoChange(v: string): void {
    this.svc.setGranularidadePagamento(v as 'dia' | 'mes');
  }

  exportarTaxaPorFornecedor(): void {
    const dados = [...this.svc.pagamentoFiltrado()]
      .sort((a, b) => Number(b.valor_pendente) - Number(a.valor_pendente))
      .map(titulo => ({
        'Código': titulo.codigo,
        'Empresa': titulo.nome_empresa,
        'Fornecedor': titulo.nome_pessoa,
        'Documento': titulo.numero_documento,
        'Saldo a pagar (R$)': titulo.valor_pendente,
        'Ordem': titulo.ordem,
        'Origem': titulo.origem,
        'Forma de Cobrança': titulo.descricao_forma_cobranca,
        'Status': titulo.status_financeiro,
        'Data Vencimento': titulo.data_vencimento,
      }));

    this.excelExport.exportar(dados, 'pagamento_por_fornecedor');
  }

  protected readonly colunasPagamento: ColDef[] = [
    colTexto('codigo', 'Código', { width: 90, pinned: 'left' }),
    colTexto('nome_empresa', 'Empresa', { width: 150, pinned: 'left' }),
    colTexto('nome_pessoa', 'Fornecedor', { width: 220, pinned: 'left' }),
    colTexto('numero_documento', 'Documento', { width: 140 }),
    colMoeda('valor_pendente', 'Saldo a Pagar', { width: 150 }),
    colTexto('ordem', 'Ordem', { width: 100 }),
    colTexto('origem', 'Origem', { width: 120 }),
    colTexto('descricao_forma_cobranca', 'Cobrança', { width: 140 }),
    colTexto('status_financeiro', 'Status', { width: 120 }),
    colData('data_vencimento', 'Vencimento', { width: 120, sort: 'asc' }),
  ];

  protected readonly totaisPagamento: TotalConfig[] = [
    { campo: 'quantidade_titulos', label: 'Quantidade de títulos', tipo: 'numero', valor: () => 1 },
    { campo: 'valor_pendente', label: 'Valor total dos títulos' },
  ];

}
