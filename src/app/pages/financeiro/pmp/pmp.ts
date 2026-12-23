import { DashboardHelpComponent } from '../../../shared/components/dashboard-help/dashboard-help';
import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { PmpService } from '../../../shared/services/financeiro/pmp.service';
import { KpiCardComponent } from '../../../shared/components/pmp-pmr/kpi-card/kpi-card';
import { HelpItem } from '../../../shared/models/config.models';
import { DataTableComponent, TotalConfig } from '../../../shared/components/data-table/data-table';
import { ColDef } from 'ag-grid-community';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { PmpColumnProviders } from '../../../shared/components/tables/pmp_pmr/column-providers';
import { colTexto, colMoeda, colData, colNumero } from '../../../shared/components/data-table/table-helpers';
import { ListPmp } from '../../../shared/models/financeiro/financeiro.models';

@Component({
  selector: 'app-pmp',
  standalone: true,
  imports: [DashboardHelpComponent, CommonModule, KpiCardComponent, DataTableComponent, LineChartComponent],
  template: `
    <div class="page dashboard-bi">
      <div class="page-header">
        <div>
          <h1 class="page-title">Análise <span>Prazo Médio de Pagamento</span></h1>
          <p class="page-sub">
            Última atualização:
            <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong>

            • Próxima atualização:
            <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong>
          </p>
        </div>

        <div class="header-right">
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
            <app-dashboard-help [itens]="ajuda" painel="Prazo Médio de Pagamento" rotulo="Ajuda do Dashboard"
              titulo="Como interpretar este painel"
              descricao="Entenda o significado de cada indicador apresentado nesta tela e como utilizá-los na tomada de decisão."
              dica="Todos os indicadores respeitam os filtros de período e empresas selecionadas." />
          </div>
        </div>
      </div>
        <div class="kpi-grid">
          <app-kpi-card
            label="PMP — Dias"
            icon="⏱️"
            variant="info"
            [value]="svc.kpisPmp().pmpDias"
            [delta]="svc.kpisPmp().variacaoPmp"
            [isCurrency]="false"
            suffix=" dias"
          />
          <app-kpi-card
            label="Quantidade de Títulos"
            icon="📋"
            variant="warning"
            [value]="svc.kpisPmp().qtdTitulos"
            [delta]="svc.kpisPmp().variacaoQtd"
            [isCurrency]="false"
          />
          <app-kpi-card
            label="Valor Médio"
            icon="💰"
            variant="success"
            [value]="svc.kpisPmp().valorMedio"
            [delta]="svc.kpisPmp().variacaoValor"
            [isCurrency]="true"
          />
          <app-kpi-card
            label="Valor Total"
            icon="💵"
            variant="danger"
            [value]="svc.kpisPmp().valorTotal"
            [delta]="svc.kpisPmp().variacaoValor"
            [isCurrency]="true"
          />
        </div>
        
        <div class="card chart-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">
                Evolução {{ svc.granularidadeGraficoPagamento() === 'mes' ? 'Mensal' : 'Diária' }}
              </h2>
              <p class="card-sub">Prazo médio de pagamento (dias)</p>
            </div>
            <select class="select-mini" aria-label="Período do gráfico" [value]="svc.granularidadeGraficoPagamento()" (change)="onGranularidadePagamentoChange($any($event.target).value)">
              <option value="dia">Por dia</option>
              <option value="mes">Por mês</option>
            </select>
          </div>
          <app-line-chart [series]="svc.seriesPagamento()" />
        </div>

        <div class="agrupamentos-row">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">PMP por Fornecedor</h2>
                <p class="card-sub">Top 10 maiores valores</p>
              </div>
            </div>
            <div class="agrupamento-list">
              <div *ngFor="let item of svc.agrupamentoPmpFornecedor()" class="agrupamento-item">
                <div class="agrupamento-info">
                  <div class="agrupamento-nome">{{ item.label }}</div>
                  <div class="agrupamento-stats">
                    <span class="stat">{{ item.pmpDias }} dias</span>
                    <span class="stat">{{ item.qtdTitulos }} títulos</span>
                  </div>
                </div>
                <div class="agrupamento-valor">
                  <div class="valor">{{ item.valorTotal | currency }}</div>
                  <div class="percentual">{{ item.percentualTotal.toFixed(1) }}%</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Títulos - PMP</h2>
            </div>
            <button class="btn-export-mini" (click)="exportarPmp()">Exportar Excel</button>
          </div>
          <app-data-table
            [dados]="svc.titulosPmp()"
            [colunas]="colunasPmp"
            [totais]="totaisPmp"
            nomeArquivo="pmp"
            rotulo="títulos"
          />
        </div>
    </div>
  `,
})
export class PmpComponent implements OnInit {
  protected readonly svc = inject(PmpService);
  private readonly excelExport = inject(ExcelExportService);

