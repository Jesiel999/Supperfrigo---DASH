import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, Input, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';

type Periodicidade = 'semana' | 'mes' | 'trimestre' | 'ano';
interface Periodo {
  inicio: string;
  fim: string;
  valor_meta: number;
  valor_realizado: number | null;
  realizado_trimestral_anterior: boolean;
}

@Component({
  selector: 'app-meta-periodos',
  imports: [CommonModule, FormsModule],
  template: `
    <details (toggle)="carregarAoAbrir($event)">
      <summary>{{ faturamento ? 'Fechamento e faturamento por período' : 'Acompanhamento por período' }}</summary>
      <div class="actions" aria-label="Periodicidade">
        @for (opcao of opcoes; track opcao.valor) {
          <button type="button" [attr.aria-pressed]="periodicidade === opcao.valor"
            (click)="carregar(opcao.valor)">{{ opcao.nome }}</button>
        }
      </div>
      @if (faturamento && periodicidade === 'semana') {
        <p>O faturamento mensal aparece na semana que contém o último dia do mês.</p>
      }
      @if (erro()) { <p role="alert" class="error">{{ erro() }}</p> }
      @if (carregando()) { <p role="status">Carregando períodos…</p> }
      @else {
        <div class="table-scroll">
          <table>
            <thead><tr><th>Período</th><th>Meta ({{ unidade }})</th><th>Realizado ({{ unidade }})</th>@if (editavel && periodicidade === 'mes') { <th>Fechamento mensal</th> }</tr></thead>
            <tbody>
              @for (periodo of periodos(); track periodo.inicio) {
                <tr>
                  <th scope="row">{{ periodo.inicio | date:'dd/MM/yy' }} – {{ periodo.fim | date:'dd/MM/yy' }}</th>
                  <td>{{ periodo.valor_meta | number:'1.2-2' }}</td>
                  <td>{{ periodo.valor_realizado === null ? '—' : (periodo.valor_realizado | number:'1.2-2') }}</td>
                  @if (editavel && periodicidade === 'mes') {
                    <td>
                      <form (ngSubmit)="salvar(periodo)">
                        <input type="number" step="0.01" name="faturamento" [(ngModel)]="lancamentos[periodo.inicio]"
                          [attr.aria-label]="'Faturamento de ' + (periodo.inicio | date:'MM/yyyy')">
                        <button [disabled]="salvando() || lancamentos[periodo.inicio] == null">Salvar</button>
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
    </details>
  `,
  styles: [`
    details { margin-top: 14px; }
    summary { cursor: pointer; font-weight: 600; }
    .actions, form { display: flex; gap: 8px; flex-wrap: wrap; }
    .actions { margin-block: 12px; }
    button, input { font: inherit; border: 1px solid var(--border); border-radius: 8px; background: var(--surface); color: var(--text); padding: 7px 10px; }
    button { cursor: pointer; }
    button[aria-pressed=true] { border-color: var(--accent); color: var(--accent); }
    button:disabled { opacity: .55; cursor: default; }
    input { width: 9em; }
    p { margin: 8px 0; color: var(--muted); }
    p.error { color: var(--neg, #f43f5e); }
    .table-scroll { overflow-x: auto; max-height: 28rem; }
    table { width: 100%; border-collapse: collapse; text-align: left; }
    th, td { border-bottom: 1px solid var(--border); padding: 8px; white-space: nowrap; }
  `],
})
export class MetaPeriodosComponent {
  @Input({ required: true }) metaId!: number;
  @Input({ required: true }) unidade!: string;
  @Input() faturamento = false;
  @Input() editavel = false;
  readonly salvo = output<void>();

  private readonly http = inject(HttpClient);
  private pedido = 0;
  readonly periodos = signal<Periodo[]>([]);
  readonly usaLegado = signal(false);
  readonly erro = signal('');
  readonly carregando = signal(false);
  readonly salvando = signal(false);
  readonly opcoes: { valor: Periodicidade; nome: string }[] = [
    { valor: 'mes', nome: 'Mensal' }, { valor: 'semana', nome: 'Semanal' },
    { valor: 'trimestre', nome: 'Trimestral' }, { valor: 'ano', nome: 'Anual' },
  ];
  periodicidade: Periodicidade = 'mes';
  lancamentos: Record<string, number | null> = {};

  private get url(): string { return `${environment.apiUrl}/planejamento/targets/${this.metaId}`; }

  carregarAoAbrir(event: Event): void {
    if ((event.currentTarget as HTMLDetailsElement).open) this.carregar(this.periodicidade);
  }

  carregar(periodicidade: Periodicidade): void {
    const pedido = ++this.pedido;
    this.periodicidade = periodicidade;
    this.carregando.set(true);
    this.erro.set('');
    this.http.get<Periodo[]>(`${this.url}/periods`, { params: { granularidade: periodicidade } }).pipe(
      finalize(() => { if (pedido === this.pedido) this.carregando.set(false); }),
    ).subscribe({
      next: dados => {
        if (pedido !== this.pedido) return;
        this.periodos.set(dados);
        this.usaLegado.set(dados.some(periodo => periodo.realizado_trimestral_anterior));
        if (periodicidade === 'mes') {
          this.lancamentos = Object.fromEntries(dados.map(p => [p.inicio, p.valor_realizado === null ? null : Number(p.valor_realizado)]));
        }
      },
      error: (erro: HttpErrorResponse) => {
        if (pedido !== this.pedido) return;
        this.periodos.set([]);
        this.erro.set(typeof erro.error?.detail === 'string' ? erro.error.detail : 'Não foi possível consultar os períodos.');
      },
    });
  }

  salvar(periodo: Periodo): void {
    const valor = this.lancamentos[periodo.inicio];
    if (!this.editavel || this.salvando() || valor == null || !Number.isFinite(valor)) return;
    if (periodo.realizado_trimestral_anterior && !window.confirm(
      'Este trimestre já tem um realizado lançado. Ao gravar, o total passa a usar a soma dos fechamentos mensais. Continuar?',
    )) return;
    this.salvando.set(true);
    this.erro.set('');
    const mes = Number(periodo.inicio.slice(5, 7));
    this.http.put(`${this.url}/months/${mes}`, {
      valor_realizado: valor, substituir_trimestre_anterior: periodo.realizado_trimestral_anterior,
    }).pipe(
      finalize(() => this.salvando.set(false)),
    ).subscribe({
      next: () => {
        this.carregar(this.periodicidade);
        this.salvo.emit();
      },
      error: (erro: HttpErrorResponse) => this.erro.set(
        typeof erro.error?.detail === 'string' ? erro.error.detail : 'Não foi possível gravar o faturamento.',
      ),
    });
  }
}
