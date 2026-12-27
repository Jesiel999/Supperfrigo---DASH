// src/app/pages/home.service.ts
// A Home NÃO tem catálogo próprio: monta os cartões lendo as rotas do app (Router.config)
// e filtra pelo mesmo controle de permissão do sistema (AuthService.temPermissao).
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router, Route } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { ApiService } from '../api.service';
import { MenuRota } from '../../../auth/menu-rota';
import { RecursoSistema } from '../../models/admin/usuario.models';
import { ResumoChamados, Aviso, StatusIntegracao, ItemHome } from '../../models/admin/home.models';

/** Nome exibido de cada grupo (primeiro segmento da rota) e a ordem em que aparecem. */
const CATEGORIAS: Record<string, string> = {
  chamados: 'Atendimento',
  planejamento: 'Planejamento',
  'gestao-pessoas': 'Gestão de Pessoas',
  financeiro: 'Financeiro',
  oficina: 'Oficina',
  comercial: 'Comercial',
  estoque: 'Estoque',
  telemetria: 'Telemetria',
  admin: 'Administração',
};
export const ORDEM_CATEGORIAS = Object.values(CATEGORIAS);

const CHAVE_FAVORITOS = 'home-favoritos';
const CHAVE_RECENTES = 'home-recentes';
const MAX_RECENTES = 6;

@Injectable({ providedIn: 'root' })
export class HomeService {
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);

  readonly nomeUsuario = computed(() => this.auth.usuario()?.nome?.trim().split(/\s+/)[0] ?? '');

  /** Todas as rotas que publicaram `data: menu(...)`. */
  private readonly catalogo: ItemHome[] = this._montarCatalogo(this.router.config);

  /** Só o que o usuário pode abrir (mesma regra do permissaoGuard). */
  readonly itensLiberados = computed(() => this.catalogo.filter(i => this.auth.temPermissao(i.recurso)));

  readonly favoritos = signal<string[]>(this._ler(CHAVE_FAVORITOS));
  readonly recentes = signal<string[]>(this._ler(CHAVE_RECENTES));

  // ─── Widgets: começam vazios (a Home mostra "não conectado"); alimente com suas APIs ───
  readonly resumoChamados = signal<ResumoChamados | null>(null);
  readonly avisos = signal<Aviso[]>([]);
  readonly carregandoAvisos = signal(false);
  readonly erroAvisos = signal(false);
  readonly integracoes = signal<StatusIntegracao[]>([]);
  readonly carregandoIntegracoes = signal(false);
  readonly erroIntegracoes = signal(false);

  /** Avisos + status das integrações (a Home chama ao abrir). */
  carregarWidgets(): void {
    this.carregarAvisos();
    this.carregarIntegracoes();
  }

  carregarAvisos(): void {
    if (this.carregandoAvisos()) return;
    this.carregandoAvisos.set(true);
    this.erroAvisos.set(false);
    this.api.getAvisos().pipe(finalize(() => this.carregandoAvisos.set(false))).subscribe({
      next: r => this.avisos.set(r.data ?? []),
      error: () => {
        this.avisos.set([]);
        this.erroAvisos.set(true);
      },
    });
  }

  carregarIntegracoes(): void {
    if (this.carregandoIntegracoes()) return;
    this.carregandoIntegracoes.set(true);
    this.api.getStatusIntegracoes().pipe(finalize(() => this.carregandoIntegracoes.set(false))).subscribe({
      next: r => {
        this.integracoes.set(r.data ?? []);
        this.erroIntegracoes.set(false);
      },
      error: () => this.erroIntegracoes.set(true),
    });
  }

  temPermissao(recurso: RecursoSistema): boolean {
    return this.auth.temPermissao(recurso);
  }

  alternarFavorito(id: string): void {
    const atual = this.favoritos();
    this._salvar(CHAVE_FAVORITOS, this.favoritos, atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id]);
  }

  registrarAcesso(id: string): void {
    this._salvar(CHAVE_RECENTES, this.recentes, [id, ...this.recentes().filter(x => x !== id)].slice(0, MAX_RECENTES));
  }

  private _montarCatalogo(rotas: Route[]): ItemHome[] {
    const itens: ItemHome[] = [];
    for (const pai of rotas) {
      if (!pai.path) continue;
      for (const filho of pai.children ?? []) {
        const m = (filho.data as { menu?: MenuRota } | undefined)?.menu;
        if (!m || filho.path === undefined || filho.path.includes(':')) continue;
        itens.push({
          ...m,
          id: `${pai.path}/${filho.path}`,
          rota: filho.path ? `/${pai.path}/${filho.path}` : `/${pai.path}`,
          categoria: CATEGORIAS[pai.path] ?? pai.path.charAt(0).toUpperCase() + pai.path.slice(1),
        });
      }
    }
    return itens;
  }

  private _ler(chave: string): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(chave) ?? '[]');
      return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
    } catch { return []; }
  }

  private _salvar(chave: string, alvo: { set(v: string[]): void }, valor: string[]): void {
    alvo.set(valor);
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* só na sessão */ }
  }
}
