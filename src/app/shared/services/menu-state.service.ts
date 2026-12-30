import { Injectable, signal, computed, effect, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { MenuService } from '../services/menu.service';
import { RecursoSistema, SistemaMenu } from '../models/admin/usuario.models';
import { AREAS_OFICINA } from '../models/oficina.models';

@Injectable({ providedIn: 'root' })
export class MenuStateService {
  private readonly auth = inject(AuthService);
  private readonly menuService = inject(MenuService);

  private readonly _sistemas = signal<SistemaMenu[]>([]);
  // O menu pode ter sido carregado antes da troca de perfil ou da atualização da API.
  readonly sistemas = computed(() => this._sistemas().map(sistema => ({
    ...sistema,
    aplicacoes: sistema.aplicacoes.map(app => ({
      ...app,
      modulos: app.modulos.filter(m =>
        !m.codigo.startsWith('gp_') || this.auth.temPermissao(m.codigo as RecursoSistema)
      ),
    })).filter(app => app.modulos.length > 0),
  })).filter(sistema => sistema.aplicacoes.length > 0));

  private readonly router = inject(Router);
  readonly paginaAtual = computed(() => {
    const url = this.router.lastSuccessfulNavigation()?.finalUrl?.toString() ?? this.router.url;
    const caminho = url.split(/[?#]/)[0].replace(/\/$/, '');
    const atual = this.sistemas().flatMap(s => s.aplicacoes.flatMap(aplicacao =>
      aplicacao.modulos.map(modulo => ({ aplicacao, modulo }))
    )).filter(({ modulo: m }) => m.rota && (caminho === m.rota || caminho.startsWith(m.rota + '/')))
      .sort((a, b) => (b.modulo.rota?.length ?? 0) - (a.modulo.rota?.length ?? 0))[0];

    let rota = this.router.routerState.snapshot.root;
    while (rota.firstChild) rota = rota.firstChild;
    const nome = caminho.split('/').pop()?.replace(/[-_]/g, ' ') ?? '';
    return {
      inicio: caminho === '/home',
      aplicacao: atual?.aplicacao,
      titulo: atual?.modulo.nome ?? rota.data['menu']?.titulo ?? nome.charAt(0).toUpperCase() + nome.slice(1),
    };
  });

  private _carregado = false;

  constructor() {
    effect(() => {
      const logado = this.auth.logado();

      if (logado && !this._carregado) {
        this._carregado = true;
        this.menuService.obterMenu().subscribe({
          next: (r) => {
            // Uma permissão de leitura para as sete visões da mesma operação.
            for (const sistema of r.sistemas) {
              for (const app of sistema.aplicacoes) {
                app.modulos = app.modulos.flatMap(m => m.codigo === 'oficina'
                  ? AREAS_OFICINA.map(([id, nome]) => ({ codigo: 'oficina_' + id, nome, rota: '/oficina/' + id }))
                  : [m]);
              }
            }
            this._sistemas.set(r.sistemas);
          },
          error: (e) => {
            console.error('Erro ao carregar menu:', e);
            this._carregado = false;
          },
        });
      }

      if (!logado) {
        this._sistemas.set([]);
        this._carregado = false;
      }
    });
  }

  /** Força recarregar (chame após trocar de tenant, se necessário) */
  recarregar(): void {
    this._carregado = false;
    this._sistemas.set([]);
  }
}
