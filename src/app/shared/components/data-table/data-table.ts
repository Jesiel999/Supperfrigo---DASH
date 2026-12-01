import { Component, input, signal } from '@angular/core';
import {
  ColDef,
  GridApi,
  GridReadyEvent,
  ModuleRegistry,
  AllCommunityModule,
} from 'ag-grid-community';
import { AgGridAngular } from 'ag-grid-angular';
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
  imports: [AgGridAngular],
  template: `
    <div class="toolbar">
      <div class="busca-wrap">
        <span class="busca-icon">🔍</span>
        <input
          class="input-busca"
          type="text"
          placeholder="Buscar em todos os campos…"
          (input)="onBusca($any($event.target).value)"
        />
      </div>

      <span class="count">
        {{ qtdFiltrada() }} de {{ dados().length }} {{ rotulo() }}
      </span>
    </div>

    <ag-grid-angular
      class="ag-theme-alpine ag-grid-table"
      [style.height.px]="altura()"
      [rowData]="dados()"
      [columnDefs]="colunas()"
      [defaultColDef]="defaultCol"
      [quickFilterText]="quickFilter"
      [localeText]="localeText"
      [pagination]="true"
      [paginationPageSize]="tamanhoPagina()"
      [animateRows]="true"
      [rowHeight]="44"
      [headerHeight]="40"
      (gridReady)="onGridReady($event)"
      (modelUpdated)="recalcular()"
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
    :host { display: block; color: var(--text); }

    .toolbar { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }

    .busca-wrap {
      flex: 1; display: flex; align-items: center; gap: 6px;
      background: var(--table-header-bg);
      border: 1px solid var(--table-border);
      border-radius: 8px; padding: 0 10px;
    }
    .busca-icon { font-size: 13px; color: var(--table-muted); }
    .input-busca {
      flex: 1; background: transparent; border: none; outline: none;
      color: var(--table-text); font-size: 12.5px;
      font-family: 'Outfit', sans-serif; padding: 7px 0;
    }
    .input-busca::placeholder { color: var(--table-muted); }
    .count { font-size: 11.5px; white-space: nowrap; color: var(--table-muted); }

    .btn-export {
      background: var(--table-header-bg);
      border: 1px solid var(--table-border);
      color: var(--table-text); font-size: 12px;
      font-family: 'Outfit', sans-serif;
      padding: 6px 12px; border-radius: 8px; cursor: pointer;
    }
    .btn-export:hover { border-color: var(--accent); }

    .totais { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 12px; margin-top: 12px; }
    .total-item {
      display: flex; align-items: center; gap: 10px;
      background: var(--table-header-bg);
      border: 1px solid var(--table-border);
      border-radius: 8px; padding: 8px 16px;
    }
    .total-label {
      font-size: 11.5px; text-transform: uppercase;
      letter-spacing: .5px; color: var(--table-muted);
    }
    .total-valor {
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px; color: var(--table-text);
    }

    .ag-grid-table {
      width: 100%;
      --ag-font-family: 'Outfit', sans-serif;
      --ag-font-size: 13px;
      --ag-background-color: var(--table-bg);
      --ag-foreground-color: var(--table-text);
      --ag-header-background-color: var(--table-header-bg);
      --ag-header-foreground-color: var(--table-header-text);
      --ag-odd-row-background-color: var(--table-row-alt-bg);
      --ag-row-hover-color: var(--table-row-hover);
      --ag-border-color: var(--table-border);
      --ag-row-border-color: var(--table-border);
      --ag-selected-row-background-color: var(--table-row-selected);
      --ag-secondary-foreground-color: var(--table-muted);
      --ag-input-background-color: var(--table-bg);
      --ag-input-border-color: var(--table-border);
      --ag-cell-horizontal-padding: 14px;
      --ag-header-column-separator-display: none;
      --ag-input-focus-border-color: var(--accent);
    }
  `],
})
export class DataTableComponent<T = any> {
  readonly dados          = input.required<T[]>();
  readonly colunas        = input.required<ColDef<T>[]>();
  readonly totais = input<TotalConfig<T>[]>([]);
  readonly nomeArquivo    = input('dados');
  readonly rotulo         = input('registros');
  readonly altura         = input(480);
  readonly tamanhoPagina  = input(50);
  readonly ajustarColunas = input(false);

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
    this.quickFilter = valor;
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