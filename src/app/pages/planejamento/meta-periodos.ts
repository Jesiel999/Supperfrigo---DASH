import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, Input, OnChanges, OnInit, SimpleChanges, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LineChartComponent } from '../../shared/components/line-chart/line-chart';
import { SerieLinha } from '../../shared/models/graficos.models';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import { FrequenciaMeta, situacaoMeta } from './metas';

type Periodicidade = 'semana' | 'mes' | 'trimestre' | 'ano';
interface Periodo {
  inicio: string;
  fim: string;
  valor_meta: number;
  valor_realizado: number | null;
  atingida: boolean | null;
  realizado_trimestral_anterior: boolean;
}
interface Revisao {
  revisao_id: number;
  periodicidade: Exclude<Periodicidade, 'semana'>;
  periodo: number;
  valor_anterior: number;
  valor_novo: number;
  registrado_em: string;
  responsavel: string | null;
}
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

@Component({
  selector: 'app-meta-periodos',
  imports: [CommonModule, FormsModule, LineChartComponent],
  template: `
    <details (toggle)="carregarAoAbrir($event)">
      <summary>Meta × Realizado por período{{ frequencia && editavel ? ' · Registrar resultado ' + frequencia : '' }}</summary>
      <div class="actions" aria-label="Periodicidade">
        @for (opcao of opcoes; track opcao.valor) {
          @if (!frequencia || opcao.valor !== 'semana') {
            <button type="button" [attr.aria-pressed]="periodicidade() === opcao.valor"
              (click)="carregar(opcao.valor)">{{ opcao.nome }}</button>
          }
        }
      </div>
      @if (historico().length) {
        <label class="versao">Versão da meta
          <select [ngModel]="revisaoId()" (ngModelChange)="selecionarRevisao($event)">
            <option [ngValue]="null">Meta vigente</option>
            @for (revisao of historico(); track revisao.revisao_id) {
              <option [ngValue]="revisao.revisao_id">{{ revisao.registrado_em | date:'dd/MM/yyyy HH:mm:ss' }} · {{ rotuloRevisao(revisao) }}</option>
            }
            <option [ngValue]="0">Meta antes da primeira revisão</option>
          </select>
        </label>
      }
      @if (revisaoId() !== null) {
        <p>Os valores realizados são os lançamentos atuais do mesmo período.</p>
      }
      @if (faturamento && periodicidade() === 'semana') {
        <p>O faturamento mensal aparece na semana que contém o último dia do mês.</p>
      }
      @if (frequencia) {
        <p>Lançamento {{ frequencia }}.
          @if (frequencia === 'mensal') { O trimestre e o ano usam a média simples dos meses preenchidos. }
          @if (frequencia === 'trimestral') { O ano usa a média simples dos trimestres preenchidos. }
          @if (unidade === 'h') { Use horas decimais. Meia hora equivale a 0,5 h. }
        </p>
      }
      @if (erro()) { <p role="alert" class="error">{{ erro() }}</p> }
      @if (carregando()) { <p role="status">Carregando períodos…</p> }
      @else if (periodos().length) {
        <div class="grafico" role="group" [attr.aria-label]="'Meta e realizado em ' + unidade">
          <app-line-chart [series]="series()" [eixoNumerico]="true" [eixoPercentual]="!!frequencia && unidade === '%'" />
        </div>
        @if (podeEditarMeta()) {
          <p>{{ frequencia ? 'Alterar o limite afeta somente o período escolhido.' : dicaMeta() }}</p>
        }
        <div class="table-scroll">
          <table>
            <thead><tr>
              <th>Período</th><th>Meta ({{ unidade }})</th><th>Realizado ({{ unidade }})</th>
              @if (frequencia) { <th>Situação</th> }
              @if (podeLancar()) { <th>Fechamento {{ frequencia || 'mensal' }}</th> }
              @if (podeEditarMeta()) { <th>Alterar meta</th> }
            </tr></thead>
            <tbody>
              @for (periodo of periodos(); track periodo.inicio) {
                <tr>
                  <th scope="row">
                    @if (frequencia) { {{ rotuloPeriodo(periodo) }} }
                    @else { {{ periodo.inicio | date:'dd/MM/yy' }} – {{ periodo.fim | date:'dd/MM/yy' }} }
                  </th>
                  <td>{{ simbolo }} {{ periodo.valor_meta | number:'1.0-4':'pt-BR' }}</td>
                  <td>{{ (periodo.valor_realizado | number:'1.0-6':'pt-BR') ?? '—' }}</td>
                  @if (frequencia) {
                    <td [class.error]="periodo.atingida === false" [class.ok]="periodo.atingida === true">
                      {{ situacaoMeta(periodo.atingida) }}
                    </td>
                  }
                  @if (podeLancar()) {
                    <td>
                      <form ngNativeValidate (ngSubmit)="salvar(periodo)">
                        <input type="number" [step]="frequencia ? 0.0001 : 0.01" [min]="frequencia ? 0 : null"
                          [max]="frequencia && unidade === '%' ? 100 : null" name="realizado" required
                          [(ngModel)]="lancamentos[periodo.inicio]"
                          [attr.aria-label]="(faturamento ? 'Faturamento de ' : 'Realizado de ') + rotuloPeriodo(periodo) + ' em ' + unidade">
                        <button [disabled]="salvando() || lancamentos[periodo.inicio] == null">Salvar realizado</button>
                      </form>
                    </td>
                  }
                  @if (podeEditarMeta()) {
                    <td>
                      <form ngNativeValidate (ngSubmit)="salvarMeta(periodo)">
                        <input #valor type="number" min="0" step="0.0001" [value]="metas[periodo.inicio]"
                          [attr.max]="frequencia && unidade === '%' ? 100 : null"
                          (input)="metas[periodo.inicio] = valor.value"
                          [attr.aria-label]="'Nova meta de ' + rotuloPeriodo(periodo)">
                        <button [disabled]="salvando() || !metas[periodo.inicio]">Salvar meta</button>
                      </form>
                    </td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (usaLegado()) {
          <p>{{ faturamento ? 'Fechamentos trimestrais antigos aparecem nos totais trimestral e anual até o primeiro lançamento mensal daquele trimestre.' : 'O realizado desta meta é lançado por trimestre.' }}</p>
        }
      }
      @if (erroHistorico()) { <p role="alert" class="error">{{ erroHistorico() }}</p> }
      @if (historico().length) {
        <details class="historico">
          <summary>Histórico de revisões da meta</summary>
          <div class="table-scroll"><table>
            <thead><tr><th>Data</th><th>Período</th><th>Meta anterior</th><th>Nova meta</th><th>Responsável</th></tr></thead>
            <tbody>
              @for (revisao of historico(); track revisao.revisao_id) {
                <tr>
                  <td>{{ revisao.registrado_em | date:'dd/MM/yyyy HH:mm:ss' }}</td>
                  <td>{{ rotuloRevisao(revisao) }}</td>
                  <td>{{ simbolo }} {{ revisao.valor_anterior | number:'1.0-4':'pt-BR' }} {{ unidade }}</td>
                  <td>{{ simbolo }} {{ revisao.valor_novo | number:'1.0-4':'pt-BR' }} {{ unidade }}</td>
                  <td>{{ revisao.responsavel ?? '—' }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        </details>
      }
    </details>
  `,
  styles: [`
    details { margin-top: 14px; }
    summary { cursor: pointer; font-weight: 600; }
    .actions, form { display: flex; gap: 8px; flex-wrap: wrap; }
    .actions { margin-block: 12px; }
    button, input, select { font: inherit; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); padding: 7px 10px; }
    button { cursor: pointer; }
    button[aria-pressed=true] { border-color: var(--accent); color: var(--accent); }
    button:disabled { opacity: .55; cursor: default; }
    input { width: 9em; }
    p { margin: 8px 0; color: var(--muted); }
    .error { color: var(--neg, #f43f5e); }
    .ok { color: var(--pos); }
    .table-scroll { overflow-x: auto; max-height: 28rem; }
    .versao { display: grid; gap: 5px; width: fit-content; max-width: 100%; margin-block: 12px; }
    .grafico { overflow-x: auto; padding: 12px; border: 1px solid var(--border); border-radius: 10px; margin-block: 12px; }
    .grafico app-line-chart { display: block; min-width: 340px; }
    .historico { margin-block: 12px; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { border-bottom: 1px solid var(--border); padding: 8px; white-space: nowrap; }
  `],
})
export class MetaPeriodosComponent implements OnInit, OnChanges {
  @Input({ required: true }) metaId!: number;
  @Input({ required: true }) unidade!: string;
  @Input() faturamento = false;
  @Input() frequencia: FrequenciaMeta | null = null;
  @Input() simbolo = '';
  @Input() editavel = false;
  @Input() referencia: readonly unknown[] = [];
  readonly salvo = output<void>();
  readonly situacaoMeta = situacaoMeta;

