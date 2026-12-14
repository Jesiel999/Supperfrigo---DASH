import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';

interface Escopo { escopo_id: number; pai_escopo_id: number | null; nome: string; tipo: string; }
interface Avanco { acoes: number; concluidas: number; progresso_pct: number | null; }
interface Ponto extends Avanco { inicio: string; fim: string; }
interface Grupo extends Avanco { nome: string; }
interface Relatorio {
  ano: number;
  exercicios: number[];
  resumo: Avanco;
  posicao_atual: boolean;
  periodo_futuro: boolean;
  serie: Ponto[];
  grupos: Grupo[];
  responsaveis: string[];
}

@Component({
  selector: 'app-planejamento-gerencial',
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <a routerLink="/planejamento">← Planejamento anual</a>
    <h1>Acompanhamento gerencial</h1>
    <p>Avanço médio das ações na data final de cada período.</p>
    <form (ngSubmit)="carregar()" class="filters">
      <label>Exercício<select name="ano" [ngModel]="ano()" (ngModelChange)="alterarAno($event)">
        @if (!exercicios().length) { <option [ngValue]="null">Selecionar exercício</option> }
        @for (anoDisponivel of exercicios(); track anoDisponivel) {
          <option [ngValue]="anoDisponivel">{{ anoDisponivel }}</option>
        }
      </select></label>
      <label>Recorte<select name="trimestre" [(ngModel)]="trimestre">
        <option [ngValue]="null">Ano inteiro</option>
        @for (q of [1,2,3,4]; track q) { <option [ngValue]="q">Q{{ q }}</option> }
      </select></label>
      <label>Periodicidade<select name="granularidade" [(ngModel)]="granularidade">
        <option value="dia">Dia</option><option value="semana">Semana</option><option value="mes">Mês</option>
        <option value="trimestre">Trimestre</option><option value="ano">Ano</option>
      </select></label>
      <label>Empresa<select name="empresa" [(ngModel)]="empresaId" (ngModelChange)="escopoId = null; responsavel = ''">
        <option [ngValue]="null">Todas</option>
        @for (empresa of empresas(); track empresa.escopo_id) { <option [ngValue]="empresa.escopo_id">{{ empresa.nome }}</option> }
      </select></label>
      <label>Unidade ou área<select name="escopo" [(ngModel)]="escopoId" (ngModelChange)="responsavel = ''">
        <option [ngValue]="null">Todas</option>
        @for (escopo of unidadesDisponiveis; track escopo.escopo_id) { <option [ngValue]="escopo.escopo_id">{{ escopo.nome }}</option> }
      </select></label>
      <label>Responsável<select name="responsavel" [(ngModel)]="responsavel">
        <option value="">Todos</option>
        @for (nome of relatorio()?.responsaveis ?? []; track nome) { <option [value]="nome">{{ nome }}</option> }
      </select></label>
      <label>Agrupar por<select name="agrupar" [(ngModel)]="agrupar">
        <option value="empresa">Empresa</option><option value="unidade">Unidade</option>
        <option value="area">Área</option><option value="responsavel">Responsável</option>
      </select></label>
      <button type="submit" [disabled]="carregando()">Aplicar filtros</button>
    </form>
    @if (erroEscopos()) { <p class="error" role="alert">{{ erroEscopos() }}</p> }
    @if (erro()) { <p class="error" role="alert">{{ erro() }}</p> }
    @if (carregando()) { <p role="status">Carregando histórico…</p> }
    @if (relatorio(); as dados) {
      <section class="metrics" aria-label="Resumo do período">
        <article><span>Ações acompanhadas</span><strong>{{ dados.resumo.acoes }}</strong></article>
        <article><span>Ações concluídas</span><strong>{{ dados.resumo.concluidas }}</strong></article>
        <article><span>Avanço médio</span><strong>{{ dados.resumo.progresso_pct == null ? '—' : ((dados.resumo.progresso_pct | number:'1.0-2') + '%') }}</strong></article>
      </section>
      @if (dados.serie.length && dados.serie.some(temAvanco)) {
        <section class="panel">
          <h2>Evolução das ações</h2>
          <div class="chart-scroll">
            <div class="chart" role="img" aria-label="Gráfico de evolução do avanço médio. Os valores estão disponíveis na tabela abaixo.">
              @for (ponto of dados.serie; track ponto.inicio) {
                <div class="column" [title]="(ponto.fim | date:'dd/MM/yyyy') + ' · ' + (ponto.progresso_pct == null ? 'Sem histórico' : ponto.progresso_pct + '%')">
                  <div class="bar" [style.height.%]="ponto.progresso_pct ?? 0" [class.zero]="ponto.progresso_pct === 0"></div>
                  <span>{{ ponto.fim | date:'dd/MM' }}</span>
                </div>
              }
            </div>
          </div>
          <details><summary>Ver valores por período</summary>
            <div class="table-scroll"><table><thead><tr><th>Período</th><th>Ações</th><th>Concluídas</th><th>Avanço</th></tr></thead><tbody>
              @for (ponto of dados.serie; track ponto.inicio) {
                <tr><th>{{ ponto.inicio | date:'dd/MM/yy' }} – {{ ponto.fim | date:'dd/MM/yy' }}</th>
                  <td>{{ ponto.acoes }}</td><td>{{ ponto.concluidas }}</td><td>{{ ponto.progresso_pct == null ? '—' : ((ponto.progresso_pct | number:'1.0-2') + '%') }}</td></tr>
              }
            </tbody></table></div>
          </details>
        </section>
      } @else if (!dados.resumo.acoes) {
        <p>Nenhuma ação encontrada para os filtros selecionados.</p>
      } @else if (dados.periodo_futuro) {
        <p>Exibindo a posição atual das ações cadastradas. O histórico do recorte será exibido quando o período começar.</p>
      } @else {
        <p>Exibindo a posição atual das ações cadastradas. Ainda não há histórico de avanço no recorte.</p>
      }
      @if (dados.grupos.length) {
        <section class="panel"><h2>{{ dados.posicao_atual ? 'Posição atual por grupo' : 'Detalhamento no fim do período' }}</h2>
          <div class="table-scroll"><table><thead><tr><th>Grupo</th><th>Ações</th><th>Concluídas</th><th>Avanço</th></tr></thead><tbody>
            @for (grupo of dados.grupos; track grupo.nome) {
              <tr><th scope="row">{{ grupo.nome }}</th><td>{{ grupo.acoes }}</td><td>{{ grupo.concluidas }}</td><td>{{ grupo.progresso_pct | number:'1.0-2' }}%</td></tr>
            }
          </tbody></table></div>
        </section>
      }
    }
  `,
  styles: [`
    :host { display: block; max-width: 1400px; margin: 0 auto; color: var(--text); }
    a { color: var(--accent); }
    h1 { margin: 12px 0 4px; font-size: clamp(24px, 4vw, 36px); }
    h2 { margin-bottom: 14px; font-size: 19px; }
    p, label, article span { color: var(--text-secondary, var(--muted)); }
    .filters, .metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(148px, 1fr)); gap: 12px; margin: 20px 0; }
    label { display: grid; gap: 6px; font-size: 13px; }
    input, select, button { width: 100%; min-width: 0; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); padding: 10px; font: inherit; }
    button { align-self: end; background: var(--accent); color: var(--accent-contrast); cursor: pointer; }
    button:disabled { opacity: .5; }
    article, .panel { border: 1px solid var(--border); border-radius: 14px; padding: 18px; background: var(--card); margin-bottom: 14px; }
    article { display: grid; gap: 8px; }
    article strong { font-size: 26px; }
    .chart-scroll, .table-scroll { overflow-x: auto; }
    .chart { display: flex; min-width: max-content; gap: 7px; height: 190px; margin: 12px 0; }
    .column { position: relative; display: flex; flex: 1 0 34px; align-items: end; justify-content: center; height: 156px; border-bottom: 1px solid var(--border); }
    .bar { width: 70%; background: var(--info, #38bdf8); border-radius: 4px 4px 0 0; }
    .bar.zero { min-height: 2px; }
    .column span { position: absolute; top: 158px; font-size: 10px; white-space: nowrap; }
    summary { cursor: pointer; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { border-bottom: 1px solid var(--border); padding: 10px; }
    .error { color: var(--neg, #f43f5e); }
  `],
})
export class PlanejamentoGerencialComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/planejamento`;
  readonly escopos = signal<Escopo[]>([]);
  readonly empresas = computed(() => this.escopos().filter(item => item.tipo === 'empresa'));
  readonly relatorio = signal<Relatorio | null>(null);
  private readonly exerciciosDisponiveis = signal<number[]>([]);
  readonly ano = signal<number | null>(this.anoDaRota());
  readonly exercicios = computed(() => {
    const anos = new Set(this.exerciciosDisponiveis());
    const atual = this.ano();
    if (atual !== null) anos.add(atual);
    return [...anos].sort((a, b) => b - a);
  });
  readonly erro = signal('');
  readonly erroEscopos = signal('');
  readonly carregando = signal(false);
  trimestre: number | null = null;
  empresaId: number | null = null;
  escopoId: number | null = null;
  responsavel = '';
  granularidade = 'mes';
  agrupar = 'empresa';

  get unidadesDisponiveis(): Escopo[] {
    return this.escopos().filter(item => (item.tipo === 'filial' || item.tipo === 'corporativo') &&
      (this.empresaId === null || item.pai_escopo_id === this.empresaId));
  }

  readonly temAvanco = (ponto: Ponto) => ponto.progresso_pct !== null;

  private anoDaRota(): number | null {
    const ano = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('ano'));
    return Number.isInteger(ano) && ano >= 2000 && ano <= 2200 ? ano : null;
  }

  ngOnInit(): void {
    this.http.get<Escopo[]>(`${this.base}/scopes?consolidado=true`).subscribe({
      next: escopos => this.escopos.set(escopos),
      error: erro => this.erroEscopos.set(mensagemErroApi(erro, 'Não foi possível carregar os filtros de escopo.')),
    });
    this.carregar();
  }

  alterarAno(ano: number | null): void {
    this.ano.set(ano);
    this.responsavel = '';
  }

  carregar(): void {
    if (this.carregando()) return;
    let params = new HttpParams().set('granularidade', this.granularidade).set('agrupar', this.agrupar);
    const ano = this.ano();
    if (ano !== null) params = params.set('ano', ano);
    if (this.trimestre !== null) params = params.set('trimestre', this.trimestre);
    if (this.empresaId !== null) params = params.set('empresa_id', this.empresaId);
    if (this.escopoId !== null) params = params.set('escopo_id', this.escopoId);
    if (this.responsavel) params = params.set('responsavel', this.responsavel);
    this.carregando.set(true);
    this.erro.set('');
    this.http.get<Relatorio>(`${this.base}/management`, { params }).pipe(
      finalize(() => this.carregando.set(false)),
    ).subscribe({
      next: dados => {
        this.ano.set(dados.ano);
        this.exerciciosDisponiveis.set(dados.exercicios);
        this.relatorio.set(dados);
      },
      error: (erro: HttpErrorResponse) => {
        this.relatorio.set(null);
        this.erro.set(mensagemErroApi(erro, 'Não foi possível carregar o acompanhamento gerencial.'));
      },
    });
  }
}
