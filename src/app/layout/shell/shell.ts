import { CdkScrollable } from '@angular/cdk/scrolling';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject, input, linkedSignal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from '../sidebar/sidebar';
import { TopbarComponent } from '../topbar/topbar';
import { AuthService } from '../../auth/services/auth.service';

@Component({
  selector: 'app-shell',
  imports: [CdkScrollable, RouterOutlet, SidebarComponent, TopbarComponent],
  template: `
    <div class="shell">
      @if (!compacto().matches || sidebarOpen()) {
        <app-sidebar
          [usuario]="auth.usuario()"
          [open]="sidebarOpen()"
          (sair)="auth.logout()"
          (fechar)="sidebarOpen.set(false)"
        />
      }
      <div class="shell-main" [inert]="sidebarOpen()">
        <app-topbar [comFiltro]="comFiltro()" [menuAberto]="sidebarOpen()"
                    (menuToggle)="sidebarOpen.set(true)" />
        <main class="shell-content" cdkScrollable>
          <router-outlet />
        </main>
      </div>
    </div>
  `,
  styles: [`
    .shell { display: flex; height: 100vh; height: 100dvh; overflow: hidden; background: var(--bg); }
    .shell-main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .shell-content { flex: 1; min-height: 0; overflow: auto; padding: var(--page-gutter); }
  `],
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
  readonly comFiltro = input(true);
  protected readonly compacto = toSignal(inject(BreakpointObserver).observe('(max-width: 900px)'), { requireSync: true });
  readonly sidebarOpen = linkedSignal({ source: this.compacto, computation: () => false });
}
