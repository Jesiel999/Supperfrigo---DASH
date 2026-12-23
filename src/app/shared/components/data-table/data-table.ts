import { Component, input, output, signal } from '@angular/core';
import {
  ColDef,
  FilterChangedEvent,
  GridApi,
  GridReadyEvent,
  SortChangedEvent,
  ModuleRegistry,
  AllCommunityModule,
  PostSortRows,
  themeQuartz,
} from 'ag-grid-community';
import { AgGridAngular } from 'ag-grid-angular';
import { IconComponent } from '../icon/icon';
import { fmtMoeda } from './table-helpers';

ModuleRegistry.registerModules([AllCommunityModule]);

export interface TotalConfig<T = any> {
  campo: string;                      // chave única do total
  label: string;
  tipo?: 'moeda' | 'numero';
  valor?: (linha: T) => number;       // NOVO: regra de cálculo por linha (opcional)
}

@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [AgGridAngular, IconComponent],
  template: `
    @if (mostrarToolbar()) {
    <div class="toolbar">
      <div class="busca-wrap">
        <app-icon name="search" />
        <input
          class="input-busca"
          type="search"
          placeholder="Buscar em todos os campos…"
          aria-label="Buscar na tabela"
          [value]="buscaControlada() ? textoBusca() : quickFilter"
          (input)="onBusca($any($event.target).value)"
        />
      </div>

      @if (mostrarContagem()) {
        <span class="count" role="status">{{ totalFiltrado() ?? qtdFiltrada() }} de {{ totalDisponivel() ?? dados().length }} {{ rotulo() }}</span>
      }
    </div>
    }

    <ag-grid-angular
      class="ag-grid-table"
      [theme]="gridTheme"
      [style.height.px]="altura()"
      [rowData]="dados()"
      [columnDefs]="colunas()"
      [defaultColDef]="defaultCol"
      [quickFilterText]="buscaControlada() ? '' : quickFilter"
      [localeText]="localeText"
      [pagination]="paginacaoInterna()"
      [paginationPageSize]="tamanhoPagina()"
      [suppressMultiSort]="ordenacaoExterna()"
      [postSortRows]="ordenacaoExterna() ? manterOrdemExterna : undefined"
      [animateRows]="true"
      [rowHeight]="44"
      [headerHeight]="40"
      (gridReady)="onGridReady($event)"
      (modelUpdated)="recalcular()"
      (filterChanged)="onFiltroColunas($event)"
      (sortChanged)="onOrdenacao($event)"
    />

    @if (totais().length) {
      <div class="totais">
        @for (t of totais(); track t.campo) {
          <div class="total-item">
            <span class="total-label">{{ t.label }}</span>
            <strong class="total-valor">{{ formatar(t) }}</strong>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; color: var(--table-text); container-type: inline-size; }
    .toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; }
    .busca-wrap {
      flex: 1 1 240px; display: flex; align-items: center; gap: 8px;
      background: var(--table-header-bg); color: var(--table-muted);
      border: 1px solid var(--control-border); border-radius: var(--radius-control); padding: 0 10px;
      min-width: 0; min-height: var(--control-h);
    }
    .busca-wrap:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
    .input-busca {
      flex: 1; min-width: 0; background: transparent; border: none; outline: none;
      color: var(--table-text); font: 14px var(--font-ui); padding: 8px 0;
    }
    .input-busca::placeholder { color: var(--table-muted); opacity: 1; }
    .count { font-size: 13px; color: var(--table-muted); font-variant-numeric: tabular-nums; }
    .totais { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    .total-item {
      display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px;
      background: var(--table-header-bg); border: 1px solid var(--table-border);
      border-radius: var(--radius-control); padding: 10px 14px; min-width: 0; overflow-wrap: anywhere;
    }
    .total-label { font-size: 13px; color: var(--table-muted); }
    .total-valor { font: 600 14px var(--font-number); color: var(--table-text); }
    .ag-grid-table { width: 100%; }
    @container (max-width: 520px) {
      .total-item { flex: 1 1 100%; justify-content: space-between; }
      .input-busca { font-size: 16px; }
    }
  `],
})
export class DataTableComponent<T = any> {
  readonly gridTheme = themeQuartz.withParams({
    fontFamily: 'Outfit, sans-serif',
    fontSize: 13,
    accentColor: 'var(--accent)',
    rowHoverColor: 'var(--tint-2)',
    headerFontWeight: 600,
    wrapperBorderRadius: 8,
    backgroundColor: 'var(--table-bg, var(--card))',
    foregroundColor: 'var(--table-text, var(--text))',
    headerBackgroundColor: 'var(--table-header-bg, var(--surface))',
    headerTextColor: 'var(--table-header-text, var(--text-strong))',
    oddRowBackgroundColor: 'var(--table-row-alt-bg, var(--surface))',
    borderColor: 'var(--table-border, var(--border))',
    rowBorder: { color: 'var(--table-border, var(--border))', style: 'solid', width: 1 },
    menuBackgroundColor: 'var(--surface)',
    menuTextColor: 'var(--text-strong)',
    menuBorder: { color: 'var(--border-strong)', style: 'solid', width: 1 },
    inputBackgroundColor: 'var(--card)',
    inputTextColor: 'var(--text-strong)',
    inputPlaceholderTextColor: 'var(--text-secondary)',
    iconButtonColor: 'var(--text-strong)',
  });

