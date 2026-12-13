import {
  Component, input, output, signal, computed, HostListener,
} from '@angular/core';

export interface FiltroOpcao<Id extends number | string = number> {
  id: Id;
  nome: string;
}

export interface SelecaoEmLote<Id extends number | string = number> {
  ids: Id[];
  marcar: boolean;
}

@Component({
  selector: 'app-multi-select-filter',
  standalone: true,
  imports: [],
  template: `
    <div class="filter-wrap">
      <button type="button" class="filter-btn" [attr.aria-label]="label()" [attr.aria-expanded]="aberto()"
        (click)="toggleDropdown($event)">
        {{ icon() }}
        <span class="hide-mobile">{{ label() }}</span>
        @if (selecionados().size > 0) {
          <span class="badge">{{ selecionados().size }}</span>
        }
        <span class="chevron" [class.rot]="aberto()">▾</span>
      </button>

      @if (aberto()) {
        <div class="dropdown" (click)="$event.stopPropagation()">
          <div class="dd-header">
            <span class="dd-title">{{ label() }}</span>
            <button type="button" class="btn-text" [disabled]="opcoesDaSelecaoEmLote().length === 0" (click)="toggleTodas()">
              {{ todasSelecionadas() ? 'Desmarcar todas' : 'Marcar todas' }}
            </button>
          </div>

          <div class="dd-search">
            <input
              type="text"
              class="dd-search-input"
              placeholder="Buscar..."
              [value]="busca()"
              (input)="onBuscaChange($any($event.target).value)"
              (click)="$event.stopPropagation()"
            />
          </div>

          <div class="dd-list">
            @if (opcoesFiltradas().length === 0) {
              <div class="dd-empty">
                {{ opcoes().length === 0 ? 'Nenhuma opção disponível' : 'Nenhum resultado encontrado' }}
              </div>
            }
            @for (op of opcoesFiltradas(); track op.id) {
              <label class="dd-item">
                <input
                  type="checkbox"
                  class="chk"
                  [checked]="selecionados().has(op.id)"
                  (change)="onToggle(op.id)"
                />
                <span class="opt-nome">{{ mostrarId() ? op.id + ' | ' + op.nome : op.nome }}</span>
              </label>
            }
          </div>

          <div class="dd-footer">
            @if (selecionados().size === 0) {
              {{ rotuloVazio() }}
            } @else {
              {{ selecionados().size }} / {{ opcoes().length }} selecionadas
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    .filter-wrap { position: relative; }

    .filter-btn {
      display: flex; align-items: center; gap: 6px;
      background: var(--tint-2); border: 1px solid var(--border);
      border-radius: 8px; color: var(--text); font-size: 12px;
      font-family: 'Outfit', sans-serif; padding: 5px 10px;
      cursor: pointer; transition: background .18s; white-space: nowrap;
    }
    .filter-btn:hover { background: var(--tint-3); }

    .badge {
      background: var(--accent); color: var(--accent-contrast); font-size: 9px; font-weight: 700;
      padding: 1px 5px; border-radius: 20px; min-width: 16px; text-align: center;
    }

    .chevron { font-size: 10px; color: var(--muted); transition: transform .2s; }
    .chevron.rot { transform: rotate(180deg); }

    .dropdown {
      position: absolute; top: calc(100% + 8px); left: 0;
      min-width: 240px; max-width: 300px; background: var(--surface);
      border: 1px solid var(--tint-3); border-radius: 12px;
      box-shadow: 0 16px 48px rgba(0,0,0,.5); overflow: hidden;
      z-index: 1000; animation: fadeDown .15s ease;
    }
    @keyframes fadeDown {
      from { opacity: 0; transform: translateY(-6px); }
      to   { opacity: 1; transform: translateY(0); }
    }

    .dd-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 11px 14px 9px; border-bottom: 1px solid var(--border);
    }
    .dd-title { font-size: 12px; font-weight: 600; color: var(--text); }
    .btn-text { background: none; border: none; color: var(--accent); font-size: 11px; cursor: pointer; font-family: 'Outfit', sans-serif; padding: 0; }
    .btn-text:hover { text-decoration: underline; }

    .dd-search { padding: 8px 12px; border-bottom: 1px solid var(--border); }
    .dd-search-input {
      width: 100%; box-sizing: border-box;
      background: var(--tint-2); border: 1px solid var(--border);
      border-radius: 7px; color: var(--text); font-size: 12px;
      font-family: 'Outfit', sans-serif; padding: 6px 10px; outline: none;
    }
    .dd-search-input:focus { border-color: var(--accent); }

    .dd-list { max-height: 240px; overflow-y: auto; padding: 6px 0; }
    .dd-list::-webkit-scrollbar { width: 4px; }
    .dd-list::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
    .dd-empty { padding: 12px 14px; font-size: 12px; color: var(--muted); }

    .dd-item {
      display: flex; align-items: center; gap: 10px;
      padding: 8px 14px; cursor: pointer; transition: background .12s;
    }
    .dd-item:hover { background: var(--tint-1); }

    .chk { width: 15px; height: 15px; accent-color: var(--accent); cursor: pointer; flex-shrink: 0; }
    .opt-nome { font-size: 12.5px; color: var(--text); flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

    .dd-footer { padding: 8px 14px; border-top: 1px solid var(--border); font-size: 11px; color: var(--muted); }
  `],
})
export class MultiSelectFilterComponent<Id extends number | string = number> {
  readonly label       = input.required<string>();
  readonly icon        = input<string>('🔎');
  readonly opcoes      = input.required<FiltroOpcao<Id>[]>();
  readonly selecionados = input.required<Set<Id>>();

