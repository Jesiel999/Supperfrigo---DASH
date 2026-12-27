import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, computed, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LOCALE_ID } from '@angular/core';
import { SerieLinha } from '../../models/graficos.models';
import { ValueFormatterFactory } from '../../formaters/value-formaters';
import { ChartGeometry } from '../charts/chart-geometry';
import { LinePathBuilder } from '../charts/line-path-builder';
import { MultiSelectFilterComponent, FiltroOpcao } from '../multi-select-filter/pessoa_filter';

interface PontoHover {
  data: string;
  serieId: string;
  serieLabel: string;
  serieCor: string;
  valor: number;
  formatador: 'currency' | 'number' | 'percent';
}

const EIXO_FINANCEIRO = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const EIXO_NUMERICO = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 2 });

@Component({
  selector: 'app-line-chart',
  imports: [CommonModule, MultiSelectFilterComponent],
  providers: [{ provide: LOCALE_ID, useValue: 'pt-BR' }],
  template: `
    <!-- Seletor de séries: só aparece quando o gráfico habilita [seletorSeries]="true" -->
    @if (seletorSeries()) {
      <div class="toolbar-series">
        <app-multi-select-filter
          [label]="rotuloSeletor()"
          icon="🔎"
          [opcoes]="opcoesSeletor()"
          [selecionados]="selecionadosNumeros()"
          [mostrarId]="false"
          [rotuloVazio]="'Top ' + limitePadrao() + ' automático'"
          (toggleId)="aoAlternarOpcao($event)"
          (toggleTodasEvt)="aoAlternarTodas()"
        />
        @if (excedeuLimite()) {
          <span class="nota-series">Mostrando {{ selecionadas().length }} de {{ selecionadosNumeros().size }} selecionadas (limite do gráfico)</span>
        }
      </div>
    }

    <!-- Legenda clicável: clique para remover/restaurar a série (só quando há mais de uma) -->
    @if (selecionadas().length > 1) {
      <div class="legend">
        @for (s of selecionadas(); track s.id) {
          <button
            type="button"
            class="legend-item"
            [class.off]="estaOculta(s.id)"
            [attr.aria-pressed]="!estaOculta(s.id)"
            [title]="estaOculta(s.id) ? 'Clique para exibir novamente' : 'Clique para remover do gráfico'"
            (click)="alternarSerie(s.id)"
          >
            <span class="legend-dot" [style.background]="s.cor"></span>
            {{ s.label }}
          </button>
        }
      </div>
    }

    <div class="chart-wrap" #grafico>
      @if (!temPontos() || !visiveis().length) {
        <p class="empty" role="status">{{ visiveis().length || !selecionadas().length
          ? 'Sem dados para o período selecionado.' : 'Selecione uma série na legenda para exibir o gráfico.' }}</p>
      } @else {
      <svg
        class="chart-svg"
        [attr.viewBox]="viewBox()" role="group" tabindex="0"
        aria-label="Evolução no período. Use as setas esquerda e direita para consultar os valores."
        (keydown)="navegar($event)" (blur)="onMouseLeave()"
        preserveAspectRatio="none"
        (pointermove)="onMouseMove($event)" (pointerdown)="onMouseMove($event)"
        (mouseleave)="onMouseLeave()" (pointercancel)="onMouseLeave()"
      >
        @for (gridY of gridLines(); track $index) {
          <line [attr.x1]="paddingLeft" [attr.y1]="gridY.y"
                [attr.x2]="width() - paddingRight" [attr.y2]="gridY.y"
                class="grid-line" stroke-width="1"/>
          <text [attr.x]="paddingLeft - 4" [attr.y]="gridY.y + 3"
                class="axis-text" font-size="11" font-family="JetBrains Mono"
                text-anchor="end">{{ gridY.label }}</text>
        }

        <!-- Linha do zero, destacada, só aparece quando há valores negativos -->
        @if (minVal() < 0) {
          <line [attr.x1]="paddingLeft" [attr.y1]="zeroY()"
                [attr.x2]="width() - paddingRight" [attr.y2]="zeroY()"
                class="zero-line" stroke-width="1" stroke-dasharray="4,4"/>
        }

        <!-- Área preenchida só na primeira série VISÍVEL (a "principal") -->
        @if (visiveis()[0]; as principal) {
          <defs>
            <linearGradient [attr.id]="'area-' + principal.id" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" [attr.stop-color]="principal.cor" stop-opacity=".25"/>
              <stop offset="100%" [attr.stop-color]="principal.cor" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path [attr.d]="areasPorSerie().get(principal.id)" [attr.fill]="'url(#area-' + principal.id + ')'"/>
        }

        <!-- Uma <path> por série visível; clicar na linha também a remove -->
        @for (s of visiveis(); track s.id) {
          <path
            [attr.d]="linhasPorSerie().get(s.id)"
            fill="none"
            [attr.stroke]="s.cor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
          @if (selecionadas().length > 1) {
            <path
              class="hit"
              [attr.d]="linhasPorSerie().get(s.id)"
              fill="none"
              stroke="transparent"
              stroke-width="14"
              (click)="!selecionarPonto() && alternarSerie(s.id)"
            ><title>{{ s.label }} — {{ selecionarPonto() ? 'consultar período' : 'clique para remover' }}</title></path>
          }
        }


        @for (p of labelPoints(); track $index) {
          <text [attr.x]="p.x" [attr.y]="height - 4"
                class="axis-text" font-size="11" font-family="JetBrains Mono"
                [attr.text-anchor]="p.ultimo ? 'end' : 'middle'">{{ p.label }}</text>
        }

        @if (hoverIndex() !== null) {
          @for (s of visiveis(); track s.id) {
            @let valor = s.pontos[hoverIndex()!]?.valor;
            @if (valor != null) {
              <circle [attr.cx]="getX(hoverIndex()!)" [attr.cy]="getY(valor)"
                r="4" [attr.fill]="s.cor" class="dot-ring" stroke-width="1.5" pointer-events="none" />
            }
          }
        }
      </svg>
      }
    </div>

    @if (hoverPontos().length) {
      <div class="tooltip" role="status"
          [style.left.px]="tooltip().x" [style.top.px]="tooltip().y">
        <div class="title">{{ formatarData(hoverData()) }}</div>
        @for (h of hoverPontos(); track h.serieId) {
          <div class="row">
            <span><span class="dot" [style.background]="h.serieCor"></span>{{ h.serieLabel }}</span>
            <b>{{ formatarValor(h.valor, h.formatador) }}</b>
          </div>
        }
      </div>
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .empty { display: grid; place-items: center; height: 100%; font-size: 14px; color: var(--muted); text-align: center; }
    .chart-wrap { position: relative; width: 100%; height: 200px; }
    .chart-svg  { width: 100%; height: 100%; overflow: visible; }
    .hit { cursor: pointer; pointer-events: stroke; }
    .toolbar-series { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
    .nota-series { font-size: 11px; color: var(--muted); }
    .grid-line { stroke: var(--chart-grid); }
    .zero-line { stroke: var(--chart-zero); }
    .axis-text { fill: var(--chart-axis); }
    .dot-ring { stroke: var(--chart-dot-ring); }

    /* legenda fora da área do gráfico, quebra linha e é clicável */
    .legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 10px; }
    .legend-item {
      display: inline-flex; align-items: center; gap: 6px; min-width: 0;
      font-size: 13px; min-height: 32px; color: var(--text); overflow-wrap: anywhere; text-align: left;
      background: transparent; border: 1px solid transparent; border-radius: 6px;
      padding: 2px 6px; cursor: pointer; font-family: inherit;
      transition: background .15s, opacity .15s;
    }
    .legend-item:hover { background: var(--tint-2); }
    .legend-item.off { color: var(--muted); text-decoration: line-through; }
    .legend-item.off .legend-dot { opacity: .45; }
    .legend-dot  { width: 8px; height: 8px; border-radius: 50%; display: inline-block; flex-shrink: 0; }

    .tooltip {
      position: fixed;
      transform: translate(0, -50%);
      width: min(250px, calc(100vw - 16px));
      max-height: calc(100dvh - 16px);
      padding: 10px 12px;
      background: var(--surface);
      border: 1px solid var(--border-strong);
      box-shadow: var(--shadow-popover);
      border-radius: var(--radius-control);
      font-size: 13px;
      z-index: 150;
      pointer-events: none;
      overflow-wrap: anywhere;
    }
    .tooltip .title { font-weight: 600; margin-bottom: 6px; color: var(--text-strong); }
    .tooltip .row { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      font-size: 12px; color: var(--muted); margin-top: 4px; }
    .tooltip .row .dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; margin-right: 5px; }
    .tooltip .row b { color: var(--text-strong); font-family: var(--font-number); }
  `],
})
export class LineChartComponent {
  readonly series = input.required<SerieLinha[]>();

