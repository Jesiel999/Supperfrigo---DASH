import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LineChartComponent } from '../../shared/components/line-chart/line-chart';
import { Serie } from '../../shared/models/graficos.models';

interface ObjetivoHistorico { objetivo_id: number; nome: string; kpis: { kpi_id: number; nome: string }[]; }
interface PontoHistorico {
  dia: string;
  registrado_em: string;
  progresso_pct: number;
  valor_atual: number | null;
  origem: 'registro' | 'medicao_anterior';
}

@Component({
  selector: 'app-historico-progresso',
  imports: [CommonModule, FormsModule, LineChartComponent],
  template: `
    <details (toggle)="aberto.set($any($event.currentTarget).open)">
      <summary>Histórico do objetivo e dos KPIs</summary>
      @if (aberto()) {
        <label>Mostrar
          <select [ngModel]="kpiId()" (ngModelChange)="kpiId.set($event)">
            <option [ngValue]="null">Avanço do objetivo</option>
            @for (kpi of objetivo().kpis; track kpi.kpi_id) {
              <option [ngValue]="kpi.kpi_id">{{ kpi.nome }}</option>
            }
          </select>
        </label>
        @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
        @else if (carregando()) { <p role="status">Carregando histórico de avanço…</p> }
        @else if (ultimo(); as registro) {
          <p class="resumo">Último avanço registrado <strong>{{ registro.progresso_pct | number:'1.0-2' }}%</strong></p>
          @if (historico().length > 1) {
            <app-line-chart [series]="series()" [eixoPercentual]="true" />
          } @else {
            <p>O gráfico aparece a partir do segundo registro de avanço.</p>
          }
          <details class="registros">
            <summary>Consultar registros</summary>
            <div class="table-scroll"><table>
              <thead><tr><th scope="col">Data</th><th scope="col">Avanço</th>@if (kpiId() !== null) { <th scope="col">Valor medido</th> }</tr></thead>
              <tbody>
                @for (ponto of historico(); track $index) {
                  <tr><td>{{ ponto.origem === 'medicao_anterior' ? (ponto.dia | date:'dd/MM/yyyy') : (ponto.registrado_em | date:'dd/MM/yyyy HH:mm') }}</td>
                    <td>{{ ponto.progresso_pct | number:'1.0-2' }}%</td>
                    @if (kpiId() !== null) { <td>{{ ponto.valor_atual === null ? '—' : (ponto.valor_atual | number:'1.0-4') }}</td> }
                  </tr>
                }
              </tbody>
            </table></div>
          </details>
        } @else { <p>Nenhum avanço registrado.</p> }
      }
    </details>
  `,
  styles: [`
    :host{display:block;margin-top:10px}
    details{border:1px solid var(--border);border-radius:10px;background:var(--surface);padding:11px}
    summary{font-weight:650;cursor:pointer;color:var(--text)}
    label{display:grid;gap:5px;max-width:360px;margin-top:12px;color:var(--text-secondary,var(--muted));font-size:13px}
    select{padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--card);color:var(--text);font:inherit}
    p{margin-block:8px;color:var(--text-secondary,var(--muted));font-size:13px}
    .resumo strong{color:var(--pos,#34d399);padding-inline-start:5px}
    .registros{margin-top:12px;background:var(--card)}
    .table-scroll{overflow:auto;max-height:17rem}
    table{width:100%;border-collapse:collapse;text-align:left}
    th,td{padding:7px;border-bottom:1px solid var(--border);white-space:nowrap}
    .erro{color:var(--neg,#f43f5e)}
  `],
})
export class HistoricoProgressoComponent {
  readonly objetivo = input.required<ObjetivoHistorico>();
  readonly aberto = signal(false);
  readonly kpiId = signal<number | null>(null);
  readonly historico = signal<PontoHistorico[]>([]);
  readonly erro = signal('');
  readonly carregando = signal(false);
  readonly ultimo = computed(() => this.historico().at(-1));
  readonly series = computed<Serie[]>(() => {
    const objetivo = this.objetivo();
    const kpi = objetivo.kpis.find(item => item.kpi_id === this.kpiId());
    return [{ id: `avanco-${objetivo.objetivo_id}-${kpi?.kpi_id ?? 'objetivo'}`,
      label: kpi?.nome ?? objetivo.nome, cor: '#38bdf8', formatador: 'percent',
      pontos: this.historico().map(ponto => ({ data: ponto.dia, valor: Number(ponto.progresso_pct) })),
    }];
  });
  private readonly http = inject(HttpClient);

  constructor() {
    effect(onCleanup => {
      if (!this.aberto()) return;
      const objetivo = this.objetivo();
      const kpiId = this.kpiId();
      if (kpiId !== null && !objetivo.kpis.some(kpi => kpi.kpi_id === kpiId)) {
        this.kpiId.set(null);
        return;
      }

      this.historico.set([]);
      this.erro.set('');
      this.carregando.set(true);
      const params = kpiId === null ? new HttpParams() : new HttpParams().set('kpi_id', kpiId);
      const requisicao = this.http.get<PontoHistorico[]>(
        `${environment.apiUrl}/planejamento/goals/${objetivo.objetivo_id}/progress-history`, { params },
      ).pipe(finalize(() => this.carregando.set(false))).subscribe({
        next: dados => this.historico.set(dados),
        error: (erro: HttpErrorResponse) => this.erro.set(
          typeof erro.error?.detail === 'string' ? erro.error.detail : 'Não foi possível carregar o histórico.',
        ),
      });
      onCleanup(() => requisicao.unsubscribe());
    });
  }
}
