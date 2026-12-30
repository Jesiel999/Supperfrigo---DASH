import { Component, input, output, inject, linkedSignal, computed } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { IconComponent } from '../../shared/components/icon/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Usuario } from '../../shared/models/admin/usuario.models';
import { AuthService } from '../../auth/services/auth.service';
import { MenuStateService } from '../../shared/services/menu-state.service';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, A11yModule, IconComponent],
  template: `
    <aside class="sidebar" [class.open]="open()" [attr.role]="open() ? 'dialog' : null"
           aria-label="Menu principal" [attr.aria-modal]="open() || null"
           [cdkTrapFocus]="open()" [cdkTrapFocusAutoCapture]="open()" (keydown.escape)="fechar.emit()">
      <div class="logo">
        <a routerLink="/home" (click)="fechar.emit()" aria-label="Coruja, página inicial">
          <img src="favicon-192x192.png" alt="" width="32" height="32" /> Coruja
        </a>
        @if (open()) {
          <button type="button" class="icon-btn" cdkFocusInitial aria-label="Fechar menu"
                  (click)="fechar.emit()"><app-icon name="close" /></button>
        }
      </div>
      <nav class="nav-scroll" aria-label="Sistemas">
        <a class="nav-item inicio" routerLink="/home" routerLinkActive="active"
           ariaCurrentWhenActive="page" (click)="fechar.emit()"><app-icon name="home" />Início</a>
        @for (sis of sistemasOrdenados(); track sis.slug) {
          <div class="sistema-block">
            <p class="sistema-label">{{ sis.nome }}</p>
            @for (ap of sis.aplicacoes; track ap.slug) {
              @let expandida = aplicacaoAberta() === ap.slug;
              <button type="button" class="aplicacao-btn" [attr.aria-expanded]="expandida"
                      (click)="toggleAplicacao(ap.slug)">
                {{ ap.nome }}<app-icon [class.rot]="expandida" name="down" />
              </button>
              @if (expandida) {
                <div class="modulos-list">
                  @for (mo of ap.modulos; track mo.codigo) {
                    @if (mo.rota) {
                      <a class="nav-item" [routerLink]="mo.rota" routerLinkActive="active"
                         ariaCurrentWhenActive="page" (click)="fechar.emit()">{{ mo.nome }}</a>
                    }
                  }
                </div>
              }
            }
          </div>
        }
      </nav>

      <div class="sidebar-bottom">
        <div class="avatar" aria-hidden="true">{{ initials() }}</div>
        <div class="user-info">
          <div class="user-name" [title]="usuario()?.nome ?? ''">{{ usuario()?.nome ?? 'Usuário' }}</div>
          <div class="user-perfil" [title]="auth.perfilNome()">{{ auth.perfilNome() }}</div>
        </div>
        <button type="button" class="icon-btn" title="Sair" aria-label="Sair"
                (click)="sair.emit()"><app-icon name="logout" /></button>
      </div>
    </aside>
    @if (open()) {
      <div class="sidebar-overlay" (click)="fechar.emit()"></div>
    }
  `,
  styles: [`
    .sidebar {
      width: var(--sidebar-w); background: var(--surface); border-right: 1px solid var(--border);
      display: flex; flex-direction: column; height: 100%; overflow-wrap: anywhere;
    }
    .sidebar.open {
      position: fixed; inset: 0 auto 0 0; width: min(300px, 88vw); z-index: 201;
      box-shadow: var(--shadow-popover); animation: slide-in .18s ease-out;
    }
    @keyframes slide-in { from { transform: translateX(-100%); } }
    .sidebar-overlay { position: fixed; inset: 0; background: var(--backdrop); z-index: 200; }
    .logo, .logo a, .nav-item, .aplicacao-btn, .sidebar-bottom {
      display: flex; align-items: center; gap: 10px;
    }
    .logo { min-height: var(--topbar-h); padding: 0 18px; justify-content: space-between;
      border-bottom: 1px solid var(--border); }
    a { text-decoration: none; }
    .logo a { font: 800 17px var(--font-heading); color: var(--accent); letter-spacing: -.4px; }
    .logo img { background: var(--brand-bg); border-radius: 9px; padding: 2px; }
    button { border: none; background: none; cursor: pointer; color: inherit; }
    .icon-btn { display: grid; place-items: center; width: 36px; height: 36px; flex: none;
      border-radius: var(--radius-control); color: var(--muted); font-size: 18px; }
    .nav-scroll { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 14px 12px; }
    .sistema-block { margin-top: 20px; }
    .sistema-label { font-size: 11px; font-weight: 600; letter-spacing: 1.2px;
      text-transform: uppercase; color: var(--accent); padding: 0 10px 6px; }
    .nav-item, .aplicacao-btn { padding: 9px 10px; min-height: 38px; margin: 2px 0;
      border-radius: var(--radius-control); font-size: 14px; font-weight: 500;
      text-align: left; color: var(--text); line-height: 1.35; transition: background .15s; }
    .inicio app-icon { font-size: 17px; }
    .aplicacao-btn { width: 100%; justify-content: space-between; }
    .aplicacao-btn app-icon { color: var(--muted); transition: transform .18s; }
    .aplicacao-btn[aria-expanded="true"] { color: var(--text-strong); font-weight: 600; }
    .rot { transform: rotate(180deg); }
    .modulos-list { margin: 0 0 8px 12px; border-left: 1px solid var(--border-strong); padding-left: 8px; }
    .modulos-list a { color: var(--muted); font-size: 13px; font-weight: 400; min-height: 34px; }
    .sidebar.open .nav-item, .sidebar.open button { min-height: 44px; }
    .nav-item:hover, button:hover { background: var(--tint-2); color: var(--text-strong); }
    .nav-item.active { background: var(--accent-soft); color: var(--accent); font-weight: 600; }
    .sidebar-bottom { padding: 14px 12px 14px 16px; border-top: 1px solid var(--border); }
    .avatar { width: 36px; height: 36px; border-radius: 50%; background: var(--accent-soft);
      display: grid; place-items: center; font-size: 13px; font-weight: 600; color: var(--accent); flex: none; }
    .user-info { min-width: 0; flex: 1; }
    .user-info div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .user-name { font-size: 14px; font-weight: 600; }
    .user-perfil { font-size: 12px; color: var(--muted); }
  `],
})
export class SidebarComponent {
  readonly usuario = input<Usuario | null>(null);
  readonly open    = input<boolean>(false);
  readonly sair    = output<void>();
  readonly fechar  = output<void>();

  protected readonly auth = inject(AuthService);
  protected readonly menuState = inject(MenuStateService);

  // ── Controla qual aplicação está expandida — só uma por vez ────
  readonly aplicacaoAberta = linkedSignal<string | null>(() =>
    this.menuState.paginaAtual().aplicacao?.slug ?? null
  );
  toggleAplicacao(slug: string) {
    this.aplicacaoAberta.update(atual => (atual === slug ? null : slug));
  }

  readonly sistemasOrdenados = computed(() => {
    return [...this.menuState.sistemas()].sort((a, b) => {
      const aConfig = a.slug?.toLowerCase() === 'config';
      const bConfig = b.slug?.toLowerCase() === 'config';

      if (aConfig && !bConfig) return 1;
      if (!aConfig && bConfig) return -1;

      return a.nome.localeCompare(b.nome);
    });
  });

  initials(): string {
    const nome = this.usuario()?.nome ?? 'U';
    return nome.trim().split(/\s+/).map((x: string) => x[0]).slice(0, 2).join('').toUpperCase();
  }
}