  private readonly http = inject(HttpClient);
  private pedido = 0;
  private aberto = false;
  readonly periodos = signal<Periodo[]>([]);
  readonly usaLegado = signal(false);
  readonly erro = signal('');
  readonly erroHistorico = signal('');
  readonly historico = signal<Revisao[]>([]);
  readonly revisaoId = signal<number | null>(null);
  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly opcoes: { valor: Periodicidade; nome: string }[] = [
    { valor: 'mes', nome: 'Mensal' }, { valor: 'semana', nome: 'Semanal' },
    { valor: 'trimestre', nome: 'Trimestral' }, { valor: 'ano', nome: 'Anual' },
  ];
  readonly periodicidade = signal<Periodicidade>('mes');
  lancamentos: Record<string, number | null> = {};
  metas: Record<string, string> = {};

  readonly series = computed<SerieLinha[]>(() => {
    const periodos = this.periodos();
    const formatador = this.unidade === 'R$' ? 'currency' : this.unidade === '%' ? 'percent' : 'number';
    return [
      { id: `meta-${this.metaId}`, label: this.simbolo ? 'Meta ' + this.simbolo : 'Meta', cor: 'var(--info)', formatador,
        pontos: periodos.map(p => ({ data: this.rotuloPeriodo(p), valor: Number(p.valor_meta) })) },
      { id: `realizado-${this.metaId}`, label: 'Realizado', cor: 'var(--pos)', formatador,
        pontos: periodos.map(p => ({ data: this.rotuloPeriodo(p), valor: p.valor_realizado === null ? null : Number(p.valor_realizado) })) },
    ];
  });

