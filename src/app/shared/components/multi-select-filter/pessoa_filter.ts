import { CdkTrapFocus } from '@angular/cdk/a11y';
import { CdkConnectedOverlay, CdkOverlayOrigin } from '@angular/cdk/overlay';
import { IconComponent } from '../icon/icon';
import {
  Component, input, output, signal, computed,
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
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus, IconComponent],
  template: `
    <div class="filter-wrap">
      <button #botao cdkOverlayOrigin #origem="cdkOverlayOrigin" type="button" class="filter-btn" [attr.aria-label]="label()" [attr.aria-expanded]="aberto()"
        (click)="toggleDropdown($event)">
        <app-icon [name]="icon()" />
        <span class="hide-mobile">{{ label() }}</span>
        @if (selecionados().size > 0) {
          <span class="badge">{{ selecionados().size }}</span>
        }
        <app-icon name="down" class="chevron" [class.rot]="aberto()" />
      </button>

      <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="origem"
          [cdkConnectedOverlayOpen]="aberto()" [cdkConnectedOverlayViewportMargin]="12"
          [cdkConnectedOverlayPush]="true" (detach)="fechar()"
          (overlayOutsideClick)="fechar()"
          (overlayKeydown)="$event.key === 'Escape' && botao.focus()">
        <div class="dropdown" cdkTrapFocus [cdkTrapFocusAutoCapture]="true" role="group" [attr.aria-label]="label()">
          <div class="dd-header">
            <span class="dd-title">{{ label() }}</span>
            <button type="button" class="btn-text" [disabled]="opcoesDaSelecaoEmLote().length === 0" (click)="toggleTodas()">
              {{ todasSelecionadas() ? 'Desmarcar todas' : 'Marcar todas' }}
            </button>
          </div>

          <div class="dd-search">
            <input
              type="text" cdkFocusInitial
              class="dd-search-input"
              placeholder="Buscar…" [attr.aria-label]="'Buscar em ' + label()"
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
            <span role="status">
            @if (selecionados().size === 0) {
              {{ rotuloVazio() }}
            } @else {
              {{ selecionados().size }} / {{ opcoes().length }} selecionadas
            }
            </span>
            <button type="button" class="btn-text" (click)="fechar(); botao.focus()">Concluir</button>
          </div>
        </div>
      </ng-template>
    </div>
  `,
  styles: [`
    .filter-wrap { position: relative; }

    .filter-btn {
      display: flex; align-items: center; gap: 8px; min-height: var(--control-h);
      background: var(--surface); border: 1px solid var(--border-strong);
      border-radius: var(--radius-control); color: var(--text); font-size: 13px;
      font-family: 'Outfit', sans-serif; padding: 5px 10px;
      cursor: pointer; transition: background .18s; white-space: nowrap;
    }
    .filter-btn:hover, .filter-btn[aria-expanded=true] { background: var(--tint-2); border-color: var(--accent); }
    app-icon { font-size: 16px; }

    .badge {
      background: var(--accent); color: var(--accent-contrast); font-size: 11px; font-weight: 700;
      padding: 1px 5px; border-radius: 20px; min-width: 16px; text-align: center;
    }

    .chevron { font-size: 14px; color: var(--muted); transition: transform .2s; }
    .chevron.rot { transform: rotate(180deg); }

    .dropdown {
      width: min(340px, calc(100vw - 24px));
      max-height: calc(100dvh - 48px); display: flex; flex-direction: column;
      margin-block: 6px; background: var(--surface); color: var(--text);
      border: 1px solid var(--border-strong); border-radius: var(--radius-card);
      box-shadow: var(--shadow-popover); overflow: auto;
    }
    .dd-header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
      padding: 11px 14px 9px; border-bottom: 1px solid var(--border);
    }
    .dd-title { font-size: 12px; font-weight: 600; color: var(--text); }
    .btn-text { background: none; border: none; color: var(--accent); font-size: 13px; min-height: 30px; cursor: pointer; font-family: 'Outfit', sans-serif; padding: 0; }
    .btn-text:disabled { color: var(--muted); cursor: not-allowed; }
    .btn-text:hover:enabled { text-decoration: underline; }

    .dd-search { padding: 8px 12px; border-bottom: 1px solid var(--border); }
    .dd-search-input {
      width: 100%; box-sizing: border-box;
      background: var(--tint-2); border: 1px solid var(--control-border);
      border-radius: var(--radius-control); min-height: var(--control-h); color: var(--text); font-size: 14px;
      font-family: 'Outfit', sans-serif; padding: 6px 10px; outline: none;
    }
    .dd-search-input:focus { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent-soft); }
    .dd-search-input::placeholder { color: var(--muted); opacity: 1; }
    @media (max-width: 600px) { .dd-search-input { font-size: 16px; } }

    .dd-list { min-height: 50px; max-height: 285px; overscroll-behavior: contain; overflow-y: auto; padding: 6px 0; }
    .dd-list::-webkit-scrollbar { width: 4px; }
    .dd-list::-webkit-scrollbar-thumb { background: var(--border); border-radius: 4px; }
    .dd-empty { padding: 12px 14px; font-size: 12px; color: var(--muted); }

    .dd-item {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 14px; cursor: pointer; transition: background .12s;
    }
    .dd-item:hover { background: var(--tint-1); }

    .chk { width: 15px; height: 15px; accent-color: var(--accent); cursor: pointer; flex-shrink: 0; }
    .opt-nome { font-size: 14px; color: var(--text); flex: 1; overflow-wrap: anywhere; }

    .dd-footer { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 6px 14px; border-top: 1px solid var(--border); font-size: 12px; color: var(--muted); }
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
    if (this.aberto()) this.fechar();
    else this.aberto.set(true);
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

  fechar(): void {
    this.aberto.set(false);
    this.busca.set('');
  }
}