  /**
   * Habilita o seletor de séries (multi-select). Desligado por padrão: só os gráficos que
   * precisam escolher o que analisar ligam isso, ex.: <app-line-chart [series]="..." [seletorSeries]="true" />
   * Sem nada escolhido, mostra as `limitePadrao` maiores séries.
   */
  readonly seletorSeries = input<boolean>(false);
  readonly limitePadrao = input<number>(5);
  readonly rotuloSeletor = input<string>('Séries');
  /** true = a lista do seletor mostra "id | nome" (ex.: "3.3.1.01 | Aluguel"), como no filtro de pessoas. */
  readonly idNaOpcao = input<boolean>(false);
  readonly eixoPercentual = input(false);
  readonly eixoNumerico = input(false);
  readonly selecionarPonto = input(false);

  private static readonly LIMITE_MAX = 12;

  private readonly idsEscolhidos = signal<ReadonlySet<string>>(new Set());

  /** Séries da maior para a menor (soma do valor absoluto). */
  private readonly ranqueadas = computed((): SerieLinha[] => {
    const total = (s: SerieLinha) => s.pontos.reduce((a, p) => a + Math.abs(p.valor ?? 0), 0);
    return [...this.series()].sort((a, b) => total(b) - total(a));
  });

  /** O multi-select trabalha com id numérico: usamos a posição no ranking (1, 2, 3…). */
  protected readonly opcoesSeletor = computed((): FiltroOpcao[] =>
    this.ranqueadas().map((s, i) => ({ id: i + 1, nome: this.idNaOpcao() ? `${s.id} | ${s.label}` : s.label }))
  );