  private get url(): string { return `${environment.apiUrl}/planejamento/targets/${this.metaId}`; }

  private get periodoLancamento(): Periodicidade {
    if (this.frequencia === 'anual') return 'ano';
    return this.faturamento || this.frequencia === 'mensal' ? 'mes' : 'trimestre';
  }

  ngOnInit(): void { this.periodicidade.set(this.periodoLancamento); }

  ngOnChanges(changes: SimpleChanges): void {
    if (this.aberto && changes['referencia'] && !this.salvando()) this.carregar(this.periodicidade());
  }

  carregarAoAbrir(event: Event): void {
    this.aberto = (event.currentTarget as HTMLDetailsElement).open;
    if (this.aberto) {
      this.carregar(this.periodicidade());
      this.carregarHistorico();
    }
  }

  carregar(periodicidade: Periodicidade): void {
    const pedido = ++this.pedido;
    this.periodicidade.set(periodicidade);
    this.carregando.set(true);
    this.erro.set('');
    let params = new HttpParams().set('granularidade', periodicidade);
    const revisao = this.revisaoId();
    if (revisao !== null) params = params.set('revisao_id', revisao);
    this.http.get<Periodo[]>(`${this.url}/periods`, { params }).pipe(
      finalize(() => { if (pedido === this.pedido) this.carregando.set(false); }),
    ).subscribe({
      next: dados => {
        if (pedido !== this.pedido) return;
        this.periodos.set(dados);
        this.usaLegado.set(dados.some(periodo => periodo.realizado_trimestral_anterior));
        this.metas = Object.fromEntries(dados.map(p => [p.inicio, String(p.valor_meta)]));
        if (periodicidade === this.periodoLancamento) {
          this.lancamentos = Object.fromEntries(dados.map(p => [p.inicio, p.valor_realizado === null ? null : Number(p.valor_realizado)]));
        }
      },
      error: erro => {
        if (pedido !== this.pedido) return;
        this.periodos.set([]);
        this.erro.set(mensagemErroApi(erro, 'Não foi possível consultar os períodos.'));
      },
    });
  }

