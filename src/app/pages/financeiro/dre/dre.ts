import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DashboardHelpComponent } from '../../../shared/components/dashboard-help/dashboard-help';
import { ChangeDetectionStrategy, Component, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DreService } from '../../../shared/services/financeiro/dre.service';
import { HelpItem } from '../../../shared/models/config.models';
import { DreLinha } from '../../../shared/models/financeiro/dre.models';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { LineChartComponent } from '../../../shared/components/line-chart/line-chart';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';
import { ExcelExportService } from '../../../shared/services/excel-export.service';

@Component({
  selector: 'app-dre',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkTrapFocus, DashboardHelpComponent, CommonModule, KpiCardComponent, LineChartComponent, MultiSelectFilterComponent],
  template: `
    <div class="page dashboard-bi">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1 class="page-title"><span>DRE</span></h1>
          <p class="page-sub">
            Última atualização: <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong>
            • Próxima atualização: <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong>
            @if (!svc.incluirAbertos()) { • <strong>Somente títulos baixados</strong> }
          </p>
        </div>

        <div class="header-right">
          <app-multi-select-filter
            label="Pessoas"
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
            <label class="check" title="Inclui títulos ainda não baixados (a receber / a pagar em aberto)">
              <input type="checkbox" [checked]="svc.incluirAbertos()" [disabled]="svc.carregando()"
                     (change)="svc.setIncluirAbertos($any($event.target).checked)" />
              Incluir títulos em aberto
            </label>
            <button class="btn-filtrar" [disabled]="svc.carregando()" (click)="recarregar()">Filtrar</button>
            <button class="icon-btn" aria-label="Atualizar" [disabled]="svc.carregando()" (click)="recarregar()" title="Atualizar">↻</button>
            <app-dashboard-help [itens]="ajuda" painel="Análise DRE" rotulo="Ajuda do Dashboard"
              titulo="Como interpretar a DRE"
              descricao="Entenda como navegar e ler a Demonstração do Resultado do Exercício."
              dica="Todos os valores respeitam o período e as empresas selecionadas." />
          </div>
        </div>
      </div>

      <!-- KPIs -->
      <div class="kpi-grid">
        <app-kpi-card label="Receita Bruta" icon="💰" variant="success"
          [value]="svc.kpis().receitas" [delta]="svc.kpis().variacaoReceitas"
          valueColor="var(--pos)" [isCurrency]="true" />
        <app-kpi-card label="Custos" icon="🏭" variant="danger"
          [value]="svc.kpis().custos" [delta]="svc.kpis().variacaoCustos"
          valueColor="var(--chart-orange)" [isCurrency]="true" />
        <app-kpi-card label="Despesas" icon="🧾" variant="danger"
          [value]="svc.kpis().despesas" [delta]="svc.kpis().variacaoDespesas"
          valueColor="var(--neg)" [isCurrency]="true" />
        <app-kpi-card label="Resultado Operacional" icon="📊" variant="info"
          [value]="svc.kpis().resultadoOperacional" [delta]="svc.kpis().variacaoResultadoOperacional"
          valueColor="var(--info)" [isCurrency]="true" />
        <app-kpi-card label="Resultado Líquido" icon="🏁" variant="info"
          [value]="svc.kpis().resultadoLiquido" [delta]="svc.kpis().variacaoResultadoLiquido"
          [valueColor]="svc.kpis().resultadoLiquido < 0 ? 'var(--neg)' : 'var(--pos)'" [isCurrency]="true" />
      </div>

      <!-- DRE hierárquica (elemento principal) -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">DRE Gerencial</h2>
            <p class="card-sub">{{ svc.linhas().length }} contas • clique numa conta analítica para ver os títulos</p>
          </div>
          <div class="toolbar">
            <label class="check">
              <input type="checkbox" [checked]="svc.comparar()" (change)="svc.setComparar($any($event.target).checked)" />
              Comparar com período anterior
            </label>
            <button class="btn-ghost" (click)="svc.expandirTudo()">Expandir tudo</button>
            <button class="btn-ghost" (click)="svc.recolherTudo()">Recolher tudo</button>
            <button class="btn-export-mini" [disabled]="!svc.linhas().length" (click)="exportarDre()">Exportar Excel</button>
          </div>
        </div>

        @if (svc.erro(); as msg) {
          <div class="state state-erro">
            <p>{{ msg }}</p>
            <button class="btn-filtrar" (click)="recarregar()">Tentar novamente</button>
          </div>
        } @else if (svc.carregando()) {
          <div class="skeleton-list" aria-busy="true">
            @for (i of skeletonRows; track i) { <div class="skeleton-row"></div> }
          </div>
        } @else if (svc.semDados()) {
          <div class="state"><p>Nenhum dado encontrado para o período selecionado.</p></div>
        } @else {
          <div class="table-wrapper">
            <table class="dre-table">
              <thead>
                <tr>
                  <th>Classificação</th>
                  <th>Conta</th>
                  <th>Tipo</th>
                  <th class="num">Valor</th>
                  <th class="num">% Receita</th>
                  @if (svc.comparar()) {
                    <th class="num">Anterior</th>
                    <th class="num">Variação</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (l of svc.linhasVisiveis(); track l.classificacao) {
                  <tr class="row"
                      [class.row-resultado]="l.classificacao === svc.cfg.resultado"
                      [class.row-grupo]="!l.eh_analitica"
                      [class.row-analitica]="l.eh_analitica"
                      [class.row-ativa]="svc.contaSelecionada()?.classificacao === l.classificacao"
                      (click)="onLinhaClick(l)">
                    <td class="cell-class">
                      <div class="indent" [style.padding-left.px]="l.nivel * 18">
                        @if (l.temFilhos) {
                          <button class="chev" type="button"
                                  [attr.aria-expanded]="svc.contasExpandidas().has(l.classificacao)"
                                  (click)="toggle(l, $event)">
                            {{ svc.contasExpandidas().has(l.classificacao) ? '▼' : '▶' }}
                          </button>
                        } @else {
                          <span class="chev-spacer"></span>
                        }
                        <span class="code">{{ l.classificacao }}</span>
                      </div>
                    </td>
                    <td class="cell-conta">{{ limparDescricao(l.descricao) }}</td>
                    <td>
                      <span class="tag" [class.tag-analitica]="l.eh_analitica">
                        {{ l.eh_analitica ? 'Analítica' : 'Sintética' }}
                      </span>
                    </td>
                    <td class="num valor" [class.pos]="l.total > 0" [class.neg]="l.total < 0">
                      {{ svc.formatarMoeda(l.total) }}
                    </td>
                    <td class="num muted">{{ svc.formatarPercentual(l.percentualReceita) }}</td>
                    @if (svc.comparar()) {
                      <td class="num muted">{{ svc.formatarMoeda(l.comparativo?.anterior) }}</td>
                      <td class="num" [class.pos]="(l.comparativo?.variacao ?? 0) > 0" [class.neg]="(l.comparativo?.variacao ?? 0) < 0">
                        {{ svc.formatarPercentual(l.comparativo?.variacao) }}
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>

      <!-- Gráficos complementares (linha, somente despesas) -->
      <div class="charts-row">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Composição do Resultado</h2>
              <p class="card-sub">Evolução mensal das despesas</p>
            </div>
          </div>
          @if (svc.periodosDespesas().length > 1) {
            <app-line-chart [series]="svc.serieDespesas()" />
          } @else {
            <div class="state"><p>É preciso ao menos 2 meses no período para exibir a evolução.</p></div>
          }
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Contas de Maior Impacto</h2>
              <p class="card-sub">Principais contas de despesa, mês a mês — escolha as contas no filtro</p>
            </div>
          </div>
          @if (svc.periodosDespesas().length > 1) {
            <app-line-chart [series]="svc.seriesTopDespesas()" [seletorSeries]="true" [idNaOpcao]="true" [limitePadrao]="5" rotuloSeletor="Contas" />
          } @else {
            <div class="state"><p>É preciso ao menos 2 meses no período para exibir a evolução.</p></div>
          }
        </div>
      </div>
    </div>

    <!-- Drawer: títulos que compõem a conta -->
    @if (svc.contaSelecionada(); as conta) {
      <div class="drawer-backdrop" (click)="svc.fecharDetalhe()">
        <aside class="drawer" cdkTrapFocus [cdkTrapFocusAutoCapture]="true" aria-modal="true" (click)="$event.stopPropagation()" role="dialog" aria-label="Títulos da conta">
          <div class="drawer-header">
            <div>
              <div class="drawer-code">{{ conta.classificacao }}</div>
              <h2 class="drawer-title">{{ limparDescricao(conta.descricao) }}</h2>
              <div class="drawer-valor" [class.pos]="conta.total > 0" [class.neg]="conta.total < 0">
                {{ svc.formatarMoeda(conta.total) }}
              </div>
            </div>
            <div class="drawer-actions">
              <button class="btn-export-mini" [disabled]="!svc.totalTitulos()" (click)="exportarTitulos()">Exportar Excel</button>
              <button class="close-btn" cdkFocusInitial aria-label="Fechar detalhes" (click)="svc.fecharDetalhe()">✕</button>
            </div>
          </div>

          <div class="drawer-body">
            <h3 class="drawer-sub">Títulos que compõem esta conta</h3>

            @if (svc.carregandoDetalhamento()) {
              <div class="skeleton-list" aria-busy="true">
                @for (i of skeletonRows; track i) { <div class="skeleton-row"></div> }
              </div>
            } @else if (svc.erroDetalhamento(); as msg) {
              <div class="state state-erro">
                <p>{{ msg }}</p>
                <button class="btn-filtrar" (click)="abrirDetalhe(conta)">Tentar novamente</button>
              </div>
            } @else if (svc.totalTitulos() === 0) {
              <div class="state"><p>Nenhum título encontrado para esta conta.</p></div>
            } @else {
              <div class="table-wrapper">
                <table class="dre-table titulos">
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Empresa</th>
                      <th>Cliente/Fornecedor</th>
                      <th>Documento</th>
                      <th>Descrição</th>
                      <th>Origem</th>
                      <th>Competência</th>
                      <th>Vencimento</th>
                      <th>Baixa</th>
                      <th>Situação</th>
                      <th class="num">Valor</th>
                      <th class="num">Valor Pago</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (t of svc.titulosPagina(); track t.codigo) {
                      <tr class="row">
                        <td>{{ t.codigo }}</td>
                        <td>{{ t.nome_empresa ?? '—' }}</td>
                        <td>{{ t.nome_pessoa ?? '—' }}</td>
                        <td>{{ t.numero_documento ?? '—' }}</td>
                        <td>{{ t.descricao ?? '—' }}</td>
                        <td>{{ t.origem ?? '—' }}</td>
                        <td>{{ svc.formatarData(t.data_competencia) }}</td>
                        <td>{{ svc.formatarData(t.data_vencimento) }}</td>
                        <td>{{ svc.formatarData(t.data_baixa) }}</td>
                        <td>{{ t.descricao_situacao ?? t.status_financeiro ?? '—' }}</td>
                        <td class="num valor">{{ svc.formatarMoeda(t.valor_total) }}</td>                        
                        <td class="num valor">{{ svc.formatarMoeda(t.valor_pago) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              <div class="pager">
                <span class="muted">{{ svc.totalTitulos() }} títulos • página {{ svc.paginaDetalhe() }} de {{ svc.totalPaginas() }}</span>
                <div class="pager-btns">
                  <button class="btn-ghost" [disabled]="svc.paginaDetalhe() <= 1" (click)="svc.irParaPagina(svc.paginaDetalhe() - 1)">‹ Anterior</button>
                  <button class="btn-ghost" [disabled]="svc.paginaDetalhe() >= svc.totalPaginas()" (click)="svc.irParaPagina(svc.paginaDetalhe() + 1)">Próxima ›</button>
                </div>
              </div>

              <div class="drawer-totais">
                <div><span class="muted">Total dos títulos</span><strong>{{ svc.formatarMoeda(svc.somaTitulos()) }}</strong></div>
                <div><span class="muted">Valor da conta na DRE</span><strong>{{ svc.formatarMoeda(conta.total) }}</strong></div>
              </div>
            }
          </div>
        </aside>
      </div>
    }
  `,
  styles: [`
    .icon-btn{width:34px;height:34px;border-radius:50%;border:1px solid var(--border);background:var(--tint-1);color:var(--muted);cursor:pointer;transition:.2s;font-weight:700;font-size:15px}
    .icon-btn:hover:not(:disabled){background:var(--accent);color:var(--accent-contrast);border-color:var(--accent)}
    .toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .check{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);cursor:pointer}
    .btn-link{background:none;border:none;color:var(--info);font-size:11px;cursor:pointer;font-family:'Outfit',sans-serif;text-decoration:underline}

    /* ── Tabelas ── */
    .table-wrapper{overflow-x:auto;}
    .dre-table{width:100%;border-collapse:collapse;font-size:12px;min-width:720px;}
    .dre-table thead{background:var(--tint-1);border-bottom:1px solid var(--border);}
    .dre-table th{padding:12px;text-align:center;font-weight:600;color:var(--muted);text-transform:uppercase;font-size:11px;letter-spacing:.5px;white-space:nowrap;}
    .dre-table td{padding:10px 12px;color:var(--text);text-align:left;vertical-align:middle;}
    .dre-table td.num{text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;}
    .center{text-align:center;}
    .muted{color:var(--muted);}
    .valor{font-weight:600;}
    .pos{color:var(--pos);}
    .neg{color:var(--neg);}
    .row{cursor:default;}
    .row-grupo,
    .row-analitica{cursor:pointer;}
    .row-grupo .cell-conta{font-weight:600;}
    .row-analitica .cell-conta{font-weight:400;}
    .row-ativa{background:color-mix(in srgb,var(--info) 8%,transparent)!important;}
    .row-resultado{background:var(--tint-2);border-top:1px solid var(--border);border-bottom:2px solid var(--border);}
    .row-resultado td{font-weight:700;}
    .cell-class{white-space:nowrap;text-align:left;}
    .cell-conta{text-align:left;}
    .dre-table td:has(.tag){text-align:center;}
    .indent{display:flex;align-items:center;gap:6px;}
    .code{color:var(--muted);font-variant-numeric:tabular-nums;}
    .chev{background:none;border:none;color:var(--muted);cursor:pointer;width:18px;padding:0;font-size:10px;}
    .chev:hover{color:var(--text);}
    .chev-spacer{display:inline-block;width:18px;}
    .tag{background:var(--tint-3);color:var(--text);padding:3px 8px;border-radius:4px;font-size:10px;font-weight:500;}
    .tag-analitica{background:color-mix(in srgb,var(--info) 10%,transparent);color:var(--info);}
    .titulos td{white-space:nowrap;}
    .titulos td:nth-child(1),
    .titulos td:nth-child(2),
    .titulos td:nth-child(3),
    .titulos td:nth-child(4),
    .titulos td:nth-child(5),
    .titulos td:nth-child(6),
    .titulos td:nth-child(10){text-align:left;}
    .titulos td:nth-child(7),
    .titulos td:nth-child(8),
    .titulos td:nth-child(9),
    .titulos td:nth-child(11){text-align:center;}

    /* ── Estados ── */
    .state{display:flex;flex-direction:column;align-items:center;gap:12px;padding:40px 12px;color:var(--muted);font-size:13px;text-align:center}
    .state p{margin:0}
    .state-erro p{color:var(--neg)}
    .skeleton-list{display:flex;flex-direction:column;gap:8px}
    .skeleton-row{height:34px;border-radius:8px;background:linear-gradient(90deg,var(--tint-1),var(--tint-3),var(--tint-1));background-size:200% 100%;animation:shimmer 1.4s infinite}
    @keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}

    /* ── Drawer ── */
    .drawer-backdrop{position:fixed;inset:0;background:var(--backdrop);backdrop-filter:blur(3px);z-index:99999;display:flex;justify-content:flex-end;}
    .drawer{width:min(1000px,96vw);height:100%;background:var(--modal-bg);border-left:1px solid var(--tint-3);display:flex;flex-direction:column;box-shadow:-20px 0 60px var(--shadow-color);animation:drawerIn .22s ease}
    @keyframes drawerIn{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}
    .drawer-header{padding:var(--panel-gap) var(--page-gutter);border-bottom:1px solid var(--tint-2);display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
    .drawer-code{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
    .drawer-valor{font-size:22px;font-weight:700}
    .drawer-actions{display:flex;align-items:center;gap:10px}
    .drawer-body{flex:1;overflow:auto;padding:var(--panel-gap) var(--page-gutter);display:flex;flex-direction:column;gap:16px}
    .pager{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px}
    .pager-btns{display:flex;gap:8px}
    .drawer-totais{display:flex;gap:32px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--border);font-size:13px}
    .drawer-totais div{display:flex;flex-direction:column;gap:2px}

    /* ── Responsivo ── */
  `],
})
export class DreComponent implements OnInit {
  protected readonly svc = inject(DreService);
  private readonly excelExport = inject(ExcelExportService);