  readonly dados          = input.required<T[]>();
  readonly colunas        = input.required<ColDef<T>[]>();
  readonly totais = input<TotalConfig<T>[]>([]);
  readonly nomeArquivo    = input('dados');
  readonly rotulo         = input('registros');
  readonly altura         = input(480);
  readonly tamanhoPagina  = input(50);
  readonly paginacaoInterna = input(true);
  readonly mostrarContagem = input(true);
  readonly mostrarToolbar = input(true);
  readonly totalFiltrado = input<number>();
  readonly totalDisponivel = input<number>();
  readonly filtrosColunasAlterados = output<Record<string, unknown>>();
  readonly ajustarColunas = input(false);
  readonly buscaControlada = input(false);
  readonly textoBusca = input('');
  readonly buscaAlterada = output<string>();
  readonly ordenacaoExterna = input(false);
  readonly ordenacaoAlterada = output<{ campo: string; direcao: 'asc' | 'desc' }[]>();
  readonly manterOrdemExterna: PostSortRows<T> = ({ nodes }) => {
    nodes.sort((a, b) => a.sourceRowIndex - b.sourceRowIndex);
  };

  readonly qtdFiltrada = signal(0);
  readonly somas = signal<Record<string, number>>({});

  private gridApi?: GridApi<T>;
  quickFilter = '';

  readonly defaultCol: ColDef<T> = {
    sortable: true,
    filter: true,
    resizable: true,
    floatingFilter: false,
  };

  readonly localeText: Record<string, string> = {
    filterOoo: 'Filtrar...',
    equals: 'Igual a',
    notEqual: 'Diferente de',
    contains: 'Contém',
    notContains: 'Não contém',
    startsWith: 'Começa com',
    endsWith: 'Termina com',
    blank: 'Em branco',
    notBlank: 'Não está em branco',
    greaterThan: 'Maior que',
    greaterThanOrEqual: 'Maior ou igual a',
    lessThan: 'Menor que',
    lessThanOrEqual: 'Menor ou igual a',
    inRange: 'Entre',
    andCondition: 'E',
    orCondition: 'OU',
    applyFilter: 'Aplicar',
    resetFilter: 'Limpar',
    clearFilter: 'Limpar',
    cancelFilter: 'Cancelar',
    textFilter: 'Filtro de texto',
    numberFilter: 'Filtro numérico',
    dateFilter: 'Filtro de data',
    selectAll: 'Selecionar todos',
    selectAllSearchResults: 'Selecionar todos os resultados',
    searchOoo: 'Pesquisar...',
    noMatches: 'Nenhum resultado encontrado',
    noRowsToShow: 'Nenhum registro encontrado',
    sortAscending: 'Ordenar crescente',
    sortDescending: 'Ordenar decrescente',
    sortUnSort: 'Remover ordenação',
    columns: 'Colunas',
    filters: 'Filtros',
    columnMenu: 'Menu da coluna',
    page: 'Página',
    to: 'até',
    of: 'de',
    pageSizeSelectorLabel: 'Linhas por página',
    next: 'Próxima',
    last: 'Última',
    first: 'Primeira',
    previous: 'Anterior',
    loadingOoo: 'Carregando...',
  };

  onGridReady(e: GridReadyEvent<T>): void {
    this.gridApi = e.api;
    if (this.ajustarColunas()) e.api.sizeColumnsToFit();
    this.recalcular();
  }

  onBusca(valor: string): void {
    if (this.buscaControlada()) this.buscaAlterada.emit(valor);
    else this.quickFilter = valor;
  }

  onFiltroColunas(evento: FilterChangedEvent<T>): void {
    this.filtrosColunasAlterados.emit(evento.api.getFilterModel());
  }

  onOrdenacao(evento: SortChangedEvent<T>): void {
    this.ordenacaoAlterada.emit(evento.api.getColumnState().flatMap(coluna =>
      coluna.sort ? [{ campo: coluna.colId, direcao: coluna.sort }] : [],
    ));
  }

  limparFiltrosColunas(): void {
    this.gridApi?.setFilterModel(null);
  }

  // Soma só as linhas que passaram pelos filtros (busca geral + filtros de coluna)
  recalcular(): void {
    if (!this.gridApi) return;

    const cfgs = this.totais();
    const acc: Record<string, number> = {};
    cfgs.forEach(c => (acc[c.campo] = 0));
    let qtd = 0;

    this.gridApi.forEachNodeAfterFilter(node => {
      if (!node.data) return;
      qtd++;
      for (const c of cfgs) {
        const v = c.valor ? Number(c.valor(node.data)) : Number((node.data as any)[c.campo]);
        if (!isNaN(v)) acc[c.campo] += v;
      }
    });

    this.qtdFiltrada.set(qtd);
    this.somas.set(acc);
  }

  formatar(t: TotalConfig<T>): string {
    const v = this.somas()[t.campo] ?? 0;
    return (t.tipo ?? 'moeda') === 'moeda' ? fmtMoeda(v) : v.toLocaleString('pt-BR');
  }
}
