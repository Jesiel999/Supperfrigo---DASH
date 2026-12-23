import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { HelpItem } from '../../models/config.models';
import { IconComponent } from '../icon/icon';

@Component({
  selector: 'app-dashboard-help',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="help-btn" [title]="rotulo()" [attr.aria-label]="'Ajuda de ' + painel()"
            aria-haspopup="dialog" (click)="modal.showModal()">?</button>
    <dialog #modal class="help-modal" [attr.aria-label]="titulo()" (click)="$event.target === modal && modal.close()">
      <header class="help-header">
        <div>
          <div class="help-badge">{{ painel() }}</div>
          <h2>{{ titulo() }}</h2>
          <p>{{ descricao() }}</p>
        </div>
        <button type="button" class="close-btn" autofocus aria-label="Fechar ajuda" (click)="modal.close()">
          <app-icon name="close" />
        </button>
      </header>
      <div class="help-body" tabindex="0" role="region" aria-label="Indicadores">
        @for (item of itens(); track item.titulo) {
          <article class="help-card">
            <h3>{{ item.titulo }}</h3>
            <p>{{ item.descricao }}</p>
          </article>
        }
      </div>
      <footer class="help-footer">
        <div class="footer-info"><strong>Dica</strong><span>{{ dica() }}</span></div>
        <button type="button" class="btn-entendi" (click)="modal.close()">Entendi</button>
      </footer>
    </dialog>
  `,
})
export class DashboardHelpComponent {
  readonly itens = input.required<HelpItem[]>();
  readonly painel = input.required<string>();
  readonly rotulo = input.required<string>();
  readonly titulo = input.required<string>();
  readonly descricao = input.required<string>();
  readonly dica = input.required<string>();
}