  protected readonly skeletonRows = [1, 2, 3, 4, 5, 6];


  readonly ajuda: HelpItem[] = [
    { titulo: 'O que é a DRE', descricao: 'Demonstração do Resultado do Exercício: mostra como as receitas, custos e despesas do período formam o resultado da empresa.' },
    { titulo: 'Títulos em aberto', descricao: 'Com a opção marcada, a DRE considera também títulos ainda não baixados (pelo valor total). Desmarcada, mostra só o realizado: títulos baixados, pelo valor efetivamente pago. Baixado parcial conta como baixado.' },
    { titulo: 'Conta sintética x analítica', descricao: 'Sintética é um agrupamento de outras contas (ex.: Receitas). Analítica é a conta final, que possui títulos financeiros associados.' },
    { titulo: 'Expandir uma conta', descricao: 'Clique na seta ▶/▼ ao lado da classificação para abrir ou recolher os níveis. Use "Expandir tudo" e "Recolher tudo" para agir em toda a árvore.' },
    { titulo: 'Consultar os títulos', descricao: 'Clique em uma conta analítica (ou em "Ver títulos") para abrir o painel lateral com os títulos que compõem aquele valor. Os dados são carregados somente nesse momento.' },
    { titulo: 'Filtros', descricao: 'O período, as empresas selecionadas e a opção de títulos em aberto valem para KPIs, gráficos, tabela e títulos. Ao alterar os filtros, o detalhamento é recarregado.' },
    { titulo: 'Interpretar o resultado', descricao: 'Valores positivos aumentam o resultado (receitas); valores negativos reduzem (custos e despesas). O Resultado Líquido é o valor final da DRE.' },
    { titulo: '% da Receita', descricao: 'Participação da conta sobre o total de receitas do período. A comparação com o período anterior usa um intervalo de mesma duração imediatamente anterior.' },
  ];

