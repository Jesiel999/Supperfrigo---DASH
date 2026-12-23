import { DashboardHelpComponent } from '../../../shared/components/dashboard-help/dashboard-help';
import { Component, OnInit, inject } from '@angular/core';
import { InadimplenciaService }       from '../../../shared/services/financeiro/inadimplencia.service';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { KpiCardComponent }           from '../../../shared/components/kpi-card/kpi-card';
import { KpiCardInvertComponent } from '../../../shared/components/kpi-card-invert/kpi-card';
import { DonutChartComponent }        from '../../../shared/components/donut-chart/donut-chart';
import { DonutChartEmpComponent }        from '../../../shared/components/donut-chart-emp/donut-chart';
import { TopDevedoresBarComponent }   from '../../../shared/components/line-bar/line-bar';
import { DataTableComponent, TotalConfig } from '../../../shared/components/data-table/data-table';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { HelpItem } from '../../../shared/models/config.models';
import { InadimplenciaColumnProvider } from '../../../shared/components/tables/inadimplencia/column-providers';


@Component({
  selector: 'app-inadimplencia',
  standalone: true,
  imports: [
    DashboardHelpComponent,
    KpiCardComponent,
    KpiCardInvertComponent,
    LineChartComponent,
    DonutChartComponent,
    DonutChartEmpComponent,
    TopDevedoresBarComponent,
    DataTableComponent,
    MultiSelectFilterComponent,
  ],
  template: `
    <div class="page dashboard-bi">

      <div class="page-header">
        <div>
          <h1 class="page-title">Dashboard de <span>Inadimplência</span></h1>
          

          <p class="page-sub">
            Última atualização:
            <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong>

            • Próxima atualização:
            <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong>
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
            <input
              type="date" aria-label="Data inicial"
              class="input-date"
              [value]="svc.dataInicio()"
              (change)="onDataInicio($any($event.target).value)"
            />
            <span class="sep">→</span>
            <input
              type="date" aria-label="Data final"
              class="input-date"
              [value]="svc.dataFim()"
              (change)="onDataFim($any($event.target).value)"
            />
            <button class="btn-filtrar" (click)="recarregar()">Filtrar</button>
            <app-dashboard-help [itens]="ajuda" painel="Inadimplência" rotulo="Ajuda do Dashboard"
              titulo="Como interpretar este painel"
              descricao="Entenda o significado de cada indicador apresentado nesta tela e como utilizá-los na tomada de decisão."
              dica="Todos os indicadores respeitam os filtros de período e empresas selecionadas." />
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <app-kpi-card
          label="Total Inadimplente"
          icon="🚨"
          variant="danger"
          [value]="svc.kpis().totalInadimplente"
          [delta]="svc.kpis().variacaoTotal"
          valueColor="var(--neg)"
          [isCurrency]="true"
        />
        <app-kpi-card-invert
          label="Quantidade de Títulos"
          icon="📄"
          variant="success"
          [value]="svc.kpis().qtdTitulosAtual"
          [delta]="svc.kpis().variacaoTitulos"
          valueColor="var(--info)"
          [isCurrency]="false"
        />
        <app-kpi-card
          label="Ticket Médio"
          icon="💵"
          variant="info"
          [value]="svc.kpis().ticketMedio"
          [delta]="svc.kpis().variacaoTicket"
          valueColor="var(--info)"
          [isCurrency]="true"
        />
        <app-kpi-card
          label="Clientes Inadimplentes"
          icon="👥"
          variant="warning"
          [value]="svc.kpis().clientesInadimplentes"
          [delta]="svc.kpis().variacaoClientes"
            valueColor="var(--info)"
          [isCurrency]="false"
        />
      </div>
      
      <div class="charts-row">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Valor por Empresa</h2>
              <p class="card-sub">Total inadimplente</p>
            </div>
          </div>
          <app-top-devedores-bar 
            [data]="svc.valorPorEmpresa()" 
            [valueColors]="[
              'var(--neg)',
              'var(--neg)'
            ]"
            [showDays]="true"
            [showPercentage]="true"
            [barColors]="[
              'var(--neg)',
              'var(--neg)'
            ]"
          />
        </div>

        <div class="card donut-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Distribuição por Empresa</h2>
              <p class="card-sub">% do valor total inadimplente</p>
            </div>
          </div>
          <app-donut-chart-emp
            [faixas]="svc.distribuicaoPorEmpresa()"
            [totalTitulos]="svc.totalTitulos()"
          />
        </div>
      </div>

      <div class="charts-row">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Maiores Devedores</h2>
              <p class="card-sub">Por valor total inadimplente</p>
            </div>
            <button class="btn-export-mini" (click)="exportarMaioresDevedores()">
              Exportar Excel
            </button>
          </div>
          <app-top-devedores-bar 
            [data]="svc.topDevedores()"
            [valueColors]="[
              'var(--neg)'
            ]"
            [showDays]="true"
            [showPercentage]="true"
            [barColors]="[
              'var(--neg)'
            ]"
          />
        </div>
        
        <div class="card donut-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Por Faixa de Atraso</h2>
              <p class="card-sub">Distribuição atual</p>
            </div>
          </div>
          <app-donut-chart
            [faixas]="svc.faixasAtraso()"
            [totalClientes]="svc.kpis().clientesInadimplentes"
          />
        </div>    
      </div>

            
      <div class="card chart-card">
        <div class="card-header">
          <div>
            <h2 class="card-title">
              Evolução {{ svc.granularidadeGrafico() === 'mes' ? 'Mensal' : 'Diária' }} — Inadimplência
            </h2>
          </div>

          <div class="chart-controls">
            <select
              class="select-mini" aria-label="Métrica do gráfico"
              [value]="svc.metricaGrafico()"
              (change)="onMetricaChange($any($event.target).value)"
            >
              <option class="option-card" value="valor">Valor (R$)</option>
              <option class="option-card" value="clientes">Clientes</option>
            </select>

            <select
              class="select-mini" aria-label="Período do gráfico"
              [value]="svc.granularidadeGrafico()"
              (change)="onGranularidadeChange($any($event.target).value)"
            >
              <option class="option-card" value="dia">Por dia</option>
              <option class="option-card" value="mes">Por mês</option>
            </select>
          </div>
        </div>

        <app-line-chart [series]="svc.serieInadimplencia()" />
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Títulos Inadimplentes</h2>
            <p class="card-sub">
              {{ svc.clientesFiltrados().length }} títulos · ordenado por vencimento
            </p>
          </div>
          
            <button class="btn-export-mini" (click)="exportarTitulosInadimplentes()">
              Exportar Excel
            </button>
        </div>

        <app-data-table
          [dados]="svc.clientesFiltrados()"
          [colunas]="colunas"
          [totais]="totaisInadimplencia"
          nomeArquivo="inadimplencia"
          rotulo="títulos"
        />
      </div>
    </div>
  `,
})
export class InadimplenciaComponent implements OnInit {
  private readonly colunasProvider = new InadimplenciaColumnProvider();
  protected readonly colunas = this.colunasProvider.getColunas();
  protected readonly nomeArquivo = this.colunasProvider.getNomeArquivoExport();

