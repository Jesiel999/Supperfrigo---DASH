import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { PreferenciaTema, ThemeService } from '../../config/theme.service';
import { IconComponent } from '../icon/icon';

@Component({
  selector: 'app-theme-toggle',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="tt" role="radiogroup" aria-label="Tema da tela">
      @for (o of opcoes; track o.valor) {
        <label [title]="o.titulo">
          <input type="radio" name="tema" [attr.aria-label]="o.titulo"
                 [checked]="theme.preferencia() === o.valor" (change)="theme.definir(o.valor)" />
          <span><app-icon [name]="o.icone" /><span class="rotulo">{{ o.rotulo }}</span></span>
        </label>
      }
    </div>
  `,
  styles: [`
    :host { display: flex; }
    .tt { display: flex; gap: 2px; padding: 3px; background: var(--tint-1);
      border: 1px solid var(--border); border-radius: 11px; }
    label { position: relative; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
    label > span { display: flex; align-items: center; justify-content: center; gap: 6px;
      min-width: 32px; min-height: 30px; padding: 0 9px; color: var(--muted); font-size: 12px;
      font-weight: 500; border-radius: var(--radius-control); }
    app-icon { font-size: 16px; }
    label:hover span { color: var(--text-strong); }
    input:checked + span { background: var(--accent-soft); color: var(--accent); }
    input:focus-visible + span { outline: 2px solid var(--accent); outline-offset: 1px; }
    @media (max-width: 1060px) {
      .rotulo { display: none; }
      label > span { padding: 0; min-height: 32px; }
    }
  `],
})
export class ThemeToggleComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly opcoes: { valor: PreferenciaTema; rotulo: string; icone: string; titulo: string }[] = [
    { valor: 'claro', rotulo: 'Claro', icone: 'sun', titulo: 'Tema claro' },
    { valor: 'sistema', rotulo: 'Sistema', icone: 'display', titulo: 'Seguir o tema do dispositivo' },
    { valor: 'escuro', rotulo: 'Escuro', icone: 'moon', titulo: 'Tema escuro' },
  ];
}