  onGranularidadePagamentoChange(v: string): void {
    this.svc.setGranularidadePagamento(v as 'dia' | 'mes');
  }


  readonly ajuda: HelpItem[] = [
    {
      titulo: 'PMP (Prazo Médio de Pagamento)',
      descricao:
        'Representa o tempo médio, em dias, que a empresa leva para pagar seus fornecedores. Quanto maior o PMP, maior é o prazo utilizado para realizar os pagamentos. Calculo soma de todos os títulos pagar (data_baixa - data_emissao) / Quantidade de títulos pagar'
    },
    {
      titulo: 'Quantidade de Títulos',
      descricao:
        'Quantidade total de títulos considerados no cálculo do período selecionado. Cada título representa um documento financeiro de pagamento ou recebimento.'
    },
    {
      titulo: 'Valor Médio',
      descricao:
        'Valor financeiro médio dos títulos do período. É calculado dividindo o Valor Total pela Quantidade de Títulos.'
    },
    {
      titulo: 'Valor Total',
      descricao:
        'Soma de todos os títulos considerados no período selecionado.'
    },
    {
      titulo: 'PMP por Fornecedor',
      descricao:
        'Ranking dos fornecedores com maior volume financeiro. Também apresenta o prazo médio de pagamento e a quantidade de títulos de cada fornecedor.'
    },
    {
      titulo: 'Tabela de Títulos',
      descricao:
        'Lista detalhada dos títulos utilizados nos cálculos do dashboard, permitindo consultar valores, datas, fornecedores ou clientes e demais informações financeiras.'
    },
    {
      titulo: 'Última Atualização',
      descricao:
        'Data e horário da última execução do processo ETL responsável pela atualização das informações apresentadas neste dashboard.'
    },
    {
      titulo: 'Próxima Atualização',
      descricao:
        'Previsão da próxima atualização automática dos dados. O dashboard é atualizado a cada 30 minutos.'
    },
    {
      titulo: 'Filtros',
      descricao:
        'Todos os indicadores respeitam o período selecionado e as empresas escolhidas no filtro global do sistema.'
    }
  ];


  ngOnInit(): void {
    this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim());
  }

  onDataInicio(v: string): void {
    this.svc.dataInicio.set(v);
  }

  onDataFim(v: string): void {
    this.svc.dataFim.set(v);
  }

  recarregar(): void {
    this.svc.carregar(this.svc.dataInicio(), this.svc.dataFim());
  }

  exportarPmp(): void {
    const dados = this.svc.titulosPmp().map(f => ({
      'Código': f.codigo_titulo,
      'Empresa': f.nome_empresa,
      'Fornecedor': f.nome_pessoa,
      'Documento': f.numero_documento,
      'Valor Esperado (R$)': f.valor_total,
      'Valor Pago (R$)': f.valor_pago,
      'Ordem': f.ordem,
      'Origem': f.origem,
      'Forma de Cobrança': f.descricao_forma_cobranca,
      'Status': f.status_financeiro,
      'Data Vencimento': f.data_vencimento,
      'Data Baixa': f.data_baixa,
      'Dias Pagamento': f.dias_pagamento,
    }));

    this.excelExport.exportar(dados, 'titulos_pmp');
  }

  readonly colunasPmp: ColDef<ListPmp>[] = [
    colTexto('codigo_titulo', 'Título', { width: 90, pinned: 'left' }),
    colTexto('nome_empresa', 'Empresa', { width: 150, pinned: 'left' }),
    colTexto('nome_pessoa', 'Fornecedor', { width: 220, pinned: 'left' }),
    colTexto('numero_documento', 'Documento', { width: 140 }),
    colTexto('ordem', 'Ordem', { width: 100 }),
    colTexto('descricao_forma_cobranca', 'Cobrança', { width: 140 }),
    colMoeda('valor_total', 'Valor a Pagar', { width: 150 }),
    colMoeda('valor_pago', 'Valor Pago', { width: 150 }),
    colData('data_emissao', 'Emissão', { width: 120, sort: 'asc' }),
    colData('data_baixa', 'Baixa', { width: 120 }),
    colNumero('dias_pagamento', 'Dias Pagamento', { width: 130 }),
  ];

  protected readonly totaisPmp: TotalConfig[] = [
    { campo: 'valor_pago', label: 'Total Pago' },
  ];
}
