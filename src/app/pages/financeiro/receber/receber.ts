import { DashboardHelpComponent } from '../../../shared/components/dashboard-help/dashboard-help';
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReceberService } from '../../../shared/services/financeiro/receber.service';
import { HelpItem } from '../../../shared/models/config.models';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { TopDevedoresBarComponent } from '../../../shared/components/line-bar/line-bar';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { TaxaRecebimentoColumnProvider } from '../../../shared/components/tables/pagar_receber/column-providers';
import { DataTableComponent, TotalConfig } from '../../../shared/components/data-table/data-table';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';

@Component({
  selector: 'app-taxa',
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
          <h1 class="page-title">Análise <span>Contas a Receber</span></h1>
          <p class="page-sub">
            Última atualização: <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong>
            • Próxima atualização: <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong>
          </p>
        </div>

        <div class="header-right">
          <app-multi-select-filter
            label="Clientes"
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
            <button class="btn-filtrar" [disabled]="svc.carregandoTaxaRecebimento()" (click)="recarregar()">Filtrar</button>
            <app-dashboard-help [itens]="ajuda" painel="Contas a Receber" rotulo="Ajuda do Dashboard"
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
            label="Saldo a Receber" icon="💰" variant="danger"
            [value]="svc.kpiReceber().saldo"
            [delta]="svc.kpiReceber().variacaoSaldo"
            valueColor="var(--info)"
            [isCurrency]="true"
          />
          <app-kpi-card
            label="Saldo vencido" icon="⚠️" variant="danger"
            [value]="svc.kpiReceber().vencido"
            [showDelta]="false"
            [isCurrency]="true"
          />
          <app-kpi-card
            label="Vence em até 7 dias" icon="📅" variant="warning"
            [value]="svc.kpiReceber().venceEmAteSeteDias"
            [showDelta]="false"
            [isCurrency]="true"
          />
        </div>

        <div class="charts-row">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Rank por Empresa</h2>
                <p class="card-sub">Saldo a Receber por Empresa</p>
              </div>
            </div>
            <app-top-devedores-bar
              [data]="svc.rankingaReceberParaGrafico()"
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
              [data]="svc.composicaoRecebimento()"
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
                Evolução {{ svc.granularidadeGraficoRecebimento() === 'mes' ? 'Mensal' : 'Diária' }}
              </h2>
              <p class="card-sub">Por data de vencimento</p>
            </div>
            <select class="select-mini" aria-label="Período do gráfico" [value]="svc.granularidadeGraficoRecebimento()" (change)="onGranularidadeRecebimentoChange($any($event.target).value)">
              <option value="dia">Por dia</option>
              <option value="mes">Por mês</option>
            </select>
          </div>
            <app-line-chart [series]="svc.seriesRecebimento()" />
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Títulos a receber</h2>
            </div>
            <button class="btn-export-mini" (click)="exportarTaxaPorCliente()">Exportar Excel</button>
          </div>
          <div class="table-wrapper">
            <app-data-table
              [dados]="svc.recebimentoFiltrado()"
              [colunas]="colunasRecebimento"
              [totais]="totaisRecebimento"
              nomeArquivo="receber"
              rotulo="títulos"
            />
          </div>
        </div>
      }
    </div>
  `,
})
export class ReceberComponent implements OnInit {
  private readonly recebimentoColunasProvider = new TaxaRecebimentoColumnProvider();

  protected readonly colunasRecebimento = this.recebimentoColunasProvider.getColunas();

  protected readonly totaisRecebimento: TotalConfig[] = [
    { campo: 'quantidade_titulos', label: 'Quantidade de títulos', tipo: 'numero', valor: () => 1 },
    { campo: 'valor_pendente', label: 'Valor total dos títulos' },
  ];

  protected readonly svc = inject(ReceberService);
  private readonly excelExport = inject(ExcelExportService);


  readonly ajuda: HelpItem[] = [
    { titulo: 'Saldo a receber', descricao: 'Saldo em aberto no período filtrado pelo vencimento. Em títulos baixados parcialmente, considera somente o saldo restante.' },
    { titulo: 'Saldo vencido', descricao: 'Saldo de títulos com vencimento anterior a hoje, dentro dos filtros selecionados.' },
    { titulo: 'Vence em até 7 dias', descricao: 'Saldo de títulos com vencimento de hoje até sete dias corridos à frente, dentro dos filtros selecionados.' },
  ];


  ngOnInit(): void {
    this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim());
  }

  onDataInicio(v: string): void { this.svc.dataInicio.set(v); }
  onDataFim(v: string): void { this.svc.dataFim.set(v); }
  recarregar(): void { this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim()); }

  onGranularidadeRecebimentoChange(v: string): void {
    this.svc.setGranularidadeRecebimento(v as 'dia' | 'mes');
  }

  exportarTaxaPorCliente(): void {
    const dados = [...this.svc.recebimentoFiltrado()]
      .sort((a, b) => Number(b.valor_pendente) - Number(a.valor_pendente))
      .map(titulo => ({
        'Código': titulo.codigo,
        'Empresa': titulo.nome_empresa,
        'Cliente': titulo.nome_pessoa,
        'Documento': titulo.numero_documento,
        'Saldo a receber (R$)': titulo.valor_pendente,
        'Ordem': titulo.ordem,
        'Origem': titulo.origem,
        'Forma de Cobrança': titulo.descricao_forma_cobranca,
        'Status': titulo.status_financeiro,
        'Data Vencimento': titulo.data_vencimento,
      }));

    this.excelExport.exportar(dados, 'recebimento_por_cliente');
  }
}
