import { afterRenderEffect, Component, computed, ElementRef, viewChild, HostListener, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EmpresaFilterService } from '../../shared/services/empresa-filter.service';
import { MenuStateService } from '../../shared/services/menu-state.service';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle';
import { IconComponent } from '../../shared/components/icon/icon';

@Component({
  selector: 'app-topbar',
  imports: [RouterLink, ThemeToggleComponent, IconComponent],
  template: `
    <header class="topbar">
      <button #menu type="button" class="menu-btn" aria-label="Abrir menu" [attr.aria-expanded]="menuAberto()"
              (click)="menuToggle.emit()"><app-icon name="menu" /></button>
      @let pagina = atual();
      <nav class="caminho" aria-label="Localização">
        <a routerLink="/home" title="Página inicial" aria-label="Página inicial">
          <app-icon name="home" />
        </a>
        @if (!pagina.inicio) {
          @if (pagina.aplicacao && pagina.aplicacao.nome !== pagina.titulo) {
            <app-icon class="grupo" name="right" />
            <span class="grupo">{{ pagina.aplicacao.nome }}</span>
          }
          <app-icon name="right" />
        }
        <strong aria-current="page" [title]="pagina.inicio ? 'Início' : pagina.titulo">
          {{ pagina.inicio ? 'Início' : pagina.titulo }}
        </strong>
      </nav>

      <app-theme-toggle />
      @if (comFiltro() && filter.empresasVisiveis().length) {
        <div class="empresa-filter" (keydown.escape)="fecharDropdowns(); botao.focus()"
             (focusout)="aoSair($event)">
          <button #botao type="button" class="filter-btn" [attr.aria-label]="'Filtrar empresas. ' + labelEmpresas()"
                  [attr.aria-expanded]="dropdownEmpresa()" (click)="toggleEmpresa($event)">
            <app-icon name="🏢" />
            <span class="label">{{ labelEmpresas() }}</span>
            @if (!filter.todasSelecionadas()) {
              <span class="badge">{{ filter.selecionadas().size }}</span>
            }
            <app-icon class="chevron" [class.rot]="dropdownEmpresa()" name="down" />
          </button>

          @if (dropdownEmpresa()) {
            <div class="dropdown" (click)="$event.stopPropagation()">
              <div class="dd-header">
                <strong>Empresas</strong>
                @if (!filter.semRestricao()) { <span class="restrito">Restrito</span> }
                <button type="button" class="btn-text" (click)="filter.toggleTodas()">
                  {{ filter.todasSelecionadas() ? 'Desmarcar todas' : 'Marcar todas' }}
                </button>
              </div>
              <div class="dd-list">
                @for (emp of filter.empresasVisiveis(); track emp.codigo) {
                  <label>
                    <input type="checkbox" [checked]="filter.estaSelecionada(emp.codigo)"
                           (change)="filter.toggle(emp.codigo)" />
                    <span>{{ emp.nome }}</span><small>{{ emp.codigo }}</small>
                  </label>
                }
              </div>
              <p role="status">{{ filter.selecionadas().size }} de {{ filter.empresasVisiveis().length }} selecionadas</p>
            </div>
          }
        </div>
      }
    </header>
  `,
  styles: [`
    .topbar, .caminho, .filter-btn, .dd-header, label { display: flex; align-items: center; }
    .topbar {
      background: var(--surface); border-bottom: 1px solid var(--border);
      padding: 0 var(--page-gutter); height: var(--topbar-h); gap: 12px;
      position: relative; z-index: 100;
    }
    button, a { background: none; border: none; color: inherit; cursor: pointer; border-radius: var(--radius-control); }
    .menu-btn { display: none; font-size: 21px; width: 38px; height: 38px; place-items: center; flex: none; }
    .caminho { flex: 1; min-width: 0; gap: 8px; font-size: 14px; color: var(--muted); }
    .caminho a { display: flex; padding: 7px; margin-left: -7px; font-size: 18px; color: var(--accent); }
    .caminho strong { font: var(--heading-compact); color: var(--text-strong); }
    .caminho span, strong { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
    .empresa-filter { position: relative; }
    .filter-btn { gap: 8px; padding: 0 10px; min-height: var(--control-h); font-size: 13px;
      border: 1px solid var(--border-strong); color: var(--text); white-space: nowrap; }
    .menu-btn:hover, a:hover, .filter-btn:hover, .filter-btn[aria-expanded="true"], label:hover { background: var(--tint-2); }
    .filter-btn app-icon { font-size: 17px; }
    .filter-btn .chevron { font-size: 14px; }
    .rot { transform: rotate(180deg); }
    .badge, .restrito { font-weight: 600; padding: 2px 6px; font-size: 11px; border-radius: 20px;
      background: var(--accent-soft); color: var(--accent); }
    .badge { display: none; }
    .dropdown {
      position: absolute; top: calc(100% + 8px); right: 0; width: min(340px, calc(100vw - 24px));
      background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-card);
      box-shadow: var(--shadow-popover); overflow: hidden; font-size: 13px;
      display: flex; flex-direction: column; max-height: calc(100dvh - var(--topbar-h) - 12px);
    }
    .dd-header { padding: 8px 14px; border-bottom: 1px solid var(--border); gap: 6px; flex-wrap: wrap; }
    .btn-text { margin-left: auto; color: var(--accent); font-size: 12px; min-height: 32px; }
    .btn-text:hover { text-decoration: underline; }
    .dd-list { max-height: 320px; overflow-y: auto; padding: 4px 0; overscroll-behavior: contain; }
    label { gap: 10px; padding: 10px 14px; cursor: pointer; overflow-wrap: anywhere; }
    input { width: 16px; height: 16px; accent-color: var(--accent); cursor: pointer; flex: none; }
    small { margin-left: auto; font: 12px var(--font-number); color: var(--muted); }
    p { padding: 10px 14px; border-top: 1px solid var(--border); font-size: 12px; color: var(--muted); }
    @media (max-width: 900px) {
      .menu-btn { display: grid; margin-left: -6px; }
      .grupo { display: none; }
    }
    @media (max-width: 680px) {
      .topbar { gap: 6px; }
      .label, .chevron, .caminho a, .caminho > app-icon { display: none; }
      .badge { display: inline; }
      .filter-btn { gap: 4px; padding: 0 8px; }
    }
  `],
})
export class TopbarComponent {
  readonly menuToggle = output<void>();
  readonly menuAberto = input(false);
  readonly comFiltro = input(true);
  protected readonly atual = inject(MenuStateService).paginaAtual;
  protected readonly filter = inject(EmpresaFilterService);
  readonly dropdownEmpresa = signal(false);

  private readonly menu = viewChild.required<ElementRef<HTMLButtonElement>>('menu');

  constructor() {
    let estavaAberto = false;
    afterRenderEffect(() => {
      if (estavaAberto && !this.menuAberto()) this.menu().nativeElement.focus();
      estavaAberto = this.menuAberto();
    });
  }

  readonly labelEmpresas = computed(() => {
    if (this.filter.todasSelecionadas()) return 'Todas as empresas';
    const qtd = this.filter.selecionadas().size;
    return qtd === 1 ? '1 empresa' : qtd + ' empresas';
  });

  toggleEmpresa(e: Event) {
    e.stopPropagation();
    this.dropdownEmpresa.update(v => !v);
  }

  aoSair(e: FocusEvent) {
    if (e.relatedTarget && !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) this.fecharDropdowns();
  }

  @HostListener('document:click')
  fecharDropdowns() {
    this.dropdownEmpresa.set(false);
  }
}