  // ── opcionais (padrões = comportamento atual; o Contas a Receber não muda) ──
  /** false = esconde o "id |" antes do nome (e não busca pelo id). */
  readonly mostrarId   = input<boolean>(true);
  /** Texto do rodapé quando nada está selecionado. */
  readonly rotuloVazio = input<string>('Todas visíveis');
  readonly marcarSomenteResultados = input(false);

  readonly toggleId    = output<Id>();
  readonly toggleTodasEvt = output<void>();
  readonly selecaoEmLote = output<SelecaoEmLote<Id>>();

  readonly aberto = signal(false);
  readonly busca  = signal<string>('');   // 🆕 busca local do dropdown

  // 🆕 mesmo padrão do clientesFiltrados: filtra por nome ou id
  readonly opcoesFiltradas = computed((): FiltroOpcao<Id>[] => {
    const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const termo = normalizar(this.busca().trim());
    if (!termo) return this.opcoes();

    return this.opcoes().filter(op =>
      normalizar(op.nome).includes(termo) ||
      (this.mostrarId() && String(op.id).includes(termo))
    );
  });

  readonly opcoesDaSelecaoEmLote = computed(() => this.marcarSomenteResultados() ? this.opcoesFiltradas() : this.opcoes());
  readonly todasSelecionadas = computed(() => {
    const opcoes = this.opcoesDaSelecaoEmLote();
    const selecionados = this.selecionados();
    return opcoes.length > 0 && opcoes.every(opcao => selecionados.has(opcao.id));
  });

  toggleDropdown(e: Event): void {
    e.stopPropagation();
    this.aberto.update(v => !v);
  }

  onBuscaChange(v: string): void {   // 🆕
    this.busca.set(v);
  }

  onToggle(id: Id): void {
    this.toggleId.emit(id);
  }

  toggleTodas(): void {
    const opcoes = this.opcoesDaSelecaoEmLote();
    if (!opcoes.length) return;
    if (this.marcarSomenteResultados()) {
      this.selecaoEmLote.emit({ ids: opcoes.map(opcao => opcao.id), marcar: !this.todasSelecionadas() });
      return;
    }
    this.toggleTodasEvt.emit();
  }

  @HostListener('document:click')
  fechar(): void {
    this.aberto.set(false);
    this.busca.set('');   
  }
}
