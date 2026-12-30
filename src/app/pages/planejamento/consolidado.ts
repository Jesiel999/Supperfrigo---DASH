import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { CartaoAcaoComponent } from './cartao-acao';
import { simboloMeta, situacaoMeta } from './metas';
import type { PlanDetail } from './planejamento';

type PlanoDeOrigem = Pick<PlanDetail,
  'planejamento_id' | 'titulo' | 'objetivos' | 'metas' | 'swot' | 'retrospectiva' | 'retrospectiva_confirmada'
> & { escopo_id: number; escopo_nome: string; caminho: string };

export interface PlanejamentoConsolidado {
  escopo_id: number;
  escopo_nome: string;
  escopo_tipo: 'grupo' | 'empresa';
  ano: number;
  totais: {
    objetivos: number; metas: number; kpis: number; acoes: number; tarefas: number;
    swot: number; retrospectiva: number; progresso_pct: number;
  };
  planos: PlanoDeOrigem[];
}

@Component({
  selector: 'app-planejamento-consolidado',
  imports: [CommonModule, CartaoAcaoComponent],
  template: `
    @let dados = consolidado();
    <div class="totais">
      <div><span>Objetivos</span><strong>{{ dados.totais.objetivos }}</strong></div>
      <div><span>Metas</span><strong>{{ dados.totais.metas }}</strong></div>
      <div><span>Indicadores</span><strong>{{ dados.totais.kpis }}</strong></div>
      <div><span>Ações e etapas</span><strong>{{ dados.totais.acoes }} / {{ dados.totais.tarefas }}</strong></div>
      <div><span>Avanço dos objetivos</span><strong>{{ dados.totais.progresso_pct | number:'1.0-2' }}%</strong></div>
    </div>
    @if (dados.planos.length) {
      <nav aria-label="Seções do consolidado">
        @for (secao of secoes; track secao) {
          <button type="button" [attr.aria-pressed]="ativa === secao" (click)="ativa = secao">{{ secao }}</button>
        }
      </nav>
      @for (plano of dados.planos; track plano.planejamento_id) {
        <article>
          <header>
            <div><h3>{{ plano.escopo_nome }}</h3><p>{{ plano.caminho }} · {{ plano.titulo }}</p></div>
            <button type="button" (click)="abrirOrigem.emit(plano.planejamento_id)">Abrir planejamento de origem</button>
          </header>
          @switch (ativa) {
            @case ('Objetivos e metas') {
              @for (meta of plano.metas; track meta.meta_id) {
                <details>
                  <summary>Meta · {{ meta.nome }} · {{ simboloMeta[meta.criterio] }} {{ meta.valor_anual | number:'1.0-4':'pt-BR' }} {{ meta.unidade }}
                    @if (meta.periodicidade) { · {{ situacaoMeta(meta.atingida) }} }
                  </summary>
                  @if (meta.periodicidade) {
                    <p>Lançamento {{ meta.periodicidade }} · Realizado no ano {{ (meta.valor_realizado | number:'1.0-6':'pt-BR') ?? '—' }} {{ meta.unidade }}</p>
                  }
                  <ul>
                    @for (q of meta.trimestres; track q.trimestre) {
                      <li>Q{{ q.trimestre }} · Meta {{ simboloMeta[meta.criterio] }} {{ q.valor_meta | number:'1.0-4':'pt-BR' }} {{ meta.unidade }}
                        @if (meta.periodicidade !== 'anual') {
                          · Realizado {{ (q.valor_realizado | number:'1.0-6':'pt-BR') ?? '—' }} {{ meta.unidade }}
                          @if (meta.periodicidade) { · {{ situacaoMeta(q.atingida) }} }
                        }
                      </li>
                    }
                  </ul>
                </details>
              }
              @for (objetivo of plano.objetivos; track objetivo.objetivo_id) {
                <details>
                  <summary>Objetivo · {{ objetivo.nome }} · {{ objetivo.progresso_pct | number:'1.0-2' }}%</summary>
                  @if (objetivo.descricao) { <p>{{ objetivo.descricao }}</p> }
                  <p>{{ status(objetivo.status) }}</p>
                  <ul>
                    @for (kpi of objetivo.kpis; track kpi.kpi_id) {
                      <li>{{ kpi.nome }} · Meta {{ kpi.valor_meta | number:'1.0-4' }} · Realizado {{ (kpi.valor_atual | number:'1.0-4') ?? '—' }} {{ kpi.unidade }} · {{ kpi.progresso_pct | number:'1.0-2' }}%</li>
                    } @empty { <li>Nenhum indicador cadastrado.</li> }
                  </ul>
                </details>
              }
              @if (!plano.objetivos.length && !plano.metas.length) { <p>Sem objetivos ou metas cadastrados.</p> }
            }
            @case ('5W2H e Kanban') {
              @for (objetivo of plano.objetivos; track objetivo.objetivo_id) {
                @if (objetivo.acoes.length) {
                  <h4>{{ objetivo.nome }}</h4>
                  @for (acao of objetivo.acoes; track acao.acao_id) {
                    <app-cartao-acao [acao]="acao" [trimestre]="trimestre(acao.quando_fim)" [situacao]="status(acao.status)">
                      @if (acao.tarefas.length) {
                        <ul aria-label="Etapas do Kanban">
                          @for (tarefa of acao.tarefas; track tarefa.tarefa_id) {
                            <li>
                              <strong>{{ tarefa.nome }}</strong> · {{ status(tarefa.status) }} · {{ tarefa.progresso_pct | number:'1.0-2' }}%
                              @if (tarefa.vencimento) { · {{ tarefa.vencimento | date:'dd/MM/yyyy' }} }
                              @if (tarefa.descricao) { <p>{{ tarefa.descricao }}</p> }
                            </li>
                          }
                        </ul>
                      }
                    </app-cartao-acao>
                  }
                }
              }
              @if (!temAcoes(plano)) { <p>Sem ações 5W2H cadastradas.</p> }
            }
            @case ('SWOT') {
              @for (item of plano.swot; track item.swot_id) {
                <div class="registro">
                  <strong>{{ quadrantes[item.quadrante ?? ''] ?? item.quadrante }}</strong>
                  @if (item.impacto != null) { <span> · Impacto {{ item.impacto }}</span> }
                  <p>{{ item.descricao }}</p>
                </div>
              } @empty { <p>Sem registros de SWOT.</p> }
            }
            @case ('Retrospectiva') {
              @if (plano.retrospectiva_confirmada) { <p>Retrospectiva confirmada na unidade</p> }
              @for (item of plano.retrospectiva; track item.retrospectiva_id) {
                <div class="registro"><strong>{{ status(item.tipo) }}</strong><p>{{ item.descricao }}</p></div>
              } @empty { <p>Sem registros de retrospectiva.</p> }
            }
          }
        </article>
      }
    } @else {
      <p>Este escopo ainda não tem planejamentos ou registros das unidades para {{ dados.ano }}.</p>
    }
  `,
  styles: [`
    :host { display: grid; gap: 14px; }
    .totais { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; }
    .totais div, article { padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--card); }
    .totais div { display: grid; gap: 4px; }
    .totais strong { font-size: 1.25rem; }
    p, .totais span { margin: 0; color: var(--text-secondary, var(--muted)); }
    h3, h4 { margin: 0 0 6px; }
    h4 { margin-top: 12px; }
    nav, header { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
    header { justify-content: space-between; margin-bottom: 12px; }
    button { padding: 8px 12px; border: 1px solid var(--border); border-radius: 8px; color: var(--text);
      background: var(--surface); font: inherit; cursor: pointer; }
    button[aria-pressed=true] { border-color: var(--accent); color: var(--accent); }
    details, .registro { padding: 8px 0; border-top: 1px solid var(--border); overflow-wrap: anywhere; }
    summary { cursor: pointer; font-weight: 600; }
    details p, .registro p { white-space: pre-wrap; margin-top: 5px; }
    li { margin-block: 4px; }
  `],
})
export class PlanejamentoConsolidadoComponent {
  readonly simboloMeta = simboloMeta;
  readonly situacaoMeta = situacaoMeta;
  readonly consolidado = input.required<PlanejamentoConsolidado>();
  readonly abrirOrigem = output<number>();
  readonly secoes = ['Objetivos e metas', '5W2H e Kanban', 'SWOT', 'Retrospectiva'] as const;
  ativa: typeof this.secoes[number] = 'Objetivos e metas';
  readonly quadrantes: Partial<Record<string, string>> = {
    forca: 'Força', fraqueza: 'Fraqueza', oportunidade: 'Oportunidade', ameaca: 'Ameaça',
  };
  private readonly situacoes: Record<string, string> = {
    novo: 'Novo', em_andamento: 'Em andamento', pausado: 'Pausado', concluido: 'Concluído', aberta: 'Aberta',
    planejado: 'Planejado', cancelado: 'Cancelado', falha: 'Falha', sucesso: 'Sucesso',
  };

  status(valor: string) { return this.situacoes[valor] ?? valor.replace(/_/g, ' '); }
  temAcoes(plano: PlanoDeOrigem) { return plano.objetivos.some(objetivo => objetivo.acoes.length > 0); }
  trimestre(data: string) { return 'Q' + Math.ceil(Number(data.slice(5, 7)) / 3) + '/' + data.slice(0, 4); }
}