  private carregarHistorico(): void {
    this.erroHistorico.set('');
    this.http.get<Revisao[]>(`${this.url}/revisions`).subscribe({
      next: revisoes => this.historico.set(revisoes),
      error: erro => this.erroHistorico.set(mensagemErroApi(erro, 'Não foi possível consultar as revisões.')),
    });
  }

  selecionarRevisao(id: number | null): void {
    this.revisaoId.set(id);
    this.carregar(this.periodicidade());
  }

  podeEditarMeta(): boolean {
    return this.editavel && this.revisaoId() === null && this.periodicidade() !== 'semana';
  }

  podeLancar(): boolean {
    return this.editavel && !!(this.faturamento || this.frequencia) && this.revisaoId() === null
      && this.periodicidade() === this.periodoLancamento;
  }

  readonly dicaMeta = computed(() => ({
    mes: 'O valor mensal atualiza as metas do trimestre e do ano.',
    trimestre: 'O valor trimestral é redistribuído entre os três meses e atualiza a meta anual.',
    ano: 'O valor anual é redistribuído entre os meses e seus trimestres.',
    semana: '',
  })[this.periodicidade()]);

  rotuloPeriodo(periodo: Periodo): string {
    const [ano, mes, dia] = periodo.inicio.split('-');
    switch (this.periodicidade()) {
      case 'ano': return ano;
      case 'trimestre': return 'Q' + Math.ceil(Number(mes) / 3);
      case 'mes': return MESES[Number(mes) - 1];
      case 'semana': return dia + '/' + mes;
    }
  }

  rotuloRevisao(revisao: Revisao): string {
    if (revisao.periodicidade === 'ano') return 'Meta anual';
    if (revisao.periodicidade === 'trimestre') return 'Q' + revisao.periodo;
    return MESES[revisao.periodo - 1];
  }

  salvarMeta(periodo: Periodo): void {
    const valor = this.metas[periodo.inicio];
    if (!this.podeEditarMeta() || this.salvando() || !valor || !Number.isFinite(Number(valor)) || Number(valor) < 0) return;
    const granularidade = this.periodicidade();
    const mes = Number(periodo.inicio.slice(5, 7));
    const indice = granularidade === 'ano' ? 1 : granularidade === 'trimestre' ? Math.ceil(mes / 3) : mes;
    this.salvando.set(true);
    this.erro.set('');
    this.http.put(`${this.url}/forecast/${granularidade}/${indice}`, { valor_meta: valor }).pipe(
      finalize(() => this.salvando.set(false)),
    ).subscribe({
      next: () => {
        this.carregar(this.periodicidade());
        this.carregarHistorico();
        this.salvo.emit();
      },
      error: erro => this.erro.set(mensagemErroApi(erro, 'Não foi possível alterar a meta.')),
    });
  }

  salvar(periodo: Periodo): void {
    const valor = this.lancamentos[periodo.inicio];
    if (!this.podeLancar() || this.salvando() || valor == null || !Number.isFinite(valor)) return;
    if (periodo.realizado_trimestral_anterior && !window.confirm(
      'Este trimestre já tem um realizado lançado. Ao gravar, o total passa a usar a soma dos fechamentos mensais. Continuar?',
    )) return;
    this.salvando.set(true);
    this.erro.set('');
    const mes = Number(periodo.inicio.slice(5, 7));
    const dados = { valor_realizado: valor };
    const pedido = this.frequencia === 'anual'
      ? this.http.put(`${this.url}/year`, dados)
      : this.frequencia === 'trimestral'
        ? this.http.patch(`${this.url}/quarters/${Math.ceil(mes / 3)}`, dados)
        : this.http.put(`${this.url}/months/${mes}`, {
            ...dados, substituir_trimestre_anterior: periodo.realizado_trimestral_anterior,
          });
    pedido.pipe(
      finalize(() => this.salvando.set(false)),
    ).subscribe({
      next: () => {
        this.carregar(this.periodicidade());
        this.salvo.emit();
      },
      error: erro => this.erro.set(mensagemErroApi(erro, 'Não foi possível gravar o realizado.')),
    });
  }
}