  protected readonly selecionadosNumeros = computed(() => {
    const escolhidos = this.idsEscolhidos();
    const ids = new Set<number>();
    this.ranqueadas().forEach((s, i) => { if (escolhidos.has(s.id)) ids.add(i + 1); });
    return ids;
  });

  /** Séries que o gráfico mostra (antes dos cliques de "remover"). */
  protected readonly selecionadas = computed((): SerieLinha[] => {
    if (!this.seletorSeries()) return this.series();
    const escolhidos = this.idsEscolhidos();
    if (escolhidos.size === 0) return this.ranqueadas().slice(0, this.limitePadrao());
    return this.ranqueadas().filter(s => escolhidos.has(s.id)).slice(0, LineChartComponent.LIMITE_MAX);
  });

  protected readonly excedeuLimite = computed(() =>
    this.seletorSeries() && this.selecionadosNumeros().size > LineChartComponent.LIMITE_MAX
  );

  protected aoAlternarOpcao(id: number): void {
    const serie = this.ranqueadas()[id - 1];
    if (!serie) return;
    const nova = new Set(this.idsEscolhidos());
    nova.has(serie.id) ? nova.delete(serie.id) : nova.add(serie.id);
    this.idsEscolhidos.set(nova);
  }

  /** Mesmo padrão do filtro de pessoas: todas marcadas → limpa; senão marca todas. */
  protected aoAlternarTodas(): void {
    const todas = this.ranqueadas();
    const atual = this.idsEscolhidos();
    this.idsEscolhidos.set(atual.size > 0 && atual.size === todas.length ? new Set() : new Set(todas.map(s => s.id)));
  }

