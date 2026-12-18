import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, signal, computed, inject } from '@angular/core';
import { HttpClient, HttpContext, HttpContextToken, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap, catchError, map, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import {
  AuthResponse,
  LoginPayload,
  RecursoSistema,
  TenantInfo,
  Usuario,
} from '../../shared/models/admin/usuario.models';

const TOKEN_KEY  = 'ff_token';
const USER_KEY   = 'ff_usuario';
const TENANT_KEY = 'ff_tenant_id';
const EMPRESA    = 'ff_empresas_selecionadas';
const EMPRESA_GLOBAL = 'ff_empresas_selecionadas_global';
const ATRASO_MAXIMO_TIMER = 2_147_483_647;

export const VALIDAR_NOVO_TOKEN = new HttpContextToken(() => false);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http   = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly janela = this.documento.defaultView;
  private timerExpiracao?: number;

  private readonly _token   = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  private readonly _usuario = signal<Usuario | null>(this._parsarUsuarioStorage());
  private readonly expiraEm = computed(() => {
    const partes = this._token()?.split('.');
    if (partes?.length !== 3 || partes.some(parte => !parte)) return 0;
    try {
      const payload = JSON.parse(atob(partes[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.sessao_sem_limite === true && !Object.hasOwn(payload, 'exp')) return Infinity;
      return typeof payload.exp === 'number' && Number.isFinite(payload.exp) ? payload.exp * 1000 : 0;
    } catch {
      return 0;
    }
  });

  readonly token   = this._token.asReadonly();
  readonly usuario = this._usuario.asReadonly();
  readonly logado = () => this.getToken() !== null;

  constructor() {
    if (this._token() && !this.logado()) this.limparSessao();
    this.verificarExpiracao();
    this.janela?.addEventListener('focus', this.verificarExpiracao);
    this.documento.addEventListener('visibilitychange', this.aoMudarVisibilidade);
    inject(DestroyRef).onDestroy(() => {
      this.cancelarTimerExpiracao();
      this.janela?.removeEventListener('focus', this.verificarExpiracao);
      this.documento.removeEventListener('visibilitychange', this.aoMudarVisibilidade);
    });
  }

  // ── Tenant atual ──────────────────────────────────────────────
  readonly tenantAtual = computed((): TenantInfo | null => {
    const u = this._usuario();
    if (!u || !u.tenant_id) return null;
    return { id: u.tenant_id, nome: u.tenant_nome ?? '', slug: u.tenant_slug ?? '' };
  });

  // ── Empresas autorizadas pelo JWT ─────────────────────────────
  readonly empresasAutorizadas = computed(() =>
    this._usuario()?.empresas_bi ?? this._usuario()?.empresas ?? []
  );
  // ── Tenants acessíveis ────────────────────────────────────────
  readonly tenants = computed(() => this._usuario()?.tenants ?? []);
  readonly isMultiTenant = computed(() => this.tenants().length > 1);

  // ── Perfil ────────────────────────────────────────────────────
  readonly perfilNome = computed(() => this._usuario()?.perfil_nome ?? '');
  readonly isAdmin     = computed(() => this._usuario()?.is_admin ?? false);

  // ── Login ─────────────────────────────────────────────────────
  login(payload: LoginPayload) {
    let body = new HttpParams()
      .set('username', payload.username)
      .set('password', payload.password);

    if (payload.tenant_id) {
      body = body.set('client_id', String(payload.tenant_id));
    }

    return this.http
      .post<AuthResponse>(
        `${environment.apiUrl}/auth/login`,
        body.toString(),
        { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
      )
      .pipe(
        switchMap(res => this.confirmarSessao(res)),
        tap(res => this._persistir(res)),
        catchError(err =>
          throwError(() => new Error(mensagemErroApi(err, 'Não foi possível entrar. Tente novamente.')))
        )
      );
  }

  // ── Troca de tenant ───────────────────────────────────────────
  trocarTenant(tenantId: number) {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/trocar-tenant`, { tenant_id: tenantId })
      .pipe(
        switchMap(res => this.confirmarSessao(res)),
        tap(res => {
          localStorage.removeItem(EMPRESA);
          localStorage.removeItem(EMPRESA_GLOBAL);
          this._persistir(res);
        }),
        catchError(err => throwError(() => new Error(mensagemErroApi(err, 'Não foi possível trocar o tenant.'))))
      );
  }

  private confirmarSessao(sessao: AuthResponse) {
    if (!sessao?.access_token) {
      return throwError(() => new Error('A API respondeu ao login sem emitir um token de acesso.'));
    }
    return this.http.get<Usuario>(`${environment.apiUrl}/auth/me`, {
      context: new HttpContext().set(VALIDAR_NOVO_TOKEN, true),
      headers: { Authorization: `Bearer ${sessao.access_token}` },
    }).pipe(
      catchError((erro: HttpErrorResponse) => {
        const referencia = erro.headers.get('X-Auth-Request-ID');
        const retorno = erro.status ? `HTTP ${erro.status}` : 'sem resposta da API';
        const mensagem = erro.status === 401
          ? 'O servidor rejeitou o token da nova sessão ao consultar /auth/me.'
          : erro.status === 200
            ? 'A rota /auth/me devolveu uma resposta que o CORUJA não conseguiu ler.'
            : `Não foi possível confirmar a sessão em /auth/me (${retorno}).`;
        return throwError(() => new Error(referencia ? `${mensagem} Referência ${referencia}.` : mensagem));
      }),
      map(usuario => {
        if (!usuario?.id) throw new Error('A rota /auth/me não identificou o usuário da nova sessão.');
        return { ...sessao, usuario };
      }),
    );
  }

  // ── Logout ────────────────────────────────────────────────────
  logout() {
    this.encerrarSessao();
  }

  expirarSessao(token: string): void {
    if (this._token() !== token) return;
    const tokenArmazenado = localStorage.getItem(TOKEN_KEY);
    this.encerrarSessao(!tokenArmazenado || tokenArmazenado === token);
  }

  private encerrarSessao(limparStorage = true): void {
    this.limparSessao(limparStorage);
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }

  private limparSessao(limparStorage = true): void {
    this.cancelarTimerExpiracao();
    if (limparStorage) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(TENANT_KEY);
      localStorage.removeItem(EMPRESA);
      localStorage.removeItem(EMPRESA_GLOBAL);
    }
    this._token.set(null);
    this._usuario.set(null);
  }

  private cancelarTimerExpiracao(): void {
    this.janela?.clearTimeout(this.timerExpiracao);
    this.timerExpiracao = undefined;
  }

  private readonly aoMudarVisibilidade = (): void => {
    if (this.documento.visibilityState === 'visible') this.verificarExpiracao();
  };

  private readonly verificarExpiracao = (): void => {
    this.cancelarTimerExpiracao();
    const token = this._token();
    if (!token) return;
    const expiraEm = this.expiraEm();
    if (expiraEm === Infinity) return;
    const restante = expiraEm - Date.now();
    if (restante <= 0) {
      this.expirarSessao(token);
      return;
    }
    this.timerExpiracao = this.janela?.setTimeout(this.verificarExpiracao, Math.min(restante, ATRASO_MAXIMO_TIMER));
  };

  getToken(): string | null {
    return this._usuario()?.id && this.expiraEm() > Date.now() ? this._token() : null;
  }

  // ── Verificação de permissão ──────────────────────────────────
  // permissoes chega como { modulo: ['visualizar','editar', ...] }
  temPermissao(recurso: RecursoSistema, acao: 'visualizar' | 'criar' | 'editar' | 'excluir' = 'visualizar'): boolean {
    const u = this._usuario();
    if (!u) return false;
    if (acao === 'visualizar' && ['gp_agenda', 'gp_reunioes', 'gp_pdi', 'gp_dho'].includes(recurso)) return true;
    if (recurso === 'chamados_geral' && acao === 'visualizar' && u.modulos_bi) {
      return u.modulos_bi.includes(recurso);
    }
    if (this.isAdmin()) return true;

    const acoes = u.permissoes?.[recurso] ?? [];
    return acoes.includes(acao) || (acao === 'visualizar' && (u.modulos_bi?.includes(recurso) ?? false));
  }

  // ── Persiste resposta do backend ──────────────────────────────
  private _persistir(res: AuthResponse) {
    const usuario = this._normalizarUsuario((res as any).usuario);

    localStorage.setItem(TOKEN_KEY, res.access_token);
    localStorage.setItem(USER_KEY, JSON.stringify(usuario));
    localStorage.setItem(TENANT_KEY, String(usuario.tenant_id ?? ''));

    this._token.set(res.access_token);
    this._usuario.set(usuario);
    this.verificarExpiracao();
  }

  // ── Normaliza resposta — garante campos obrigatórios ─────────
  private _normalizarUsuario(u: any): Usuario {
    return {
      id:           u.id,
      username:     u.username,
      nome:         u.nome,
      email:        u.email,

      tenant_id:    u.tenant_id,
      tenant_nome:  u.tenant_nome,
      tenant_slug:  u.tenant_slug,

      perfil_id:    u.perfil_id,
      perfil_nome:  u.perfil_nome ?? '',
      perfil_cor:   u.perfil_cor ?? '',
      is_admin:     !!u.is_admin,

      telefone: u.telefone ?? null,
      ativo: u.ativo ?? true,
      ultimo_acesso: u.ultimo_acesso ?? null,

      empresas: Array.isArray(u.empresas) ? u.empresas : [],
      tenants:  Array.isArray(u.tenants) ? u.tenants : [],

      permissoes: u.permissoes ?? {},
      modulos_bi: Array.isArray(u.modulos_bi) ? u.modulos_bi : undefined,
      empresas_bi: Array.isArray(u.empresas_bi) ? u.empresas_bi : undefined,
    };
  }

  private _parsarUsuarioStorage(): Usuario | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      if (!raw) return null;
      return this._normalizarUsuario(JSON.parse(raw));
    } catch {
      return null;
    }
  }
}
