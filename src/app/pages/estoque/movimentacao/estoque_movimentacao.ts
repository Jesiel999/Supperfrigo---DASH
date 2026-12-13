import { Component, inject, signal } from '@angular/core';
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
    KpiCardComponent,
    KpiCardInvertComponent,
    DonutChartComponent,
    DonutChartEmpComponent,
    TopDevedoresBarComponent,
    DataTableComponent,
    MultiSelectFilterComponent,
],
  template: `
    <div class="page">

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
            <input class="stock-filter" type="search" placeholder="Produto, código ou referência"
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
            <select class="stock-filter" [value]="svc.status() ?? ''"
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
            <button
                class="help-btn"
                (click)="abrirAjuda()"
                title="Ajuda do Dashboard">
                <span>?</span>
            </button>
            @if (ajudaAberta()) {
              <div class="help-backdrop" (click)="fecharAjuda()">
                  <div class="help-modal" (click)="$event.stopPropagation()">
                      <div class="help-header">
                          <div>
                              <div class="help-badge">
                                  📦 Dashboard Estoque
                              </div>
                              <h2>Como interpretar este Dashboard</h2>
                              <p>
                                  Entenda o significado de cada indicador apresentado
                                  nesta tela e como utilizá-los na tomada de decisão.
                              </p>
                          </div>
                          <button class="close-btn" (click)="fecharAjuda()">
                              ✕
                          </button>
                      </div>
                      <div class="help-body">
                          @for(item of ajuda; track item.titulo){
                              <div class="help-card">
                                  <div class="help-icon">
                                      @switch (item.titulo) {
                                          @case ("Valor do Estoque") { 💰 }
                                          @case ("Quantidade de Itens") { 📄 }
                                          @case ("Produtos distintos") { 🔩 }
                                          @case ("Produtos com Saldo") { 📦 }
                                          @case ("Valor por Empresa") { 🏆 }
                                          @case ("Distribuição por Empresa") { ⏳ }
                                          @case ("Maiores Produtos") { 🏆 }
                                          @case ("Por Categoria") { 🔧 }
                                          @case ("Última Atualização") { 🔄 }
                                          @default { ℹ️ }    
                                      }
                                  </div>
                                  <div>
                                      <h4>{{item.titulo}}</h4>

                                      <p>{{item.descricao}}</p>
                                  </div>
                              </div>
                          }
                      </div>
                      <div class="help-footer">
                          <div class="footer-info">
                              <strong>Dica</strong>
                              <span>
                                  Todos os indicadores respeitam o período e as empresas
                                  selecionadas no filtro global.
                              </span>
                          </div>
                          <button
                              class="btn-entendi"
                              (click)="fecharAjuda()">
                              Entendi
                          </button>
                      </div>
                  </div>
              </div>
              }
          </div>
        </div>
      </div>

      <div class="kpi-grid">
        <app-kpi-card
          label="Valor do Estoque"
          icon="💰"
          variant="success"
          [value]="svc.kpis().valorEstoqueTotal"
          valueColor="#F2A93B"
          [isCurrency]="true"
          [showDelta]="false"
        />
        <app-kpi-card-invert
          label="Quantidade em Estoque"
          icon="📄"
          variant="info"
          [value]="svc.kpis().qtdItens"
          valueColor="#38BDF8"
          [isCurrency]="false"
          [showDelta]="false"
        />
        <app-kpi-card
          label="Produtos distintos"
          icon="🔩"
          variant="info"
          [value]="svc.kpis().produtos"
          valueColor="#38BDF8"
          [isCurrency]="false"
          [showDelta]="false"
        />
        <app-kpi-card
          label="Produtos com Saldo"
          icon="📦"
          variant="success"
          [value]="svc.kpis().produtosComSaldo"
          valueColor="#1F8A8C"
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
            [valueColors]="['#F2A93B','#F2A93B']"
            [showDays]="false"
            [showPercentage]="true"
            [barColors]="['#F2A93B','#F2A93B']"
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
              📊 Excel
            </button>
          </div>
          <app-top-devedores-bar
            [data]="svc.maioresProdutos()"
            [valueColors]="['#1F8A8C']"
            [showDays]="false"
            [showPercentage]="true"
            [barColors]="['#1F8A8C']"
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
              📊 Excel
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
  styles: [`

  .help-backdrop{
      position:fixed;
      inset:0;
      background:rgba(0,0,0,.65);
      backdrop-filter:blur(8px);
      display:flex;
      justify-content:center;
      align-items:center;
      z-index:9999;
      animation:fadeIn .2s ease;
  }

  .help-modal{
      width:850px;
      max-width:95vw;
      max-height:85vh;
      overflow:hidden;
      background:#141922;
      border:1px solid rgba(255,255,255,.08);
      border-radius:22px;
      display:flex;
      flex-direction:column;
      box-shadow:
          0 20px 60px rgba(0,0,0,.55);
      animation:modalIn .25s ease;
  }

  .help-header{
      padding:28px 30px;
      border-bottom:1px solid rgba(255,255,255,.06);
      display:flex;
      justify-content:space-between;
      align-items:flex-start;
  }

  .help-badge{
      display:inline-flex;
      background:var(--accent-soft);
      color:#F2A93B;
      padding:5px 12px;
      border-radius:50px;
      font-size:12px;
      margin-bottom:14px;
  }

  .help-header h2{
      font-size:28px;
      font-family:'Syne';
      margin-bottom:8px;
  }

  .help-header p{
      color:#9ca3af;
      line-height:1.6;
      max-width:600px;
  }

  .close-btn{
      width:40px;
      height:40px;
      border-radius:50%;
      border:none;
      background:rgba(255,255,255,.06);
      color:white;
      cursor:pointer;
      transition:.2s;
  }

  .close-btn:hover{
      background:#F2A93B;
      transform:rotate(90deg);
  }

  .help-body{
      flex:1;
      overflow:auto;
      padding:26px;
      display:grid;
      grid-template-columns:repeat(auto-fit,minmax(330px,1fr));
      gap:18px;
  }

  .help-card{
      display:flex;
      gap:18px;
      background:#1a202c;
      border:1px solid rgba(255,255,255,.05);
      border-radius:16px;
      padding:20px;
      transition:.25s;
  }

  .help-card:hover{
      transform:translateY(-4px);
      border-color:#F2A93B;
      box-shadow:0 10px 25px rgba(242,169,59,.12);
  }

  .help-icon{
      width:52px;
      height:52px;
      border-radius:14px;
      display:flex;
      align-items:center;
      justify-content:center;
      background:var(--accent-soft);
      font-size:24px;
      flex-shrink:0;
  }

  .help-card h4{
      margin:0;
      font-size:15px;
      color:white;
      margin-bottom:8px;
  }

  .help-card p{
      margin:0;
      color:#9ca3af;
      line-height:1.6;
      font-size:13px;
  }

  .help-footer{
      padding:20px 28px;
      border-top:1px solid rgba(255,255,255,.06);
      display:flex;
      justify-content:space-between;
      align-items:center;
  }

  .footer-info{
      display:flex;
      flex-direction:column;
      gap:5px;
  }

  .footer-info strong{
      color:white;
  }

  .footer-info span{
      color:#9ca3af;
      font-size:13px;
  }

  .btn-entendi{
      background:#F2A93B;
      color:#141922;
      border:none;
      padding:10px 24px;
      border-radius:10px;
      font-weight:600;
      cursor:pointer;
      transition:.2s;
  }

  .btn-entendi:hover{
      background:#c9860f;
  }

  @keyframes modalIn{
      from{
          opacity:0;
          transform:translateY(20px) scale(.95);
      }
      to{
          opacity:1;
          transform:none;
      }
  }

  @keyframes fadeIn{
      from{
          opacity:0;
      }
      to{
          opacity:1;
      }
  }
  .page { display: flex; flex-direction: column; gap: 24px; padding: 20px; }
  .stock-filters { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
  .stock-filter { min-width:150px; max-width:240px; padding:8px 10px; border-radius:8px; border:1px solid var(--border); background:var(--surface); color:var(--text); }
  .btn-apply { padding:8px 12px; border:1px solid var(--border); border-radius:8px; background:var(--surface); color:var(--text); cursor:pointer; }
  .btn-apply:disabled { opacity:.5; cursor:not-allowed; }
  .stock-pagination { display:flex; justify-content:flex-end; align-items:center; gap:12px; padding-top:12px; color:var(--muted); font-size:12px; }
  .stock-error { color:#ef4444; }
  .stock-loading { color:var(--muted); }

    /* ── Header ── */
    .page-header {
      display: flex; align-items: flex-start; justify-content: space-between;
      flex-wrap: wrap; gap: 12px;
    }
    .page-title {
      font-family: 'Syne', sans-serif; font-size: 24px;
      font-weight: 800; letter-spacing: -.5px; line-height: 1.1;
    }
    .page-title span {
      background: linear-gradient(90deg,#F2A93B,#F2A93B);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .page-sub { color: var(--muted); font-size: 13px; margin-top: 5px; }

    .header-right {
      display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    }

    .pecas-picker { display: flex; gap: 6px; }
    .btn-peca {
      background: rgba(255,255,255,.06); border: 1px solid var(--border);
   font-size: 12px; font-family: 'Outfit', sans-serif;
      padding: 6px 14px; border-radius: 20px; cursor: pointer; transition: .2s;
    }
    .btn-peca:hover { border-color: #F2A93B; color: var(--text); }
    .btn-peca--ativo {
      background: rgba(242,169,59,.16); border-color: #F2A93B; color: #F2A93B;
    }

    .periodo-picker {
      display: flex; align-items: center; gap: 6px;
    }
    .input-date {
      background: rgba(255,255,255,.06); border: 1px solid var(--border);
      border-radius: 8px; color: var(--text); font-size: 12px;
      font-family: 'Outfit', sans-serif; padding: 5px 10px; outline: none;
      color-scheme: dark;
    }
    .sep { color: var(--muted); font-size: 12px; }
    .btn-filtrar {
      background: rgba(242,169,59,.14); border: 1px solid rgba(242,169,59,.3);
      color: #F2A93B; font-size: 12px; font-family: 'Outfit', sans-serif;
      font-weight: 500; padding: 5px 14px; border-radius: 8px;
      cursor: pointer; transition: background .2s;
    }
    .btn-filtrar:hover { background: rgba(242,169,59,.25); }


  .chart-controls { display: flex; gap: 8px; }
  .select-mini {
    background: rgba(255,255,255,.06); border: 1px solid var(--border);
    border-radius: 8px; color: var(--text); font-size: 12px;
    font-family: 'Outfit', sans-serif; padding: 5px 10px; outline: none;
    cursor: pointer;
  }


    /* ── Grids ── */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
    }
    .charts-row {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 16px;
    }

    /* ── Cards ── */
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 22px;
    }
    .card-header {
      display: flex; align-items: center; justify-content: space-between;
      margin-bottom: 20px;
    }
    .card-title {
      font-family: 'Syne', sans-serif; font-weight: 700;
      font-size: 15px; letter-spacing: -.3px;
    }
    .card-sub { font-size: 11.5px; color: var(--muted); margin-top: 2px; }

    /* ── Botão de exportar excel ── */
    .btn-export-mini {
      background: rgba(242,169,59,.12); border: 1px solid rgba(242,169,59,.3);
      color: #F2A93B; font-size: 11px; padding: 5px 12px; border-radius: 6px;
      cursor: pointer; font-family: 'Outfit', sans-serif; font-weight: 500;
      transition: background .2s;
    }
    .btn-export-mini:hover { background: rgba(242,169,59,.22); }

    /* ── Responsivo ── */
    @media (max-width: 1100px) {
      .kpi-grid   { grid-template-columns: repeat(2, 1fr); }
      .charts-row { grid-template-columns: 1fr; }
    }
    @media (max-width: 640px) {
      .kpi-grid { grid-template-columns: 1fr; }
      .periodo-picker { flex-wrap: wrap; }
    }
  `],
})
export class EstoqueComponent {
  private readonly colunasProvider = new EstoqueColumnProvider();
  protected readonly colunas = this.colunasProvider.getColunas();
  protected readonly nomeArquivo = this.colunasProvider.getNomeArquivoExport();


  protected readonly svc = inject(EstoqueService);

  readonly ajudaAberta = signal(false);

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

  abrirAjuda(): void {
    this.ajudaAberta.set(true);
  }

  fecharAjuda(): void {
    this.ajudaAberta.set(false);
  }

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
