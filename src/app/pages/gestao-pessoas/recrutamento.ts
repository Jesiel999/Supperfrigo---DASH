import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../auth/services/auth.service';
import { erroGp, GP_STYLES, PessoaGp, PessoasApi } from './base';

interface Vaga { id?: number; titulo: string; departamento: string; responsavel_id: number | null; responsavel?: string; descricao: string; status: string; }
interface Candidato { id?: number; nome: string; email: string; etapa: string; observacoes: string; }
interface Movimento { id: number; registrado_em: string; autor: string; anterior: string | null; etapa: string; }

@Component({
  selector: 'app-recrutamento-pessoas', imports: [CommonModule, FormsModule], styles: [GP_STYLES],
  template: `
    <main class="page">
      <header class="cabecalho"><div><h1>Recrutamento e Seleção</h1><p>Acompanhe vagas e candidaturas por etapa.</p></div>
        @if (gerencia) { <button class="primario" (click)="abrir(vagaVazia())">Nova vaga</button> }
      </header>
      @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
      @if (aviso()) { <p class="ok" role="status">{{ aviso() }}</p> }
      <section class="cartao"><h2>Vagas</h2><div class="tabela"><table>
        <thead><tr><th>Vaga</th><th>Departamento</th><th>Responsável</th><th>Situação</th><th></th></tr></thead><tbody>
          @for (item of vagas(); track item.id) {
            <tr><td>{{item.titulo}}</td><td>{{item.departamento}}</td><td>{{item.responsavel}}</td><td>{{item.status}}</td><td><button (click)="abrir(item)">Abrir</button></td></tr>
          } @empty { <tr><td colspan="5">Nenhuma vaga cadastrada.</td></tr> }
        </tbody></table></div></section>
      @if (vaga; as v) {
        <section class="cartao"><div class="cabecalho"><h2>{{ v.id ? v.titulo : 'Cadastro de vaga' }}</h2><button (click)="vaga=null">Fechar</button></div>
          <form (ngSubmit)="salvarVaga(v)"><fieldset [disabled]="!gerencia || ocupado()" style="border:0;padding:0;display:grid;gap:12px">
            <div class="grade"><label>Título da vaga<input name="titulo" [(ngModel)]="v.titulo" maxlength="200" required></label>
              <label>Departamento<input name="departamento" [(ngModel)]="v.departamento" maxlength="120"></label>
              <label>Responsável<select name="responsavel" [(ngModel)]="v.responsavel_id" required>
                <option [ngValue]="null">Selecione</option>@for (p of pessoas(); track p.id) { <option [ngValue]="p.id">{{p.nome}}</option> }
              </select></label>
              <label>Situação<select name="status" [(ngModel)]="v.status"><option>aberta</option><option>pausada</option><option>encerrada</option></select></label>
              <label>Descrição<textarea name="descricao" [(ngModel)]="v.descricao"></textarea></label>
            </div>@if (gerencia) { <button class="primario" [disabled]="ocupado()">Salvar vaga</button> }
          </fieldset></form>
        </section>
        @if (v.id) {
          <section class="cartao"><h2>Candidaturas</h2>
            @if (gerencia && v.status === 'aberta') {
              <form (ngSubmit)="salvarCandidato(v.id!)" class="grade">
                <label>Nome<input name="nome" [(ngModel)]="candidato.nome" maxlength="200" required></label>
                <label>E-mail<input name="email" type="email" [(ngModel)]="candidato.email" maxlength="254" required></label>
                <label>Etapa<select name="etapa" [(ngModel)]="candidato.etapa">
                    @for (e of etapas; track e) { <option [value]="e">{{e}}</option> }
                </select></label>
                <label>Observações<textarea name="observacoes" [(ngModel)]="candidato.observacoes"></textarea></label>
                <div class="acoes"><button class="primario" [disabled]="ocupado()">{{ candidato.id ? 'Salvar candidatura' : 'Cadastrar candidato' }}</button>
                  @if (candidato.id) { <button type="button" (click)="candidato=candidatoVazio()">Cancelar</button> }</div>
              </form>
            }
            <div class="tabela"><table><thead><tr><th>Nome</th><th>E-mail</th><th>Etapa</th><th>Observações</th><th></th></tr></thead><tbody>
              @for (item of candidatos(); track item.id) { <tr><td>{{item.nome}}</td><td>{{item.email}}</td><td>{{item.etapa}}</td><td>{{item.observacoes}}</td>
                <td><button (click)="abrirCandidato(v.id!, item)">Ver histórico</button></td></tr> }
              @empty { <tr><td colspan="5">Nenhuma candidatura cadastrada.</td></tr> }
            </tbody></table></div>
            @if (selecionado()) { <div class="divisor"><h3>Histórico · {{ selecionado() }}</h3>
              @for (item of movimentos(); track item.id) { <p>{{item.registrado_em | date:'dd/MM HH:mm'}} · {{item.autor}} · {{item.anterior || 'cadastro'}} → {{item.etapa}}</p> }
            </div> }
          </section>
        }
      }
    </main>
  `,
})
export class RecrutamentoPessoasComponent {
  private readonly api = inject(PessoasApi);
  private readonly auth = inject(AuthService);
  readonly gerencia = this.auth.temPermissao('gp_recrutamento', 'editar');
  readonly etapas = ['triagem', 'entrevista', 'avaliacao', 'proposta', 'admitido', 'reprovado'];
  readonly vagas = signal<Vaga[]>([]);
  readonly candidatos = signal<Candidato[]>([]);
  readonly pessoas = signal<PessoaGp[]>([]);
  readonly movimentos = signal<Movimento[]>([]);
  readonly selecionado = signal('');
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly ocupado = signal(false);
  vaga: Vaga | null = null;
  candidato = this.candidatoVazio();

