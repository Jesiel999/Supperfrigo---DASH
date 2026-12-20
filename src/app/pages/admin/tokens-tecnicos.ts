import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../auth/services/auth.service';

type TokenTecnico = { id: number; nome: string; token_prefix: string; usuario_id: number; tenant_id: number; escopos: string[] | string; expira_em: string | null; revogado_em: string | null; criado_em: string; ultimo_uso_em: string | null };
type Usuario = { id: number; nome: string; ativo: boolean };

@Component({
  selector: 'app-tokens-tecnicos',
  imports: [CommonModule, FormsModule],
  template: `
    <header><h1>Tokens técnicos</h1><p>Crie credenciais independentes para integrações da Gestão de Pessoas.</p></header>
    @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
    @if (sucesso()) { <p class="sucesso" role="status">{{ sucesso() }}</p> }
    @if (tokenNovo()) {
      <section class="revelacao" role="alert"><h2>Token gerado</h2><p>Copie agora. Por segurança, ele não será exibido novamente.</p><code>{{ tokenNovo() }}</code><button type="button" (click)="copiar()">Copiar token</button></section>
    }
    <section class="card"><h2>Novo token</h2>
      <form (ngSubmit)="criar()">
        <label>Nome<input name="nome" [(ngModel)]="form.nome" required minlength="3" placeholder="integracao-gestao-pessoas"></label>
        <label>Usuário associado<select name="usuario_id" [(ngModel)]="form.usuario_id" required><option [ngValue]="null" disabled>Selecione</option>@for (u of usuarios(); track u.id) { <option [ngValue]="u.id">{{ u.nome }} ({{ u.id }})</option> }</select></label>
        <label>Tenant ID<input name="tenant_id" type="number" [(ngModel)]="form.tenant_id" required min="1"></label>
        <label>Validade em dias<input name="validade_dias" type="number" [(ngModel)]="form.validade_dias" required min="1" max="3650"></label>
        <p class="escopo">Escopo: <strong>Gestão de Pessoas completa (gp_all)</strong></p>
        <button type="submit" [disabled]="salvando()">{{ salvando() ? 'Gerando...' : 'Gerar token' }}</button>
      </form>
    </section>
    <section class="card"><div class="titulo"><h2>Tokens existentes</h2><button type="button" (click)="carregar()">Atualizar</button></div>
      <table><thead><tr><th>Nome</th><th>Prefixo</th><th>Tenant</th><th>Expiração</th><th>Último uso</th><th></th></tr></thead><tbody>
        @for (t of tokens(); track t.id) { <tr><td>{{ t.nome }}</td><td><code>{{ t.token_prefix }}</code></td><td>{{ t.tenant_id }}</td><td>{{ t.expira_em ? (t.expira_em | date:'dd/MM/yyyy HH:mm') : 'Sem expiração' }}</td><td>{{ t.ultimo_uso_em ? (t.ultimo_uso_em | date:'dd/MM/yyyy HH:mm') : 'Nunca' }}</td><td>@if (!t.revogado_em) { <button type="button" class="perigo" (click)="revogar(t)">Revogar</button> } @else { Revogado }</td></tr> }
      </tbody></table>
    </section>
  `,
  styles: [`header{margin-bottom:1rem}.card,.revelacao{background:var(--surface,#fff);border:1px solid var(--border,#ddd);border-radius:12px;padding:1rem;margin:1rem 0}.revelacao{border-color:#c98b20}.revelacao code{display:block;padding:1rem;background:#f5f5f5;word-break:break-all;margin:.75rem 0}.card form{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:1rem}.card label{display:grid;gap:.35rem;font-weight:600}.card input,.card select{padding:.65rem;border:1px solid var(--border,#bbb);border-radius:6px}.card button{padding:.6rem .9rem;border:0;border-radius:6px;cursor:pointer}.titulo{display:flex;justify-content:space-between;align-items:center}.escopo{grid-column:1/-1}.erro{color:#a31515}.sucesso{color:#176b36}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:.7rem;border-bottom:1px solid var(--border,#ddd)}.perigo{background:#fee;color:#a00}`],
})
export class TokensTecnicosComponent {
  private http = inject(HttpClient); private auth = inject(AuthService);
  private base = `${environment.apiUrl}/auth/tokens-tecnicos`;
  tokens = signal<TokenTecnico[]>([]); usuarios = signal<Usuario[]>([]); erro = signal(''); sucesso = signal(''); tokenNovo = signal(''); salvando = signal(false);
  form = { nome: '', usuario_id: null as number | null, tenant_id: 1, validade_dias: 365 };
  constructor() { this.form.tenant_id = this.auth.usuario()?.tenant_id ?? 1; this.form.usuario_id = this.auth.usuario()?.id ?? null; this.carregar(); this.http.get<Usuario[]>(`${environment.apiUrl}/api/gestao-pessoas/usuarios`).subscribe({ next: v => this.usuarios.set(v), error: () => this.usuarios.set([]) }); }
  carregar() { this.http.get<TokenTecnico[]>(this.base).subscribe({ next: v => this.tokens.set(v), error: e => this.erro.set(e.error?.detail ?? 'Não foi possível carregar os tokens.') }); }
  criar() { this.erro.set(''); this.sucesso.set(''); this.salvando.set(true); this.http.post<{token:string}>(this.base, { ...this.form, escopos: ['gp_all'] }).subscribe({ next: r => { this.tokenNovo.set(r.token); this.sucesso.set('Token criado com sucesso.'); this.salvando.set(false); this.form.nome = ''; this.carregar(); }, error: e => { this.erro.set(e.error?.detail ?? 'Não foi possível gerar o token.'); this.salvando.set(false); } }); }
  revogar(t: TokenTecnico) { if (!confirm(`Revogar o token ${t.nome}?`)) return; this.http.delete(`${this.base}/${t.id}`).subscribe({ next: () => { this.sucesso.set('Token revogado.'); this.carregar(); }, error: e => this.erro.set(e.error?.detail ?? 'Não foi possível revogar o token.') }); }
  copiar() { navigator.clipboard?.writeText(this.tokenNovo()); }
}