  @HostListener('document:keydown.escape')
  onEsc(): void {
    if (this.svc.contaSelecionada()) this.svc.fecharDetalhe();
  }


  ngOnInit(): void {
    this.svc.carregar();
  }


  onDataInicio(v: string): void { this.svc.dataInicio.set(v); }
  onDataFim(v: string): void { this.svc.dataFim.set(v); }
  recarregar(): void { this.svc.carregar(); }

  limparDescricao(d: string): string { return d.replace(/^\.+\s*/, ''); }

  toggle(l: DreLinha, ev: Event): void {
    ev.stopPropagation();
    this.svc.toggleConta(l.classificacao);
  }

  abrirDetalhe(l: DreLinha, ev?: Event): void {
    ev?.stopPropagation();
    this.svc.abrirDetalhe(l);
  }

  onLinhaClick(l: DreLinha): void {
    if (l.eh_analitica) this.svc.abrirDetalhe(l);
    else if (l.temFilhos) this.svc.toggleConta(l.classificacao);
  }

  exportarDre(): void {
    this.excelExport.exportar(this.svc.linhasParaExport(), 'dre_gerencial');
  }

  exportarTitulos(): void {
    const conta = this.svc.contaSelecionada();
    if (!conta) return;
    this.excelExport.exportar(this.svc.titulosParaExport(), `dre_titulos_${conta.classificacao}`);
  }
}
