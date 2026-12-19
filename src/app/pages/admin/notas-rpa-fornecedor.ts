import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PessoaFornecedor {
  id: number;
  nome: string;
  documento: string;
}

@Component({
  selector: 'app-notas-rpa-fornecedor',
  template: `
    @if (documento()) {
      <div class="selecionado">
        <span><strong>{{ nome() || 'Fornecedor' }}</strong><small>{{ documento() }}</small></span>
        @if (!bloqueado()) {
          <button type="button" (click)="busca.set(''); escolhido.emit(null)">Trocar fornecedor</button>
        }
      </div>
    } @else {
      <label>
        Fornecedor no cadastro de Pessoas
        <input type="search" [value]="busca()" (input)="busca.set($any($event.target).value)"
               placeholder="Digite nome, CPF ou CNPJ" autocomplete="off">
      </label>
      @if (falha()) {
        <small role="alert">Não foi possível consultar Pessoas.</small>
      } @else if (resultados().length && buscaConsultada() === busca().trim()) {
        <ul aria-label="Pessoas encontradas">
          @for (pessoa of resultados(); track pessoa.id) {
            <li><button type="button" (click)="escolhido.emit(pessoa)">{{ pessoa.nome }}<small>{{ pessoa.documento }}</small></button></li>
          }
        </ul>
      } @else if (buscaConsultada() === busca().trim() && buscaConsultada().length >= 3) {
        <small role="status">Nenhuma pessoa encontrada com CPF/CNPJ único.</small>
      }
    }
  `,
  styles: [`
    :host { display: block; min-width: min(100%, 260px); }
    label, span, button { display: grid; gap: 4px; }
    input, button { padding: 8px 10px; border: 1px solid var(--border); border-radius: 7px; background: var(--card); color: inherit; font: inherit; }
    ul { max-height: 180px; overflow-y: auto; padding: 0; margin: 5px 0; list-style: none; }
    li { margin-block: 3px; }
    li button { width: 100%; text-align: start; }
    button { cursor: pointer; }
    button:hover { border-color: var(--accent); }
    small { color: var(--muted); }
    .selecionado { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
  `],
})
export class NotasRpaFornecedorComponent {
  private readonly http = inject(HttpClient);
  readonly documento = input('');
  readonly nome = input('');
  readonly bloqueado = input(false);
  readonly escolhido = output<PessoaFornecedor | null>();
  readonly busca = signal('');
  readonly buscaConsultada = signal('');
  readonly resultados = signal<PessoaFornecedor[]>([]);
  readonly falha = signal(false);

  constructor() {
    toObservable(this.busca).pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(valor => {
        const termo = valor.trim();
        this.falha.set(false);
        this.resultados.set([]);
        return (termo.length < 3 ? of([]) : this.http.get<PessoaFornecedor[]>(
          `${environment.apiUrl}/api/notas/fornecedores/pessoas`,
          { params: new HttpParams().set('q', termo) },
        )).pipe(catchError(() => {
          this.falha.set(true);
          return of([]);
        }), map(pessoas => ({ termo, pessoas })));
      }),
      takeUntilDestroyed(),
    ).subscribe(({ termo, pessoas }) => {
      this.buscaConsultada.set(termo);
      this.resultados.set(pessoas);
    });
  }
}
