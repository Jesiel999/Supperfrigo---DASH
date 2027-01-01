import { Component, input, computed, output } from '@angular/core';
import { FaixaAtraso } from '../../models/financeiro/financeiro.models';

interface DonutSegment extends FaixaAtraso {
  dasharray: string;
  dashoffset: string;
}

@Component({
  selector: 'app-donut-chart',
  imports: [],
  template: `
    <div class="donut-wrap">
      <svg class="donut-svg" width="120" height="120" viewBox="0 0 120 120">

        <circle cx="60" cy="60" r="42" fill="none"
                stroke="var(--tint-3)" stroke-width="20"/>

        @for (seg of segments(); track seg.label) {
          <circle cx="60" cy="60" r="42" fill="none"
                  [attr.stroke]="seg.cor"
                  stroke-width="20"
                  [attr.stroke-dasharray]="seg.dasharray"
                  [attr.stroke-dashoffset]="seg.dashoffset"
                  transform="rotate(-90 60 60)" [class.acionavel]="interativo()"
                  (click)="interativo() && selecionar.emit(seg.label)"/>
        }

        <text
          x="60"
          y="56"
          text-anchor="middle"
          font-size="14"
          font-weight="700"
          font-family="Outfit"
          class="donut-value"
        >
          {{ totalClientes() }}
        </text>

        <text
          x="60"
          y="68"
          text-anchor="middle"
          font-size="10"
          font-family="Outfit"
          class="donut-label"
        >
          {{ rotuloTotal() }}
        </text>
      </svg>

      <div class="donut-legend">
        @for (seg of segments(); track seg.label) {
          <div class="legend-row">
            @if (interativo()) {
              <button type="button" class="legend-label acionavel" (click)="selecionar.emit(seg.label)">
                <span class="dot" [style.background]="seg.cor"></span>{{ seg.label }}
              </button>
            } @else {
              <div class="legend-label">
                <span class="dot" [style.background]="seg.cor"></span>
                {{ seg.label }}
              </div>
            }
            <span class="pct">{{ interativo() ? percentual.format(seg.percentual) : seg.percentual }}%</span>
          </div>
        } @empty {
          <span class="empty">Sem dados para exibir.</span>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .donut-wrap { display: flex; align-items: center; flex-wrap: wrap; justify-content: center; gap: 16px; }
    .donut-value { fill: var(--text-strong); }
    .donut-label { fill: var(--muted); }
    .donut-svg { flex: none; }
    .acionavel { cursor: pointer; }
    button.acionavel { border: 0; padding: 0; background: none; font: inherit; color: inherit; text-align: left; }
    button.acionavel:hover { text-decoration: underline; }
    .donut-legend { flex: 1 1 165px; min-width: 0; font-size: 13px; }
    .legend-row {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 8px 0; border-bottom: 1px solid var(--border);
    }
    .legend-row:last-child { border-bottom: none; }
    .legend-label { display: flex; align-items: center; gap: 8px; overflow-wrap: anywhere; }
    .dot { width: 10px; height: 10px; border-radius: 50%; flex: none; }
    .pct { font: 500 13px var(--font-number); color: var(--text-strong); }
    .empty { color: var(--muted); }
  `],
})
export class DonutChartComponent {
  protected readonly percentual = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  readonly interativo = input(false);
  readonly rotuloTotal = input('Total');
  readonly selecionar = output<string>();
  readonly faixas         = input.required<FaixaAtraso[]>();
  readonly totalClientes  = input<number>(0);

  private readonly circumference = 2 * Math.PI * 42;

  protected readonly segments = computed<DonutSegment[]>(() => {
    let offset = 0;
    return this.faixas().map((f) => {
      const dash = (f.percentual / 100) * this.circumference;
      const seg: DonutSegment = {
        ...f,
        dasharray : `${dash.toFixed(1)} ${this.circumference.toFixed(1)}`,
        dashoffset: `-${offset.toFixed(1)}`,
      };
      offset += dash;
      return seg;
    });
  });
}
