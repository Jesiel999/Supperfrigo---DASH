import { Component, input } from '@angular/core';
import { MaioresDevedores } from '../../models/financeiro/financeiro.models';

type LinhaBarra = MaioresDevedores & { chave?: string; valorMonetarioSecundario?: number | null };
const formatoMonetario = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

@Component({
  selector: 'app-top-devedores-bar',
  standalone: true,
  imports: [],
  template: `
    <div class="bar-list">

      @for (item of data(); track item.chave ?? item.nome; let i = $index) {

        <div class="bar-row" [class.com-valor-secundario]="item.valorMonetarioSecundario !== undefined">

          <div class="bar-label">
            <span class="rank">#{{ i + 1 }}</span>

            <span
              class="nome"
              [title]="item.nome">
              {{ item.nome }}
            </span>
          </div>

          <div class="bar-track">

            <div
              class="bar-fill"
              [style.width.%]="item.percentual"
              [style.background]="getBarColor(i)"
            ></div>

          </div>

          <div class="bar-values">

            <span
              class="valor"
              [style.color]="getValueColor(i)">
              {{ formatarValor(item.valor) }}
            </span>

            @if (item.valorMonetarioSecundario !== undefined) {
              <span class="valor-secundario" title="Custo total">
                {{ item.valorMonetarioSecundario === null ? 'Não informado' : formatarMoeda(item.valorMonetarioSecundario) }}
              </span>
            }

            @if (showDays()) {
              <span class="qtd">
                {{ item.diasAtrasoMedio }} Dias
              </span>
            }

            @if (showPercentage()) {
              <span class="pct">
                {{ item.percentual.toFixed(1) }}%
              </span>
            }

          </div>

        </div>

      } @empty {

        <div class="empty">
          Sem dados.
        </div>

      }

    </div>
  `,

  styles: [`
    :host {
      display: block;
      container-type: inline-size;
      width: 100%;
      min-width: 0;
    }

    .bar-list {
      display: flex;
      flex-direction: column;
      gap: 12px;
      width: 100%;
      min-width: 0;
      max-height: 350px;
      overflow-y: auto;
      overflow-x: hidden;
      padding: 4px 6px 4px 0;
      box-sizing: border-box;
    }

    .bar-row {
      display: grid;
      grid-template-columns:
        minmax(0, 30%)
        minmax(40px, 1fr)
        max-content;
      align-items: center;
      gap: 10px;
      width: 100%;
      min-width: 0;
      box-sizing: border-box;
    }

    .valor-secundario { color: var(--muted); font-size: 11px; white-space: nowrap; }

    .bar-label {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .rank {
      flex: 0 0 22px;
      width: 22px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      color: var(--muted);
    }

    .nome {
      flex: 1;
      min-width: 0;
      color: var(--text);
      white-space: normal;
      overflow-wrap: anywhere;
      line-height: 1.4;
      font-size: 13px;
    }

    .bar-track {
      width: 100%;
      min-width: 0;
      height: 8px;
      background: var(--tint-3);
      border-radius: 4px;
      overflow: hidden;
      justify-self: stretch;
    }

    .bar-fill {
      height: 100%;
      border-radius: 4px;
      transition: width .4s ease, background .3s ease;
    }

    .bar-values {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      min-width: 0;
      width: 100%;
    }

    .valor {
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .qtd,
    .pct {
      font-family: 'JetBrains Mono', monospace;
      font-size: 10px;
      color: var(--muted);
      text-align: right;
      white-space: nowrap;
    }

    .qtd {
      min-width: 42px;
    }

    .pct {
      min-width: 36px;
    }

    .empty {
      text-align: center;
      color: var(--muted);
      font-size: 12px;
      padding: 20px 0;
    }

    @container (max-width: 600px) {
      .bar-row { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 8px; }
      .bar-values { gap: 6px; }
      .bar-track { grid-column: 1 / -1; grid-row: 2; }
    }

    @container (max-width: 390px) {
      .bar-row { grid-template-columns: minmax(0, 1fr); }
      .bar-values { flex-wrap: wrap; justify-content: flex-start; padding-left: 28px; }
    }
  `],
})
export class TopDevedoresBarComponent {

  readonly data =
    input.required<LinhaBarra[]>();

  readonly valueColors =
    input<string[]>([]);

  readonly showDays =
    input<boolean>(true);

  readonly showPercentage =
    input<boolean>(true);

  readonly valueFormat =
    input<'currency' | 'quantity'>('currency');

  readonly barColors =
    input<string[]>([]);

  protected getBarColor(index: number): string {
    const colors = this.barColors();

    return colors[index % colors.length] ?? 'var(--info)';
  }

  protected getValueColor(index: number): string {
    const colors = this.valueColors();

    return colors[index % colors.length] ?? 'var(--text-strong)';
  }

  protected formatarValor(v: number): string {
    if (this.valueFormat() === 'quantity') {
      return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
    }

    if (v >= 1_000_000) {
      return `R$ ${(v / 1_000_000).toFixed(1)}M`;
    }

    return v.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL'
    });
  }

  protected formatarMoeda(valor: number): string {
    return formatoMonetario.format(valor);
  }
}
