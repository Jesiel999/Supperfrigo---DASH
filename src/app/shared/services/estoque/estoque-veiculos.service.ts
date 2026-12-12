import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';

import { EmpresaFilterService } from '../empresa-filter.service';
import { ApiService } from '../api.service';
import { AuthService } from '../../../auth/services/auth.service';
import { EstoqueVeiculoApiItem, EstoqueVeiculoFiltros, EstoqueVeiculosResumo } from '../../models/estoque/estoque.models';

@Injectable({ providedIn: 'root' })
export class EstoqueVeiculosService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  readonly empresaFilter = inject(EmpresaFilterService);

  readonly busca = signal('');
  readonly situacao = signal('');
  readonly disponibilidade = signal('');
  readonly saldo = signal<EstoqueVeiculoFiltros['saldo']>(undefined);
  readonly modelo = signal('');
  readonly ano = signal<number | null>(null);
  readonly reservado = signal('');
  readonly consignado = signal('');
  readonly pagina = signal(1);
  readonly limite = 50;
  readonly carregando = signal(false);
  readonly carregandoResumo = signal(false);
  readonly erro = signal<string | null>(null);
  readonly erroResumo = signal<string | null>(null);

  private readonly _dados = signal<EstoqueVeiculoApiItem[]>([]);
  private readonly _total = signal(0);
  private readonly _resumo = signal<EstoqueVeiculosResumo | null>(null);
  private requisicao?: Subscription;

  readonly dados = this._dados.asReadonly();
  readonly total = this._total.asReadonly();
  readonly resumo = this._resumo.asReadonly();
  readonly paginas = computed(() => Math.max(1, Math.ceil(this._total() / this.limite)));
  readonly ultimaAtualizacao = computed(() => this._resumo()?.totais.ultima_atualizacao ?? null);

  constructor() {
    effect(() => {
      const logado = this.auth.logado();
      this.empresaFilter.selecionadas();
      this.empresaFilter.todasSelecionadas();
      if (!logado) return;
      untracked(() => {
        this.pagina.set(1);
        this.carregar();
      });
    });
  }

  private filtros(): EstoqueVeiculoFiltros {
    const todas = this.empresaFilter.todasSelecionadas();
    const selecionadas = [...this.empresaFilter.selecionadas()].sort((a, b) => a - b);
    const ano = this.ano();
    const reservado = this.reservado();
    const consignado = this.consignado();
    return {
      ...(todas ? {} : { id_empresa: selecionadas }),
      sem_empresas: !todas && selecionadas.length === 0,
      saldo: this.saldo(),
      busca: this.busca().trim() || undefined,
      situacao: this.situacao() || undefined,
      disponibilidade: this.disponibilidade() || undefined,
      modelo: this.modelo().trim() || undefined,
      ano: ano ?? undefined,
      reservado: reservado === '' ? undefined : reservado === 'true',
      consignado: consignado === '' ? undefined : consignado === 'true',
      pagina: this.pagina(),
      limite: this.limite,
    };
  }

  carregar(): void {
    const filtros = this.filtros();
    this.requisicao?.unsubscribe();
    this._dados.set([]);
    this._total.set(0);
    this._resumo.set(null);
    this.carregando.set(true);
    this.carregandoResumo.set(true);
    this.erro.set(null);
    this.erroResumo.set(null);

    const requisicaoPagina = this.api.getEstoqueVeiculos(filtros).subscribe({
      next: pagina => {
        this._dados.set(pagina.data);
        this._total.set(pagina.total);
        this.carregando.set(false);
      },
      error: err => {
        console.error('Erro ao carregar listagem do estoque de veículos:', err);
        this.erro.set('Não foi possível carregar o estoque de veículos. Tente novamente.');
        this.carregando.set(false);
      },
    });

    const requisicaoResumo = this.api.getEstoqueVeiculosResumo(filtros).subscribe({
      next: resumo => {
        this._resumo.set(resumo);
        this.carregandoResumo.set(false);
      },
      error: err => {
        console.error('Erro ao carregar resumo do estoque de veículos:', err);
        this.erroResumo.set('Não foi possível carregar os indicadores e gráficos do estoque de veículos.');
        this.carregandoResumo.set(false);
      },
    });

    this.requisicao = new Subscription();
    this.requisicao.add(requisicaoPagina);
    this.requisicao.add(requisicaoResumo);
  }

  aplicarFiltros(): void {
    this.pagina.set(1);
    this.carregar();
  }

  paginaAnterior(): void {
    if (this.pagina() <= 1) return;
    this.pagina.update(valor => valor - 1);
    this.carregar();
  }

  proximaPagina(): void {
    if (this.pagina() >= this.paginas()) return;
    this.pagina.update(valor => valor + 1);
    this.carregar();
  }
}