  protected readonly totaisInadimplencia: TotalConfig[] = [
    { campo: 'quantidade_titulos', label: 'Quantidade de títulos', tipo: 'numero', valor: () => 1 },
    { campo: 'valor_total', label: 'Valor total dos títulos' },
  ];

  onGranularidadeChange(v: string): void {
    this.svc.setGranularidadeGrafico(v as 'dia' | 'mes');
  }

  onMetricaChange(v: string): void {
    this.svc.setMetricaGrafico(v as 'valor' | 'clientes');
  }

  protected readonly svc = inject(InadimplenciaService);


  readonly ajuda: HelpItem[] = [
    {
      titulo: 'Total Inadimplente',
      descricao:
        'Representa a soma financeira de todos os títulos vencidos e ainda não baixados dentro do período selecionado.'
    },
    {
      titulo: 'Quantidade de Títulos',
      descricao:
        'Quantidade total de títulos inadimplentes considerados nos indicadores.'
    },
    {
      titulo: 'Ticket Médio',
      descricao:
        'Valor médio dos títulos inadimplentes. É calculado dividindo o Total Inadimplente pela Quantidade de Títulos.'
    },
    {
      titulo: 'Clientes Inadimplentes',
      descricao:
        'Quantidade de clientes distintos que possuem pelo menos um título em atraso.'
    },
    {
      titulo: 'Valor por Empresa',
      descricao:
        'Ranking por empresa do valor financeiro inadimplente.'
    },
    {
      titulo: 'Distribuição por Empresa',
      descricao:
        'Distribuição dos títulos por Empresa.'
    },
    {
      titulo: 'Maiores Devedores',
      descricao:
        'Ranking dos clientes com maior valor financeiro inadimplente.'
    },
    {
      titulo: 'Faixa de Atraso',
      descricao:
        'Distribuição dos títulos conforme a quantidade de dias em atraso.'
    },
    {
      titulo: 'Evolução Diária',
      descricao:
        'Mostra a evolução diária dos valores/clientes inadimplentes considerando a data de vencimento. Onde é possível filtrar por Mês/Dia.'
    },
    {
      titulo: 'Última Atualização',
      descricao:
        'Data e horário da última sincronização realizada pelo processo ETL.'
    },
    {
      titulo: 'Filtros',
      descricao:
        'O período afeta todos os indicadores, inclusive a tabela. Já o filtro de Cliente afeta os KPIs, o gráfico, os maiores devedores e as faixas de atraso — mas não filtra a tabela de títulos, que sempre mostra todos os clientes.'
    }
  ];


  ngOnInit(): void {
    this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim());
  }

  onDataInicio(v: string): void { this.svc.dataInicio.set(v); }
  onDataFim(v: string): void    { this.svc.dataFim.set(v); }

  recarregar(): void {
    this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim());
  }

  private readonly excelExport = inject(ExcelExportService);

  exportarMaioresDevedores(): void {
    const dados = this.svc.topDevedores().map(d => ({
      'Cliente': d.nome,
      'Valor Total (R$)': d.valor,
      'Percentual (%)': d.percentual.toFixed(2),
      'Dias de Atraso (média)': d.diasAtrasoMedio,
    }));

    this.excelExport.exportar(dados, 'maiores_devedores');
  }

  exportarTitulosInadimplentes(): void {
    const dados = this.svc.clientesFiltrados().map(c => ({
      'Código': c.codigo,
      'Empresa': c.nome_empresa,
      'Cliente': c.nome_pessoa,
      'Documento': c.documento,
      'Ordem': c.ordem,
      'Cobrança': c.descricao_forma_cobranca,
      'Valor Total (R$)': c.valor_total,
      'Vencimento': c.data_vencimento,
      'Dias em Atraso': c.dias_atraso,
      'Status': c.status
    }));

    this.excelExport.exportar(dados, 'titulos_inadimplentes');
  }

}
