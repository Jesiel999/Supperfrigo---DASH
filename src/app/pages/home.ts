// src/app/pages/home.ts — tela inicial (todos os usuários caem aqui depois do login)
// Os cartões vêm das rotas (data: menu(...)) filtradas pelo seu AuthService.temPermissao.
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { IconComponent } from '../shared/components/icon/icon';
import { HomeService, ORDEM_CATEGORIAS } from '../shared/services/admin/home.service';
import { ItemHome, StatusIntegracao } from '../shared/models/admin/home.models';

@Component({
  selector: 'app-home',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, IconComponent],
  template: `
    <div class="home">
      <header class="hero">
        <div>
          <h1>{{ saudacao }}@if (home.nomeUsuario()) {, <span>{{ home.nomeUsuario() }}</span>}</h1>
          <p>{{ dataHoje }}</p>
        </div>
        <label class="busca">
          <app-icon name="search" />
          <input #campo type="search" placeholder="Buscar sistema ou tela" aria-label="Buscar sistema ou tela"
                 [value]="busca()" (input)="busca.set(campo.value)" />
        </label>
      </header>

      @if (busca().trim()) {
        <!-- Resultado da busca -->
        <section class="bloco">
          <h2 class="bloco-titulo" aria-live="polite">Resultados <small>{{ resultadoBusca().length }}</small></h2>
          @if (resultadoBusca().length) {
            <div class="grade">
              @for (m of resultadoBusca(); track m.id) {
                <ng-container [ngTemplateOutlet]="cartao" [ngTemplateOutletContext]="{ $implicit: m }" />
              }
            </div>
          } @else {
            <div class="sem-resultado">
              <p>Nenhum sistema ou tela encontrado para “{{ busca() }}”.</p>
              <button type="button" class="link" (click)="busca.set(''); campo.focus()">Limpar busca</button>
            </div>
          }
        </section>
      } @else {
        <!-- Favoritos -->
        @if (favoritos().length) {
          <section class="bloco">
            <h2 class="bloco-titulo"><app-icon name="star" /> Favoritos</h2>
            <div class="grade">
              @for (m of favoritos(); track m.id) {
                <ng-container [ngTemplateOutlet]="cartao" [ngTemplateOutletContext]="{ $implicit: m }" />
              }
            </div>
          </section>
        }

        <!-- Recentes -->
        @if (recentes().length) {
          <section class="bloco">
            <h2 class="bloco-titulo"><app-icon name="⏰" /> Acessados recentemente</h2>
            <div class="chips">
              @for (m of recentes(); track m.id) {
                <button type="button" class="chip" (click)="abrir(m)"><app-icon [name]="m.icone" /> {{ m.titulo }}</button>
              }
            </div>
          </section>
        }

        <!-- Widgets -->
        <section class="widgets">
          @if (home.temPermissao('chamados_geral')) {
          <article class="widget">
            <header class="widget-topo">
              <h2 class="card-title"><app-icon name="🎫" /> Chamados</h2>
              <a class="link" routerLink="/chamados/geral">Ver painel</a>
            </header>
            @if (home.resumoChamados(); as r) {
              <div class="numeros">
                <div><strong>{{ r.abertos }}</strong><span>Abertos</span></div>
                <div [class.alerta]="r.aguardandoVoce > 0"><strong>{{ r.aguardandoVoce }}</strong><span>Aguardando você</span></div>
                <div [class.alerta]="r.vencendoHoje > 0"><strong>{{ r.vencendoHoje }}</strong><span>Vencem hoje</span></div>
              </div>
            } @else {
              <p class="vazio">O resumo de chamados ainda não está disponível.</p>
            }
            <a class="btn-principal" href="https://supperfrigo.sults.com.br/ordem-servico/novo" target="_blank" rel="noopener noreferrer">Abrir chamado <app-icon name="external" /></a>
          </article>
          }

          <article class="widget">
            <header class="widget-topo"><h2 class="card-title"><app-icon name="bell" /> Avisos e comunicados</h2></header>
            @if (home.carregandoAvisos()) {
              <p class="vazio" role="status">Carregando avisos…</p>
            } @else if (home.erroAvisos()) {
              <p class="erro" role="status">Não foi possível carregar os avisos.</p>
              <button class="link" type="button" (click)="home.carregarAvisos()">Tentar novamente</button>
            } @else if (home.avisos().length) {
              <ul class="avisos">
                @for (a of home.avisos(); track a.id) {
                  <li>
                    <div class="aviso-linha">
                      @if (a.tag) { <span class="tag" [class]="'tag tag-' + a.tag.toLowerCase()">{{ a.tag }}</span> }
                      <span class="aviso-data">{{ formatarData(a.data) }}</span>
                    </div>
                    <h3 class="aviso-titulo heading-item">{{ a.titulo }}</h3>
                  </li>
                }
              </ul>
            } @else {
              <p class="vazio">Nenhum aviso no momento.</p>
            }
          </article>

          <article class="widget">
            <header class="widget-topo">
              <h2 class="card-title"><app-icon name="activity" /> Integrações</h2>
              <button type="button" class="link" [disabled]="home.carregandoIntegracoes()"
                      (click)="home.carregarIntegracoes()">
                <app-icon name="refresh" /> {{ home.carregandoIntegracoes() ? 'Consultando…' : 'Atualizar' }}
              </button>
            </header>
            @if (home.erroIntegracoes()) {
              <p class="erro" role="status">Não foi possível atualizar as integrações.@if (home.integracoes().length) { Exibindo a última consulta.}</p>
            }
            @if (home.integracoes().length) {
              <ul class="integracoes">
                @for (i of home.integracoes(); track i.id) {
                  <li>
                    <span class="ponto" [class]="'ponto ponto-' + i.status" aria-hidden="true"></span>
                    <span class="int-nome">{{ i.nome }}@if (i.tenant) { <small> · {{ i.tenant }}</small> }</span>
                    <span class="int-hora" [class]="'int-hora status-' + i.status">
                      {{ rotuloStatus(i.status) }}
                      @if (i.atualizadoEm) {
                        <small>Último sucesso {{ formatarDataHora(i.atualizadoEm) }}</small>
                      }
                    </span>
                  </li>
                }
              </ul>
            } @else if (!home.erroIntegracoes() && !home.carregandoIntegracoes()) {
              <p class="vazio">Sem informações de sincronização.</p>
            }
          </article>
        </section>

        <section class="bloco">
          <h2 class="bloco-titulo" aria-live="polite">Sistemas e telas <small>{{ modulos().length }}</small></h2>
          @if (grupos().length > 1) {
            <div class="categorias" role="group" aria-label="Filtrar por categoria">
              <button type="button" [attr.aria-pressed]="!categoria()" (click)="categoria.set('')">Todos</button>
              @for (g of grupos(); track g.categoria) {
                <button type="button" [attr.aria-pressed]="categoria() === g.categoria"
                        (click)="categoria.set(g.categoria)">{{ g.categoria }}</button>
              }
            </div>
          }
          <div class="grade">
            @for (m of modulos(); track m.id) {
              <ng-container [ngTemplateOutlet]="cartao" [ngTemplateOutletContext]="{ $implicit: m }" />
            } @empty {
              <p class="vazio">Nenhuma tela disponível para este perfil.</p>
            }
          </div>
        </section>
      }
    </div>

    <!-- Cartão de sistema -->
    <ng-template #cartao let-m>
      <div class="cartao">
        <button type="button" class="abrir" (click)="abrir(m)">
          <span class="cartao-icone"><app-icon [name]="m.icone" /></span>
          <span class="cartao-corpo">
            <span class="heading-item">{{ m.titulo }}</span>
            @if (m.sistema && m.sistema !== m.categoria) { <span class="selo">{{ m.sistema }}</span> }
            <span class="cartao-desc">{{ m.descricao }}</span>
          </span>
        </button>
        <button type="button" class="fav" [attr.aria-pressed]="ehFavorito(m.id)"
                [attr.aria-label]="'Favorito: ' + m.titulo"
                [title]="ehFavorito(m.id) ? 'Remover dos favoritos' : 'Adicionar aos favoritos'"
                (click)="home.alternarFavorito(m.id)">
          <app-icon name="star" [filled]="ehFavorito(m.id)" />
        </button>
      </div>
    </ng-template>
  `,
  styleUrl: './home.scss',
})
export class HomeComponent implements OnInit {
  protected readonly home = inject(HomeService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.home.carregarWidgets();
    // mantém o status das integrações fresco enquanto a Home estiver aberta
    interval(5 * 60_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.home.carregarIntegracoes());
  }

