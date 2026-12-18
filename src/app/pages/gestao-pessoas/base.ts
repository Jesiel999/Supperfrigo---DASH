import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';

export type PessoaGp = { id: number; nome: string; ativo: number };
export type ColaboradorGp = { colaborador_id: number; usuario_id: number | null; nome: string; cpf_cnpj?: string | null; ativo: number; usuario_ativo?: number | null };
export const erroGp = (e: unknown) => mensagemErroApi(e, 'Não foi possível concluir. Tente novamente.');

export function diaSaoPaulo(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

@Injectable({ providedIn: 'root' })
export class PessoasApi {
  private readonly http = inject(HttpClient);
  readonly base = `${environment.apiUrl}/api/gestao-pessoas`;

  get<T>(rota: string, params: Record<string, string | number | boolean> = {}) {
    return this.http.get<T>(this.base + rota, { params });
  }
  colaboradores() { return this.http.get<ColaboradorGp[]>(`${this.base}/colaboradores`); }
  post<T>(rota: string, corpo: unknown = {}) { return this.http.post<T>(this.base + rota, corpo); }
  put<T>(rota: string, corpo: unknown) { return this.http.put<T>(this.base + rota, corpo); }
  delete(rota: string) { return this.http.delete(this.base + rota); }
  arquivo(rota: string) { return this.http.get(this.base + rota, { responseType: 'blob' }); }
}

export const GP_STYLES = `
  :host{display:block;padding:clamp(16px,3vw,32px);color:var(--text)}
  .page{max-width:1320px;margin:auto;display:grid;gap:18px}
  h1,h2,h3,p{margin:0} h1{font-size:clamp(22px,3vw,32px)} h2{font-size:19px} h3{font-size:15px}
  .cabecalho,.linha,.acoes{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
  .cabecalho{justify-content:space-between;align-items:flex-start}
  .cabecalho p{margin-top:6px;color:var(--muted);font-size:13px}
  .cartao{display:grid;gap:14px;border:1px solid var(--border);background:var(--card);border-radius:12px;padding:clamp(12px,2vw,20px);min-width:0}
  .grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}
  .tabela{overflow:auto} table{width:100%;border-collapse:collapse}
  th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--border);font-size:13px}
  label{display:grid;gap:5px;font-size:13px;color:var(--muted)}
  label.check{display:flex;align-items:center;gap:8px}
  input,textarea,select,button{font:inherit;color:var(--text);border:1px solid var(--border);border-radius:8px;background:var(--card);padding:8px;min-width:0}
  textarea{min-height:70px;resize:vertical} input[type=checkbox]{accent-color:var(--accent)}
  button{cursor:pointer;font-size:13px} button:hover{border-color:var(--accent)}
  button:disabled{opacity:.5;cursor:default} .primario{border-color:var(--accent);font-weight:600}
  .muted{color:var(--muted);font-size:13px} .erro{color:var(--neg)} .ok{color:var(--green)}
  .divisor{border-top:1px solid var(--border);padding-top:12px;display:grid;gap:10px}
  .detalhe{white-space:pre-wrap;overflow-wrap:anywhere}.vazio{color:var(--muted);padding:12px 0}
`;
