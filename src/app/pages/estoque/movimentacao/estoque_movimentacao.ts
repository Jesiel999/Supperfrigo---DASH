import { DashboardHelpComponent } from '../../../shared/components/dashboard-help/dashboard-help';
import { Component, inject } from '@angular/core';
import { EstoqueService }             from '../../../shared/services/estoque/estoque.service';
import { KpiCardComponent }           from '../../../shared/components/kpi-card/kpi-card';
import { KpiCardInvertComponent }     from '../../../shared/components/kpi-card-invert/kpi-card';
import { DonutChartComponent }        from '../../../shared/components/donut-chart/donut-chart';
import { DonutChartEmpComponent }     from '../../../shared/components/donut-chart-emp/donut-chart';
import { TopDevedoresBarComponent }   from '../../../shared/components/line-bar/line-bar';
import { DataTableComponent }         from '../../../shared/components/data-table/data-table';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { HelpItem } from '../../../shared/models/config.models';
import { EstoqueColumnProvider } from '../../../shared/components/tables/sances/estoque/column-providers';


@Component({
  selector: 'app-estoque',
  standalone: true,
  imports: [
    DashboardHelpComponent,
    KpiCardComponent,
    KpiCardInvertComponent,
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
          <h1 class="page-title">Estoque atual de <span>peças</span></h1>

          <p class="page-sub">
            Estoque atual • Última atualização:
            <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong>
          </p>
        </div>

        <div class="header-right">
          <div class="stock-filters">
            <input class="stock-filter" type="search" aria-label="Buscar produto" placeholder="Produto, código ou referência"
              [value]="svc.busca()" (input)="svc.setBusca($any($event.target).value)"
              (keydown.enter)="svc.aplicarFiltros()" />
            <app-multi-select-filter label="Categoria" icon="🏷️" rotuloVazio="Sem filtro"
              [mostrarId]="false" [marcarSomenteResultados]="true"
              [opcoes]="svc.categorias()" [selecionados]="svc.categoriasSelecionadas()"
              (toggleId)="svc.alternarClassificacao('categorias', $event)"
              (selecaoEmLote)="svc.selecionarClassificacoes('categorias', $event)" />
            <app-multi-select-filter label="Grupo" icon="📦" rotuloVazio="Sem filtro"
              [mostrarId]="false" [marcarSomenteResultados]="true"
              [opcoes]="svc.grupos()" [selecionados]="svc.gruposSelecionados()"
              (toggleId)="svc.alternarClassificacao('grupos', $event)"
              (selecaoEmLote)="svc.selecionarClassificacoes('grupos', $event)" />
            <select class="stock-filter" aria-label="Situação do estoque" [value]="svc.status() ?? ''"
              (change)="svc.setStatus($any($event.target).value)">
              <option value="">Todos os status</option>
              <option value="COM_SALDO">Com saldo</option>
              <option value="SEM_SALDO">Sem saldo</option>
              <option value="NEGATIVO">Saldo negativo</option>
              <option value="INATIVO">Inativo</option>
            </select>
            <button class="btn-apply" type="button" (click)="svc.aplicarFiltros()">Aplicar</button>
          </div>

          <div class="periodo-picker">
            <app-dashboard-help [itens]="ajuda" painel="Estoque" rotulo="Ajuda do Dashboard"
              titulo="Como interpretar este painel"
              descricao="Entenda o significado de cada indicador apresentado nesta tela e como utilizá-los na tomada de decisão."
              dica="Todos os indicadores respeitam o período e as empresas selecionadas no filtro global." />
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <app-kpi-card
          label="Valor do Estoque"
          icon="💰"
          variant="success"
          [value]="svc.kpis().valorEstoqueTotal"
          valueColor="var(--warn)"
          [isCurrency]="true"
          [showDelta]="false"
        />
        <app-kpi-card-invert
          label="Quantidade em Estoque"
          icon="📄"
          variant="info"
          [value]="svc.kpis().qtdItens"
          valueColor="var(--info)"
          [isCurrency]="false"
          [showDelta]="false"
        />
        <app-kpi-card
          label="Produtos distintos"
          icon="🔩"
          variant="info"
          [value]="svc.kpis().produtos"
          valueColor="var(--info)"
          [isCurrency]="false"
          [showDelta]="false"
        />
        <app-kpi-card
          label="Produtos com Saldo"
          icon="📦"
          variant="success"
          [value]="svc.kpis().produtosComSaldo"
          valueColor="var(--chart-teal)"
          [isCurrency]="false"
          [showDelta]="false"
        />
      </div>

      <div class="charts-row">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Custo do estoque por empresa</h2>
            <p class="card-sub">Saldo multiplicado pelo custo médio disponível</p>
            </div>
          </div>
          <app-top-devedores-bar
            [data]="svc.valorPorEmpresa()"
            [valueColors]="['var(--warn)','var(--warn)']"
            [showDays]="false"
            [showPercentage]="true"
            [barColors]="['var(--warn)','var(--warn)']"
          />
        </div>

        <div class="card donut-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Distribuição por Empresa</h2>
              <p class="card-sub">% do valor total em estoque</p>
            </div>
          </div>
          <app-donut-chart-emp
            [faixas]="svc.distribuicaoPorEmpresa()"
            [totalTitulos]="svc.produtosFiltrados().length"
          />
        </div>
      </div>

      <div class="charts-row">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Maiores Produtos</h2>
              <p class="card-sub">Por custo total conhecido na posição atual</p>
            </div>
            <button class="btn-export-mini" (click)="exportarMaioresProdutos()">
              Exportar Excel
            </button>
          </div>
          <app-top-devedores-bar
            [data]="svc.maioresProdutos()"
            [valueColors]="['var(--chart-teal)']"
            [showDays]="false"
            [showPercentage]="true"
            [barColors]="['var(--chart-teal)']"
          />
        </div>

        <div class="card donut-card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Por Grupo</h2>
              <p class="card-sub">Valor de custo conhecido por grupo</p>
            </div>
          </div>
          <app-donut-chart
            [faixas]="svc.porGrupo()"
            [totalClientes]="svc.kpis().qtdItens"
          />
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Produtos em Estoque</h2>
            <p class="card-sub">
            {{ svc.total() }} linhas · posição atual
            </p>
          </div>

            <button class="btn-export-mini" (click)="exportarProdutosEstoque()">
              Exportar Excel
            </button>
        </div>

        @if (svc.erro()) {
          <p class="stock-error" role="alert">{{ svc.erro() }}</p>
        }
        @if (svc.erroCatalogo()) {
          <p class="stock-error" role="alert">Não foi possível carregar as categorias e os grupos.</p>
        }
        @if (svc.carregando()) {
          <p class="stock-loading" role="status">Atualizando estoque…</p>
        }
        <app-data-table
          [dados]="svc.produtosFiltrados()"
          [colunas]="colunas"
        />
        <div class="stock-pagination">
          <button type="button" class="btn-apply" [disabled]="svc.pagina() <= 1 || svc.carregando()"
            (click)="svc.paginaAnterior()">Anterior</button>
          <span>Página {{ svc.pagina() }} de {{ svc.paginas() }}</span>
          <button type="button" class="btn-apply"
            [disabled]="svc.pagina() >= svc.paginas() || svc.carregando()"
            (click)="svc.proximaPagina()">Próxima</button>
        </div>
      </div>
    </div>
  `,
})
export class EstoqueComponent {
  private readonly colunasProvider = new EstoqueColumnProvider();
  protected readonly colunas = this.colunasProvider.getColunas();
  protected readonly nomeArquivo = this.colunasProvider.getNomeArquivoExport();


  protected readonly svc = inject(EstoqueService);


  readonly ajuda: HelpItem[] = [
    {
      titulo: 'Valor do Estoque',
      descricao:
        'Soma financeira (saldo × custo médio) de todos os produtos na posição mais recente do período selecionado.'
    },
    {
      titulo: 'Quantidade em Estoque',
      descricao:
        'Soma dos saldos físicos informados pela origem, filtrada pelas empresas e critérios selecionados.'
    },
    {
      titulo: 'Produtos distintos',
      descricao:
        'Contagem distinta de códigos de produto na posição corrente. Um produto em mais de uma empresa conta uma vez neste indicador.'
    },
    {
      titulo: 'Produtos com Saldo',
      descricao:
        'Quantidade de linhas produto-empresa com saldo físico maior que zero.'
    },
    {
      titulo: 'Valor por Empresa',
      descricao:
        'Estimativa de custo calculada por saldo multiplicado pelo custo médio informado. A API também informa quantas linhas não têm custo cadastrado.'
    },
    {
      titulo: 'Distribuição por Empresa',
      descricao:
        'Participação percentual de cada empresa no valor total em estoque.'
    },
    {
      titulo: 'Maiores Produtos',
      descricao:
        'Ranking dos produtos com maior valor financeiro em estoque.'
    },
    {
      titulo: 'Por Grupo',
      descricao:
        'Distribuição do custo conhecido por descrição de grupo retornada pela origem.'
    },
    {
      titulo: 'Última Atualização',
      descricao:
        'Data e horário da última sincronização realizada pelo processo ETL.'
    },
    {
      titulo: 'Filtros',
      descricao:
        'Empresa, busca, categorias, grupos e status filtram os indicadores, os gráficos e a tabela. Em Categoria e Grupo, busque um termo e use Marcar todas para selecionar os resultados da busca.'
    }
  ];


  recarregar(): void {
    this.svc.carregar();
  }

  private readonly excelExport = inject(ExcelExportService);

  exportarMaioresProdutos(): void {
    const dados = this.svc.maioresProdutos().map(d => ({
      'Produto': d.nome,
      'Valor Total (R$)': d.valor,
      'Percentual (%)': d.percentual.toFixed(2),
    }));

    this.excelExport.exportar(dados, 'maiores_produtos_estoque');
  }

  exportarProdutosEstoque(): void {
    const dados = this.svc.produtosFiltrados().map(p => ({
      'Código': p.codigo_produto,
      'Empresa': p.empresa_nome,
      'Produto': p.produto_descricao,
      'Categoria': p.categoria,
      'Grupo': p.grupo,
      'Saldo': p.qtd_estoque,
      'Custo Médio Unitário (R$)': p.custo_medio,
      'Custo Total do Estoque (R$)': p.valor_estoque_custo,
      'Valor potencial de venda (R$)': p.valor_estoque_venda,
      'Reservado': p.qtd_reservada,
      'Situação': p.status_estoque,
      'Data': p.data_processamento,
    }));

    this.excelExport.exportar(dados, 'produtos_em_estoque');
  }

}
