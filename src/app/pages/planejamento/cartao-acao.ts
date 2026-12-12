import { CommonModule } from '@angular/common';
import { Component, input } from '@angular/core';

interface DadosAcao {
  o_que: string;
  por_que: string;
  onde: string;
  como: string;
  responsavel_texto: string;
  quando_inicio: string;
  quando_fim: string;
  progresso_pct: number;
  status: string;
  custo_previsto: number;
  custo_realizado: number;
  despesa_prevista: number;
  despesa_realizada: number;
}

@Component({
  selector: 'app-cartao-acao',
  imports: [CommonModule],
  template: `
    @if (acao(); as item) {
      <details class="cartao">
        <summary>
          <span class="cabecalho">
            <strong>{{ item.o_que }}</strong>
            <span class="metadados">{{ item.responsavel_texto }} · {{ trimestre() }} · {{ item.quando_fim | date:'dd/MM/yyyy' }}</span>
            <span class="avanco">
              <progress max="100" [value]="item.progresso_pct" aria-label="Avanço da ação"></progress>
              <strong>{{ item.progresso_pct | number:'1.0-1' }}%</strong>
            </span>
          </span>
          <span class="situacao" [attr.data-status]="item.status">{{ situacao() }}</span>
        </summary>
        <div class="conteudo">
          <dl>
            <div><dt>O quê</dt><dd>{{ item.o_que }}</dd></div>
            <div><dt>Por quê</dt><dd>{{ item.por_que }}</dd></div>
            <div><dt>Onde</dt><dd>{{ item.onde }}</dd></div>
            <div><dt>Quando</dt><dd>{{ item.quando_inicio | date:'dd/MM/yyyy' }} a {{ item.quando_fim | date:'dd/MM/yyyy' }}</dd></div>
            <div><dt>Quem</dt><dd>{{ item.responsavel_texto }}</dd></div>
            <div><dt>Como</dt><dd>{{ item.como }}</dd></div>
            <div class="financeiro">
              <dt>Quanto</dt>
              <dd>Custo: {{ item.custo_previsto | currency:'BRL' }} previsto · {{ item.custo_realizado | currency:'BRL' }} realizado</dd>
              <dd>Despesa: {{ item.despesa_prevista | currency:'BRL' }} prevista · {{ item.despesa_realizada | currency:'BRL' }} realizada</dd>
            </div>
          </dl>
          <ng-content />
        </div>
      </details>
    }
  `,
  styles: [`
    :host{display:block}
    .cartao{border:1px solid var(--border);border-radius:12px;background:var(--surface);margin-top:10px;overflow:hidden}
    summary{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px;cursor:pointer}
    summary::after{content:'›';font-size:22px;color:var(--muted);transition:transform .2s}
    details[open]>summary::after{transform:rotate(90deg)}
    .cabecalho{flex:1;display:grid;gap:4px;min-width:0;overflow-wrap:anywhere}
    summary strong{color:var(--text);font-size:15px}
    .metadados,dt{color:var(--text-secondary,var(--muted));font-size:12px}
    .situacao{color:var(--text);padding:3px 9px;border:1px solid var(--border);border-radius:20px;font-size:12px;white-space:nowrap}
    [data-status='em_andamento']{color:var(--info,#38bdf8)}
    [data-status='pausado']{color:var(--warn,#fb923c)}
    [data-status='concluido']{color:var(--pos,#34d399)}
    .avanco{display:flex;align-items:center;gap:10px;max-width:280px;font-size:13px}
    progress{width:100%;height:8px;accent-color:var(--pos,#34d399)}
    .conteudo{padding:0 14px 14px}
    dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;margin:0 0 12px}
    dl div{padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--card)}
    .financeiro{grid-column:1 / -1}
    dt{font-weight:650;margin-bottom:3px}
    dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--text)}
    @media(max-width:480px){summary{align-items:flex-start}.situacao{white-space:normal;text-align:center}}
  `],
})
export class CartaoAcaoComponent {
  readonly acao = input.required<DadosAcao>();
  readonly trimestre = input.required<string>();
  readonly situacao = input.required<string>();
}