  private readonly grafico = viewChild.required<ElementRef<HTMLElement>>('grafico');
  protected readonly width = signal(640);
  protected readonly height = 200;
  protected readonly paddingLeft = 70;
  protected readonly paddingRight = 12;
  protected readonly paddingTop = 10;
  protected readonly paddingBottom = 24;
  protected readonly viewBox = computed(() => `0 0 ${this.width()} ${this.height}`);
  private readonly geometry = computed(() => new ChartGeometry(
    this.width(), this.height, this.paddingLeft, this.paddingRight, this.paddingTop, this.paddingBottom,
  ));
  private readonly pathBuilder = computed(() => new LinePathBuilder(this.geometry()));

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const observer = new ResizeObserver(([entrada]) => {
        if (entrada.contentRect.width) this.width.set(Math.round(entrada.contentRect.width));
      });
      observer.observe(this.grafico().nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  // ─── Séries removidas pelo usuário (clique na legenda ou na linha) ───
  protected readonly ocultas = signal<ReadonlySet<string>>(new Set());

  protected readonly visiveis = computed(() =>
    this.selecionadas().filter(s => !this.ocultas().has(s.id))
  );

  protected readonly temPontos = computed(() =>
    this.visiveis().some(serie => serie.pontos.some(p => p.valor !== null))
  );

  protected estaOculta(id: string): boolean {
    return this.ocultas().has(id);
  }

  /** Remove a série do gráfico (ou a restaura, se já estava removida). */
  protected alternarSerie(id: string): void {
    if (this.selecionadas().length < 2) return; // com uma só série não há como restaurar
    const nova = new Set(this.ocultas());
    nova.has(id) ? nova.delete(id) : nova.add(id);
    this.ocultas.set(nova);
    this.hoverIndex.set(null);
  }

  // ─── Escala cobre [min, max] das séries VISÍVEIS (remover uma série reescala o gráfico) ───
  private readonly faixa = computed(() => {
    if (this.eixoPercentual()) return { min: 0, max: 100 };
    const todos = this.visiveis().flatMap(s => s.pontos.map(p => p.valor).filter(v => v !== null));
    const min = Math.min(...todos, 0);
    let max = Math.max(...todos, 0);
    if (max === min) max = min + 1; // evita divisão por zero na escala
    return { min, max };
  });

  protected readonly minVal = computed(() => this.faixa().min);
  protected readonly maxVal = computed(() => this.faixa().max);

  protected readonly zeroY = computed(() =>
    this.geometry().toY(0, this.minVal(), this.maxVal())
  );

  protected readonly gridLines = computed(() => {
    const steps = this.eixoPercentual() ? [0, .25, .5, .75, 1] : [0, 0.33, 0.66, 1];
    const min = this.minVal();
    const max = this.maxVal();
    return steps.map(s => {
      const valor = min + (max - min) * s;
      return {
        y: this.geometry().toY(valor, min, max),
        label: this.eixoPercentual() ? Math.round(valor) + '%'
          : (this.eixoNumerico() ? EIXO_NUMERICO : EIXO_FINANCEIRO).format(valor),
      };
    });
  });

  protected readonly linhasPorSerie = computed(() => {
    const min = this.minVal();
    const max = this.maxVal();
    const mapa = new Map<string, string>();
    this.visiveis().forEach(s => mapa.set(s.id, this.pathBuilder().buildLine(s.pontos, min, max)));
    return mapa;
  });

  protected readonly areasPorSerie = computed(() => {
    const min = this.minVal();
    const max = this.maxVal();
    const mapa = new Map<string, string>();
    this.visiveis().forEach(s => mapa.set(s.id, this.pathBuilder().buildArea(s.pontos, min, max)));
    return mapa;
  });

  // O eixo X usa sempre a 1ª série (mesmos pontos em todas), independente de estar visível
  protected readonly labelPoints = computed(() => {
    const principal = this.series()[0];
    if (!principal) return [];
    const pts = principal.pontos;
    if (!pts.length) return [];
    const limite = Math.max(2, Math.floor(this.geometry().chartW / 110));
    const count = Math.min(pts.length, limite);
    let anterior = -Infinity;
    return Array.from({ length: count }, (_, n) => {
      const i = Math.round(n * (pts.length - 1) / Math.max(1, count - 1));
      return { x: this.geometry().toX(i, pts.length), label: this.formatarData(pts[i].data), ultimo: count > 1 && n === count - 1 };
    }).filter(({ x, ultimo }, i) => {
      if (i && !ultimo && (x - anterior < 82 || this.width() - this.paddingRight - x < 115)) return false;
      anterior = x;
      return true;
    });
  });

  protected getX(index: number): number {
    const total = this.series()[0]?.pontos.length ?? 0;
    return this.geometry().toX(index, total);
  }
  protected getY(value: number): number {
    return this.geometry().toY(value, this.minVal(), this.maxVal());
  }

  readonly hoverIndex = signal<number | null>(null);
  readonly tooltip = signal({ x: 0, y: 0 });

  protected readonly hoverData = computed(() => {
    const idx = this.hoverIndex();
    if (idx === null) return '';
    return this.series()[0]?.pontos[idx]?.data ?? '';
  });

  protected readonly hoverPontos = computed((): PontoHover[] => {
    const idx = this.hoverIndex();
    if (idx === null) return [];
    return this.visiveis().flatMap(s => {
      const ponto = s.pontos[idx];
      if (!ponto || ponto.valor === null) return [];
      return [{ data: ponto.data, serieId: s.id, serieLabel: s.label, serieCor: s.cor,
        valor: ponto.valor, formatador: s.formatador }];
    });
  });

  onMouseMove(event: MouseEvent) {
    const svg = event.currentTarget as SVGSVGElement;
    const rect = svg.getBoundingClientRect();
    const x = event.clientX - rect.left;

    const total = this.series()[0]?.pontos.length ?? 0;
    if (!total) return;

    const scaleX = rect.width / this.width();
    const chartWidth = this.geometry().chartW;
    const relativeX = (x / scaleX) - this.paddingLeft;
    const ratio = relativeX / chartWidth;
    const rawIndex = ratio * (total - 1);

    const left = Math.floor(rawIndex);
    const right = Math.ceil(rawIndex);
    const index = (rawIndex - left < right - rawIndex) ? left : right;
    this.hoverIndex.set(Math.max(0, Math.min(index, total - 1)));

    this.posicionarTooltip(event.clientX, event.clientY);
  }

  navegar(event: KeyboardEvent): void {
    if (event.key === 'Escape') { this.onMouseLeave(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const ultimo = (this.series()[0]?.pontos.length ?? 0) - 1;
    if (ultimo < 0) return;
    event.preventDefault();
    const passo = event.key === 'ArrowRight' ? 1 : -1;
    const atual = this.hoverIndex() ?? (passo > 0 ? -1 : ultimo + 1);
    const i = event.key === 'Home' ? 0 : event.key === 'End' ? ultimo : Math.max(0, Math.min(ultimo, atual + passo));
    this.hoverIndex.set(i);
    const rect = this.grafico().nativeElement.getBoundingClientRect();
    this.posicionarTooltip(rect.left + this.getX(i), rect.top + rect.height / 2);
  }

  private posicionarTooltip(x: number, y: number) {
    const largura = Math.min(250, window.innerWidth - 16);
    const metade = Math.min(26 + this.hoverPontos().length * 14, window.innerHeight / 2 - 8);
    const direita = x + 16 + largura <= window.innerWidth - 8;
    this.tooltip.set({
      x: direita ? x + 16 : Math.max(8, x - 16 - largura),
      y: Math.max(metade + 8, Math.min(y, window.innerHeight - metade - 8)),
    });
  }

  onMouseLeave() {
    this.hoverIndex.set(null);
  }

  formatarData(data: string): string {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return data;
    const [ano, mes, dia] = data.split('-');
    return `${dia}/${mes}/${ano}`;
  }

  protected formatarValor(valor: number, formatador: 'currency' | 'number' | 'percent'): string {
    return ValueFormatterFactory.get(formatador).format(valor);
  }
}