  constructor() {
    this.carregar();
    this.api.get<PessoaGp[]>('/usuarios').subscribe({ next: p => this.pessoas.set(p), error: e => this.erro.set(erroGp(e)) });
  }
  vagaVazia(): Vaga { return { titulo: '', departamento: '', responsavel_id: this.auth.usuario()?.id ?? null, descricao: '', status: 'aberta' }; }
  candidatoVazio(): Candidato { return { nome: '', email: '', etapa: 'triagem', observacoes: '' }; }
  carregar() { this.api.get<Vaga[]>('/vagas').subscribe({ next: p => this.vagas.set(p), error: e => this.erro.set(erroGp(e)) }); }
  abrir(r: Vaga) {
    this.vaga = structuredClone(r); this.erro.set(''); this.aviso.set(''); this.movimentos.set([]); this.selecionado.set('');
    this.candidatos.set([]); this.candidato = this.candidatoVazio();
    if (r.id) this.carregarCandidatos(r.id);
  }
  carregarCandidatos(chave: number) {
    this.api.get<Candidato[]>(`/vagas/${chave}/candidaturas`).subscribe({ next: p => { if (this.vaga?.id === chave) this.candidatos.set(p); }, error: e => this.erro.set(erroGp(e)) });
  }
  abrirCandidato(chave: number, item: Candidato) {
    this.candidato = { ...item }; this.movimentos.set([]); this.selecionado.set(item.nome);
    this.api.get<Movimento[]>(`/vagas/${chave}/candidaturas/${item.id}/historico`).subscribe({
      next: r => { if (this.selecionado() === item.nome) this.movimentos.set(r); }, error: e => this.erro.set(erroGp(e)),
    });
  }
  salvarVaga(v: Vaga) {
    if (this.ocupado() || !v.titulo.trim() || !v.responsavel_id) return;
    this.ocupado.set(true); this.erro.set(''); this.aviso.set('');
    const op = v.id ? this.api.put<{id: number}>(`/vagas/${v.id}`, v) : this.api.post<{id: number}>('/vagas', v);
    op.subscribe({ next: r => { this.ocupado.set(false); this.vaga = { ...v, id: r.id }; this.aviso.set('Vaga salva.'); this.carregar(); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); } });
  }
  salvarCandidato(chave: number) {
    const dados = this.candidato;
    if (this.ocupado() || !dados.nome.trim() || !dados.email) return;
    this.ocupado.set(true); this.erro.set(''); this.aviso.set('');
    const rota = `/vagas/${chave}/candidaturas`;
    const op = dados.id ? this.api.put(`${rota}/${dados.id}`, dados) : this.api.post(rota, dados);
    op.subscribe({ next: () => { this.ocupado.set(false); this.candidato = this.candidatoVazio(); this.selecionado.set(''); this.carregarCandidatos(chave); this.aviso.set('Candidatura salva.'); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); } });
  }
}