  protected rotuloStatus(status: StatusIntegracao['status']): string {
    return {
      ok: 'Em dia', atrasado: 'Atrasado', erro: 'Sem atualização', falha: 'Falha na sincronização',
    }[status];
  }
  private readonly router = inject(Router);

  protected readonly busca = signal('');

  protected readonly dataHoje = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());

  protected readonly saudacao = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  })();

  private _norm(v: string): string {
    return (v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  private readonly _porId = computed(() => new Map(this.home.itensLiberados().map(m => [m.id, m])));

  protected readonly favoritos = computed(() =>
    this.home.favoritos().map(id => this._porId().get(id)).filter((m): m is ItemHome => !!m)
  );

  protected readonly recentes = computed(() =>
    this.home.recentes().map(id => this._porId().get(id)).filter((m): m is ItemHome => !!m)
  );

  protected readonly grupos = computed(() => {
    const itens = this.home.itensLiberados();
    const categorias = new Set([...ORDEM_CATEGORIAS, ...itens.map(m => m.categoria)]);
    return [...categorias]
      .map(categoria => ({ categoria, itens: itens.filter(m => m.categoria === categoria) }))
      .filter(g => g.itens.length);
  });

  protected readonly categoria = signal('');
  protected readonly modulos = computed(() => {
    const grupo = this.grupos().find(g => g.categoria === this.categoria());
    return grupo?.itens ?? this.grupos().flatMap(g => g.itens);
  });

  protected readonly resultadoBusca = computed(() => {
    const q = this._norm(this.busca().trim());
    if (!q) return [];
    return this.home.itensLiberados().filter(m =>
      this._norm(`${m.titulo} ${m.descricao} ${m.categoria} ${m.sistema ?? ''}`).includes(q)
    );
  });

  protected ehFavorito(id: string): boolean {
    return this.home.favoritos().includes(id);
  }

  protected abrir(m: ItemHome): void {
    this.home.registrarAcesso(m.id);
    this.router.navigateByUrl(m.rota);
  }

  protected formatarData(iso: string): string {
    const [a, m, d] = (iso ?? '').slice(0, 10).split('-');
    return d && m && a ? `${d}/${m}/${a}` : iso;
  }

  protected formatarDataHora(iso: string): string {
    const dt = new Date(iso.replace(' ', 'T'));
    return isNaN(dt.getTime())
      ? iso
      : new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(dt);
  }
}
