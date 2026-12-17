import { Component, computed, inject, signal } from '@angular/core';
import { ColDef } from 'ag-grid-community';
import { firstValueFrom } from 'rxjs';

import { DataTableComponent, TotalConfig } from '../../../shared/components/data-table/data-table';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { TopDevedoresBarComponent } from '../../../shared/components/line-bar/line-bar';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';
import { HelpItem } from '../../../shared/models/config.models';
import { EstoqueVeiculoApiItem, EstoqueVeiculosResumo, RankingEstoqueItem } from '../../../shared/models/estoque/estoque.models';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { EstoqueVeiculosService, formatarMarcaModelo } from '../../../shared/services/estoque/estoque-veiculos.service';

@Component({
  selector: 'app-estoque-veiculos',
  standalone: true,
  imports: [DataTableComponent, KpiCardComponent, TopDevedoresBarComponent, MultiSelectFilterComponent],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1 class="page-title">Estoque disponível de <span>veículos</span></h1>
          <p class="page-sub">Última atualização <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong></p>
          <p class="page-sub">Próxima atualização prevista <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong></p>
        </div>
        <div class="filters">
          <input type="search" placeholder="Código, placa, chassi, marca ou modelo" [value]="svc.busca()"
            (input)="svc.busca.set($any($event.target).value)" (keydown.enter)="svc.aplicarFiltros()" />
          <app-multi-select-filter label="Marca/Modelo" icon="🚗" [mostrarId]="false"
            [marcarSomenteResultados]="true"
            [opcoes]="svc.opcoesMarcaModelo()" [selecionados]="svc.marcaModelosSelecionados()"
            (toggleId)="svc.alternarMarcaModelo($event)" (selecaoEmLote)="svc.selecionarMarcasModelos($event)" />
          <select aria-label="Saldo de estoque" [value]="svc.saldo() ?? ''"
            (change)="svc.saldo.set($any($event.target).value || undefined)">
            <option value="">Saldo de estoque: todos</option>
            <option value="COM_SALDO">Com saldo em estoque</option>
            <option value="SEM_SALDO">Sem saldo em estoque</option>
          </select>
          <select [value]="svc.situacao()" (change)="svc.situacao.set($any($event.target).value)">
            <option value="">Todas as situações</option>
            @for (item of svc.situacoes(); track item) {
              <option [value]="item">{{ item }}</option>
            }
          </select>
          <select [value]="svc.disponibilidade()" (change)="svc.disponibilidade.set($any($event.target).value)">
            <option value="">Todas as disponibilidades</option>
            @for (item of svc.disponibilidades(); track item) {
              <option [value]="item">{{ item }}</option>
            }
          </select>
          <input type="number" min="1900" max="2100" placeholder="Ano modelo" [value]="svc.ano() ?? ''"
            (input)="svc.ano.set($any($event.target).value ? +$any($event.target).value : null)" />
          <select [value]="svc.reservado()" (change)="svc.reservado.set($any($event.target).value)">
            <option value="">Reserva: todos</option><option value="true">Reservados</option><option value="false">Não reservados</option>
          </select>
          <select [value]="svc.consignado()" (change)="svc.consignado.set($any($event.target).value)">
            <option value="">Consignação: todos</option><option value="true">Consignados</option><option value="false">Próprios</option>
          </select>
          <button type="button" class="btn-filtrar" [disabled]="svc.carregando()" (click)="svc.aplicarFiltros()">Filtrar</button>
          <button type="button" class="help-btn" aria-label="Ajuda do dashboard" title="Ajuda do dashboard"
            (click)="ajudaDialog.showModal()"><span>?</span></button>
        </div>
      </header>
      @if (svc.erroCatalogo()) {
        <p class="error" role="alert">Não foi possível carregar as opções dos filtros de veículos.</p>
      }

      <dialog #ajudaDialog class="help-modal" aria-labelledby="estoque-ajuda-titulo">
        <header class="help-header">
          <div><span class="help-badge">🚗 Estoque de veículos</span>
            <h2 id="estoque-ajuda-titulo">Como interpretar o estoque de veículos</h2>
            <p>Entenda os indicadores, os agrupamentos e a listagem.</p>
          </div>
          <button type="button" class="close-btn" aria-label="Fechar ajuda" (click)="ajudaDialog.close()">✕</button>
        </header>
        <div class="help-body">
          @for (item of ajuda; track item.titulo) {
            <div class="help-card">
              <span class="help-icon" aria-hidden="true">{{ item.icone }}</span>
              <div><h3>{{ item.titulo }}</h3><p>{{ item.descricao }}</p></div>
            </div>
          }
        </div>
        <footer class="help-footer">
          <div class="footer-info"><strong>Dica</strong><span>Os dados respeitam as empresas e os filtros aplicados.</span></div>
          <button type="button" class="btn-entendi" (click)="ajudaDialog.close()">Entendi</button>
        </footer>
      </dialog>

      <section class="kpis">
        @if (svc.erroResumo()) {
          <p class="error resumo-error" role="alert">{{ svc.erroResumo() }}</p>
        } @else if (svc.carregandoResumo()) {
          <p class="summary-loading" role="status">Carregando indicadores do estoque de veículos…</p>
        }
        <app-kpi-card label="Quantidade total" icon="🚗" variant="info" [value]="svc.resumo()?.totais?.veiculos ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Veículos com saldo" icon="📦" variant="info" [value]="svc.resumo()?.totais?.ativos ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Reservados" icon="🔒" variant="warning" [value]="svc.resumo()?.totais?.reservados ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Custo total de compra" icon="💰" variant="success" [value]="custoCompra()"
          [isCurrency]="true" currencyDigits="1.2-2" [showDelta]="false" />
       </section>

      @if ((svc.resumo()?.totais?.sem_custo ?? 0) > 0 || (svc.resumo()?.totais?.sem_preco ?? 0) > 0) {
        <p class="limitation">{{ (svc.resumo()?.totais?.veiculos ?? 0) - (svc.resumo()?.totais?.sem_custo ?? 0) }} veículo(s) com custo conhecido, {{ svc.resumo()?.totais?.sem_custo }} sem custo e {{ svc.resumo()?.totais?.sem_preco }} sem preço de venda.</p>
      }

      <section class="charts">
        <div class="card">
          <h2>Veículos por situação</h2>
          <app-top-devedores-bar [data]="porSituacao()" valueFormat="quantity" [showDays]="false" [showPercentage]="true" />
        </div>
        <div class="card">
          <h2>Veículos por disponibilidade</h2>
          <app-top-devedores-bar [data]="porDisponibilidade()" valueFormat="quantity" [showDays]="false" [showPercentage]="true"
            [valueColors]="['#1F8A8C']" [barColors]="['#1F8A8C']" />
        </div>
      </section>

      @for (grupo of agrupamentos(); track grupo.id) {
      <section class="card" [attr.aria-labelledby]="grupo.id">
        <div class="card-header">
          <div>
            <h2 [id]="grupo.id" class="card-title">{{ grupo.titulo }}</h2>
          </div>
          <button type="button" class="btn-export-mini" [attr.aria-label]="'Exportar ' + grupo.titulo.toLowerCase() + ' em Excel'"
            [disabled]="!grupo.dados.length || svc.carregandoResumo()" (click)="exportarAgrupamento(grupo)">📊 Excel</button>
        </div>
        @if (grupo.dados.length) {
          <div class="table-wrapper">
            <table class="resumo-marca-modelo" [attr.aria-labelledby]="grupo.id">
              <thead><tr><th scope="col">{{ grupo.coluna }}</th><th scope="col" class="num">Quantidade</th>
                <th scope="col" class="num">Custo total de compra</th></tr></thead>
              <tbody>
                @for (item of grupo.dados; track item.chave) {
                  <tr><th scope="row">{{ item.nome }}</th><td class="num">{{ quantidade(item.quantidade) }}</td>
                    <td class="num">{{ moeda(item.custo_total) }}</td></tr>
                }
              </tbody>
              <tfoot><tr><th scope="row">Total</th><td class="num">{{ quantidade(totaisAgrupados().quantidade) }}</td>
                <td class="num">{{ moeda(totaisAgrupados().custo) }}</td></tr></tfoot>
            </table>
          </div>
        } @else if (svc.carregandoResumo()) {
          <p class="empty" role="status">Carregando agrupamento…</p>
        } @else if (svc.erroResumo() || svc.erro()) {
          <p class="error" role="alert">Não foi possível carregar o agrupamento.</p>
        } @else {
          <p class="empty">Sem dados para os filtros selecionados.</p>
        }
      </section>
      }

      <section class="card">
        <div class="table-head"><div><h2>Veículos</h2><p>{{ svc.total() }} registros</p></div>
          <button type="button" class="btn-export-mini" aria-label="Exportar listagem de veículos em Excel"
            (click)="exportar()" [disabled]="!svc.total() || svc.carregando() || exportando()">
            {{ exportando() ? 'Exportando…' : '📊 Excel' }}
          </button></div>
        @if (erroExportacao()) { <p class="error" role="alert">{{ erroExportacao() }}</p> }
        @if (svc.erro()) { <p class="error" role="alert">{{ svc.erro() }}</p> }
        @if (svc.carregando()) { <p role="status">Carregando posição de estoque…</p> }
        @if (!svc.carregando() && !svc.erro() && svc.total() === 0) { <p class="empty">Nenhum veículo encontrado para os filtros selecionados.</p> }
        <app-data-table [dados]="svc.dados()" [colunas]="colunas" [totais]="totaisPagina" rotulo="veículos" [altura]="520"
          [paginacaoInterna]="false" [mostrarContagem]="false" />
        <nav class="pagination" aria-label="Paginação dos veículos">
          <label>Exibir <select [value]="svc.limite()" [disabled]="svc.carregando()" (change)="svc.alterarLimite(+$any($event.target).value)">
            <option [value]="50">50</option><option [value]="100">100</option><option [value]="200">200</option>
          </select></label>
          <button type="button" (click)="svc.paginaAnterior()" [disabled]="svc.pagina() <= 1 || svc.carregando()">Anterior</button>
          <span>Página {{ svc.pagina() }} de {{ svc.paginas() }}</span>
          <button type="button" (click)="svc.proximaPagina()" [disabled]="svc.pagina() >= svc.paginas() || svc.carregando()">Próxima</button>
        </nav>
      </section>
    </div>
  `,
  styles: [`
    :host { display:block; min-width:0; color:var(--text); }
    .page { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; width:100%; max-width:1440px; margin-inline:auto; }
    .page-header,.table-head { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; }
    h1,h2,p { margin:0; }
    h2 { font-size:16px; margin-bottom:12px; }
    .page-title { font-size:26px; }.page-title span { color:#f43f5e; }
    .page-sub,.table-head p,.limitation { color:var(--muted); font-size:13px; margin-top:6px; }
    .filters { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    input,select,button { min-height:38px; padding:7px 10px; border-radius:8px; border:1px solid var(--border); background:var(--surface); color:var(--text); }
    button { cursor:pointer; } button:disabled { opacity:.5; cursor:default; }
    .btn-filtrar { background:rgba(244,63,94,.14); border:1px solid rgba(244,63,94,.3); color:#f43f5e;
      font:500 12px 'Outfit', sans-serif; min-height:auto; padding:5px 14px; }
    .btn-filtrar:hover { background:rgba(244,63,94,.25); }
    .help-modal { position:fixed; inset:0; margin:auto; width:850px; height:fit-content;
      max-width:95vw; max-height:85dvh; box-sizing:border-box; padding:0; overflow:hidden;
      border:1px solid var(--tint-3); border-radius:22px; background:var(--modal-bg); color:var(--text);
      box-shadow:0 20px 60px var(--backdrop); }
    .help-modal[open] { display:flex; flex-direction:column; }
    .help-modal::backdrop { background:var(--backdrop); backdrop-filter:blur(8px); }
    .help-header { padding:28px 30px; border-bottom:1px solid var(--tint-2); display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
    .help-header h2 { font:700 28px 'Syne',sans-serif; margin:0 0 8px; }
    .help-header p, .help-card p { color:var(--muted); line-height:1.6; }
    .help-badge { display:inline-flex; background:var(--accent-soft); color:var(--accent); padding:5px 12px; border-radius:50px; font-size:12px; margin-bottom:14px; }
    .close-btn { width:40px; height:40px; border-radius:50%; border:none; background:var(--tint-2); color:var(--text-strong); flex-shrink:0; }
    .close-btn:hover { background:var(--accent); color:var(--accent-contrast); }
    .help-body { flex:1; overflow:auto; padding:26px; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 300px),1fr)); gap:18px; }
    .help-card { display:flex; gap:18px; background:var(--modal-card); border:1px solid var(--tint-1); border-radius:16px; padding:20px; }
    .help-icon { width:52px; height:52px; border-radius:14px; display:grid; place-items:center; background:var(--accent-soft); font-size:24px; flex-shrink:0; }
    .help-card h3 { margin:0 0 8px; font-size:15px; color:var(--text-strong); }
    .help-card p { font-size:13px; }
    .help-footer { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:20px 28px; border-top:1px solid var(--tint-2); }
    .footer-info { display:flex; flex-direction:column; gap:5px; }
    .footer-info span { color:var(--muted); font-size:13px; }
    .btn-entendi { background:var(--accent); color:var(--accent-contrast); border:0; padding:10px 24px; border-radius:10px; font-weight:600; }
    .btn-entendi:hover { background:var(--accent-hover); }
    .kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; }
    .resumo-error,.summary-loading { grid-column:1 / -1; margin:0; }
    .charts { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
    .card { min-width:0; background:var(--card); border:1px solid var(--border); border-radius:14px; padding:16px; }
    .table-head { align-items:center; margin-bottom:12px; }
    .card-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:20px; flex-wrap:wrap; gap:12px; }
    .card-title { font-family:'Syne',sans-serif; font-weight:700; font-size:15px; letter-spacing:-.3px; margin:0; }
    .card-sub { font-size:12px; line-height:1.45; color:var(--muted); margin:4px 0 0; }
    .btn-export-mini { min-height:auto; background:rgba(244,63,94,.12); border:1px solid rgba(244,63,94,.3);
      color:var(--accent); font:500 11px 'Outfit',sans-serif; padding:5px 12px; border-radius:6px; }
    .btn-export-mini:hover:not(:disabled) { background:rgba(244,63,94,.22); }
    .table-wrapper { max-width:100%; max-height:380px; overflow:auto; margin-top:16px; border:1px solid var(--border); border-radius:10px; }
    .resumo-marca-modelo { width:100%; min-width:420px; border-collapse:separate; border-spacing:0; font-size:13px; line-height:1.4; }
    .resumo-marca-modelo th, .resumo-marca-modelo td { padding:10px 14px; text-align:left; vertical-align:middle; }
    .resumo-marca-modelo thead th { position:sticky; top:0; z-index:1; background:var(--modal-card); color:var(--text-strong);
      border-bottom:1px solid var(--border-strong); font-weight:600; }
    .resumo-marca-modelo tbody :is(th,td) { border-bottom:1px solid var(--border); }
    .resumo-marca-modelo tbody th { width:100%; overflow-wrap:anywhere; font-weight:500; }
    .resumo-marca-modelo tfoot :is(th,td) { background:var(--modal-card); color:var(--text-strong);
      border-top:1px solid var(--border-strong); font-weight:700; }
    .resumo-marca-modelo .num { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
    .resumo-marca-modelo thead .num { min-width:7rem; white-space:normal; }
    .resumo-marca-modelo thead .num:last-child { min-width:10rem; }
    .pagination { display:flex; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:12px; margin-top:12px; }
    .empty,.error { padding:12px 0; color:var(--muted); }.error { color:#f87171; }
    @media(max-width:900px) { .kpis { grid-template-columns:repeat(2,minmax(0,1fr)); } .charts { grid-template-columns:1fr; } }
    @media(max-width:560px) { .kpis { grid-template-columns:1fr; } .page-title { font-size:22px; } input,select { flex:1 1 100%; } }
  `],
})
export class EstoqueVeiculosComponent {
  protected readonly svc = inject(EstoqueVeiculosService);
  private readonly excel = inject(ExcelExportService);

  protected readonly exportando = signal(false);
  protected readonly erroExportacao = signal<string | null>(null);
  protected readonly ajuda: Array<HelpItem & { icone: string }> = [
    { icone: '🚗', titulo: 'Quantidade total', descricao: 'Número de veículos de todas as páginas do estoque filtrado.' },
    { icone: '📦', titulo: 'Veículos com saldo', descricao: 'Quantidade de veículos ativos no estoque dentro dos filtros aplicados.' },
    { icone: '🔒', titulo: 'Reservados', descricao: 'Quantidade de veículos marcados como reservados no resultado filtrado.' },
    { icone: '💰', titulo: 'Custo total de compra', descricao: 'Soma do valor de compra dos veículos filtrados. Quando esse valor está ausente, é usado o custo total registrado, que pode incluir despesas.' },
    { icone: '📊', titulo: 'Veículos por situação', descricao: 'Quantidade e participação dos veículos em cada situação do estoque.' },
    { icone: '✅', titulo: 'Veículos por disponibilidade', descricao: 'Quantidade e participação dos veículos em cada classificação de disponibilidade.' },
    { icone: '🚚', titulo: 'Veículos por marca e por modelo', descricao: 'As tabelas mostram a quantidade e o custo total de compra de cada marca e de cada combinação de marca e modelo. Cada agrupamento pode ser exportado em Excel.' },
    { icone: '🕒', titulo: 'Atualizações', descricao: 'A última atualização mostra a última carga concluída ou a última alteração dos dados, se ainda não houver histórico. A próxima é o horário previsto pelo agendamento.' },
    { icone: '📄', titulo: 'Tabela e exportação', descricao: 'O rodapé soma o custo dos veículos exibidos. O Excel inclui todas as páginas filtradas, os indicadores e os agrupamentos.' },
  ];

  protected readonly totaisPagina: TotalConfig<EstoqueVeiculoApiItem>[] = [
    { campo: 'valor_compra', label: 'Custo', tipo: 'moeda', valor: v => this.custoVeiculo(v) ?? 0 },
  ];

  protected readonly custoCompra = computed(() => {
    const totais = this.svc.resumo()?.totais;
    return totais && totais.veiculos > totais.sem_custo ? totais.custo_total : null;
  });

  protected readonly colunas: ColDef<EstoqueVeiculoApiItem>[] = [
    { field: 'codigo', headerName: 'Código', width: 100, pinned: 'left' },
    { field: 'nome_empresa', headerName: 'Empresa', width: 170 },
    { field: 'placa', headerName: 'Placa', width: 110 },
    { field: 'chassi', headerName: 'Chassi', width: 170 },
    { field: 'serie_nf_compra', headerName: 'Série', width: 100, headerTooltip: 'Série da nota fiscal de compra' },
    { colId: 'valor_compra', headerName: 'Valor de compra', width: 145, type: 'numericColumn', filter: 'agNumberColumnFilter',
      headerTooltip: 'Valor de compra ou custo total registrado quando o valor de compra estiver ausente',
      valueGetter: p => this.custoVeiculo(p.data), valueFormatter: p => this.moeda(p.value) },
    { field: 'situacao', headerName: 'Situação', width: 145 },
    { field: 'disponibilidade', headerName: 'Disponibilidade', width: 150 },
    { headerName: 'Marca/Modelo', width: 240, valueGetter: p => p.data ? this.marcaModelo(p.data) : '' },
    { headerName: 'Saldo em estoque', width: 145, valueGetter: p => this.saldoEstoque(p.data?.ativo_no_estoque) },
  ];

  protected readonly porSituacao = computed(() => this.ranking(this.svc.resumo()?.por_situacao ?? []));
  protected readonly porDisponibilidade = computed(() => this.ranking(this.svc.resumo()?.por_disponibilidade ?? []));
  protected readonly agrupamentos = computed(() => this.montarAgrupamentos(this.svc.resumo()?.por_marca_modelo));
  protected readonly totaisAgrupados = computed(() => this.agrupamentos()[0].dados.reduce(
    (total, grupo) => ({
      quantidade: total.quantidade + grupo.quantidade,
      custo: grupo.custo_total == null ? total.custo : (total.custo ?? 0) + grupo.custo_total,
    }), { quantidade: 0, custo: null as number | null },
  ));
  private montarAgrupamentos(grupos: EstoqueVeiculosResumo['por_marca_modelo'] = []) {
    const modelos = grupos.map(grupo => ({
      quantidade: grupo.quantidade,
      custo_total: grupo.custo_total,
      chave: JSON.stringify([grupo.marca, grupo.modelo]),
      nome: formatarMarcaModelo(grupo.marca, grupo.modelo),
    }));
    const marcas = new Map<string, typeof modelos[number]>();
    for (const grupo of grupos) {
      const marca = grupo.marca?.trim() ?? '';
      const chave = marca.toLocaleLowerCase('pt-BR');
      const total = marcas.get(chave) ?? { chave, nome: marca || 'Marca não informada', quantidade: 0, custo_total: null };
      total.quantidade += grupo.quantidade;
      if (grupo.custo_total != null) {
        total.custo_total = (total.custo_total ?? 0) + grupo.custo_total;
      }
      marcas.set(chave, total);
    }
    const porMarca = [...marcas.values()].sort((a, b) => b.quantidade - a.quantidade || a.nome.localeCompare(b.nome, 'pt-BR'));
    return [
      { id: 'estoque-por-marca', titulo: 'Veículos por marca', coluna: 'Marca', aba: 'Por marca',
        arquivo: 'estoque_veiculos_por_marca', dados: porMarca },
      { id: 'estoque-por-marca-modelo', titulo: 'Veículos por marca/modelo', coluna: 'Marca/Modelo', aba: 'Por marca e modelo',
        arquivo: 'estoque_veiculos_por_marca_modelo', dados: modelos },
    ];
  }

  private ranking(linhas: Array<{ nome: string; quantidade: number }>): RankingEstoqueItem[] {
    const total = linhas.reduce((soma, item) => soma + Number(item.quantidade || 0), 0);
    return linhas.map(item => ({
      nome: item.nome,
      valor: Number(item.quantidade || 0),
      percentual: total ? Number(item.quantidade || 0) * 100 / total : 0,
      diasAtrasoMedio: 0,
    }));
  }

  protected quantidade(valor: number): string {
    return valor.toLocaleString('pt-BR');
  }

  protected moeda(valor: number | null | undefined): string {
    return valor == null ? '—' : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  private custoVeiculo(veiculo: EstoqueVeiculoApiItem | undefined): number | null {
    return veiculo?.valor_compra ?? veiculo?.custo_total ?? null;
  }

  private marcaModelo(veiculo: EstoqueVeiculoApiItem): string {
    return formatarMarcaModelo(veiculo.marca, veiculo.modelo_catalogo ?? veiculo.modelo);
  }

  private saldoEstoque(ativo: EstoqueVeiculoApiItem['ativo_no_estoque'] | undefined): string {
    return ativo ? 'Sim' : 'Não';
  }

  private linhasAgrupamento(grupo: ReturnType<EstoqueVeiculosComponent['montarAgrupamentos']>[number]) {
    return grupo.dados.map(item => ({
      [grupo.coluna]: item.nome,
      Quantidade: item.quantidade,
      'Custo total de compra': item.custo_total,
    }));
  }

  protected exportarAgrupamento(grupo: ReturnType<EstoqueVeiculosComponent['montarAgrupamentos']>[number]): void {
    this.excel.exportar(this.linhasAgrupamento(grupo), grupo.arquivo, grupo.aba);
  }

  protected async exportar(): Promise<void> {
    if (this.exportando()) return;
    this.exportando.set(true);
    this.erroExportacao.set(null);
    try {
      const { dados, resumo } = await firstValueFrom(this.svc.dadosParaExportar());
      if (!dados.length) {
        this.erroExportacao.set('Nenhum veículo encontrado para exportar.');
        return;
      }

      const linhas = dados.map(v => ({
        Código: v.codigo,
        Empresa: v.nome_empresa,
        Placa: v.placa,
        Chassi: v.chassi,
        Série: v.serie_nf_compra ?? null,
        'Valor de compra': this.custoVeiculo(v),
        Situação: v.situacao,
        Disponibilidade: v.disponibilidade,
        'Marca/Modelo': this.marcaModelo(v),
        'Saldo em estoque': this.saldoEstoque(v.ativo_no_estoque),
      }));
      const abas = resumo ? [
        { nome: 'Indicadores', dados: [{
          'Quantidade de veículos': resumo.totais.veiculos,
          'Veículos em estoque': resumo.totais.ativos,
          Reservados: resumo.totais.reservados,
          'Custo total de compra': resumo.totais.veiculos > resumo.totais.sem_custo ? resumo.totais.custo_total : null,
          'Última atualização': this.svc.formatarAtualizacao(resumo, 'ultima'),
          'Próxima atualização prevista': this.svc.formatarAtualizacao(resumo, 'proxima'),
        }] },
        { nome: 'Por situação', dados: resumo.por_situacao.map(item => ({ Situação: item.nome, Quantidade: item.quantidade })) },
        { nome: 'Por disponibilidade', dados: resumo.por_disponibilidade.map(item => ({
          Disponibilidade: item.nome, Quantidade: item.quantidade,
        })) },
        ...this.montarAgrupamentos(resumo.por_marca_modelo).map(grupo => ({
          nome: grupo.aba, dados: this.linhasAgrupamento(grupo),
        })),
      ] : [];
      this.excel.exportar(linhas, 'estoque_disponivel_veiculos', 'Veículos', abas);
    } catch (erro) {
      console.error('Erro ao exportar estoque de veículos:', erro);
      this.erroExportacao.set('Não foi possível exportar o estoque. Tente novamente.');
    } finally {
      this.exportando.set(false);
    }
  }
}
