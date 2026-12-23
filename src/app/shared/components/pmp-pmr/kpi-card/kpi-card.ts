import { IconComponent } from '../../icon/icon';
import { Component, input, computed } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { LOCALE_ID } from '@angular/core';

export type KpiVariant = 'danger' | 'warning' | 'info' | 'success';

@Component({
  selector: 'app-kpi-card',
  imports: [CurrencyPipe, DecimalPipe, IconComponent],
  providers: [
    { provide: LOCALE_ID, useValue: 'pt-BR' }
  ],
  template: `
    <div class="kpi-card" [class]="variant()">
      <div class="kpi-top">
        <span class="kpi-label">{{ label() }}</span>
        <div class="kpi-icon"><app-icon [name]="icon()" /></div>
      </div>

      <div class="kpi-value">
        @if (isCurrency()) {
          {{ value() | currency:'BRL':'symbol':'1.0-0' }}
        } @else {
          {{ value() | number:'1.0-0' }}
        }
      </div>

      <div class="kpi-delta" [class]="deltaClass()">
        {{ deltaPrefix() }} {{ Math.abs(delta()) | number:'1.1-1' }}% vs período anterior
      </div>
    </div>
  `,
  styleUrl: '../../kpi-card/kpi-card.scss',
})
export class KpiCardComponent {
  readonly label      = input.required<string>();
  readonly value      = input.required<number>();
  readonly icon       = input.required<string>();
  readonly variant    = input.required<KpiVariant>();
  readonly delta      = input.required<number>();
  readonly isCurrency = input<boolean>(true);

  protected readonly Math = Math;

  protected readonly deltaClass = computed(() =>
    this.delta() === 0 ? 'delta-neutral' : this.delta() > 0 ? 'kpi-delta delta-down' : 'kpi-delta delta-up'
  );

  protected readonly deltaPrefix = computed(() =>
    this.delta() === 0 ? '' : this.delta() > 0 ? '▲ +' : '▼'
  );
}
