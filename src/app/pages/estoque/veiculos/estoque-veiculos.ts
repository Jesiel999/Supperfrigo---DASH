import { Component, computed, inject } from '@angular/core';
import { ColDef } from 'ag-grid-community';

import { DataTableComponent } from '../../../shared/components/data-table/data-table';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { TopDevedoresBarComponent } from '../../../shared/components/line-bar/line-bar';
import { EstoqueVeiculoApiItem, RankingEstoqueItem } from '../../../shared/models/estoque/estoque.models';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { EstoqueVeiculosService } from '../../../shared/services/estoque/estoque-veiculos.service';

@Component({
  selector: 'app-estoque-veiculos',
  standalone: true,
  imports: [DataTableComponent, KpiCardComponent, TopDevedoresBarComponent],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1 class="page-title">Estoque disponível de <span>veículos</span></h1>
          <p class="page-sub">Última atualização: <strong>{{ svc.ultimaAtualizacao() || '—' }}</strong></p>
        </div>
        <div class="filters">
          <input type="search" placeholder="Código, placa, chassi ou modelo" [value]="svc.busca()"
            (input)="svc.busca.set($any($event.target).value)" (keydown.enter)="svc.aplicarFiltros()" />
          <select aria-label="Saldo de estoque" [value]="svc.saldo() ?? ''"
            (change)="svc.saldo.set($any($event.target).value || undefined)">
            <option value="">Saldo de estoque: todos</option>
            <option value="COM_SALDO">Com saldo em estoque</option>
            <option value="SEM_SALDO">Sem saldo em estoque</option>
          </select>
          <select [value]="svc.situacao()" (change)="svc.situacao.set($any($event.target).value)">
            <option value="">Todas as situações</option>
            @for (item of svc.resumo()?.por_situacao ?? []; track item.nome) {
              <option [value]="item.nome">{{ item.nome }}</option>
            }
          </select>
          <select [value]="svc.disponibilidade()" (change)="svc.disponibilidade.set($any($event.target).value)">
            <option value="">Todas as disponibilidades</option>
            @for (item of svc.resumo()?.por_disponibilidade ?? []; track item.nome) {
              <option [value]="item.nome">{{ item.nome }}</option>
            }
          </select>
          <input type="number" min="1900" max="2100" placeholder="Ano modelo" [value]="svc.ano() ?? ''"
            (input)="svc.ano.set($any($event.target).value ? +$any($event.target).value : null)" />
          <select [value]="svc.reservado()" (change)="svc.reservado.set($any($event.target).value)">
            <option value="">Reserva: todos</option><option value="true">Reservados</option><option value="false">Não reservados</option>
          </select>
          <select [value]="svc.consignado()" (change)="svc.consignado.set($any($event.target).value)">
            <option value="">Consignação: todos</option><option value="true">Consignados</option><option value="false">Próprios</option>
          </select>
          <button type="button" (click)="svc.aplicarFiltros()">Aplicar</button>
        </div>
      </header>

      <section class="kpis">
        @if (svc.erroResumo()) {
          <p class="error resumo-error" role="alert">{{ svc.erroResumo() }}</p>
        } @else if (svc.carregandoResumo()) {
          <p class="summary-loading" role="status">Carregando indicadores do estoque de veículos…</p>
        }
        <app-kpi-card label="Veículos com saldo" icon="🚗" variant="info" [value]="svc.resumo()?.totais?.ativos ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Reservados" icon="🔒" variant="warning" [value]="svc.resumo()?.totais?.reservados ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Custo conhecido" icon="💰" variant="success" [value]="svc.resumo()?.totais?.custo_total ?? 0" [isCurrency]="true" [showDelta]="false" />
        <app-kpi-card label="Margem bruta potencial" icon="📊" variant="info" [value]="svc.resumo()?.totais?.margem_bruta_potencial ?? 0" [isCurrency]="true" [showDelta]="false" />
      </section>

      @if ((svc.resumo()?.totais?.sem_custo ?? 0) > 0 || (svc.resumo()?.totais?.sem_preco ?? 0) > 0) {
        <p class="limitation">{{ (svc.resumo()?.totais?.veiculos ?? 0) - (svc.resumo()?.totais?.sem_custo ?? 0) }} veículo(s) com custo conhecido, {{ svc.resumo()?.totais?.sem_custo }} sem custo e {{ svc.resumo()?.totais?.sem_preco }} sem preço de venda.</p>
      }

      <section class="charts">
        <div class="card">
          <h2>Veículos por situação</h2>
          <app-top-devedores-bar [data]="porSituacao()" valueFormat="quantity" [showDays]="false" [showPercentage]="true" />
        </div>
        <div class="card">
          <h2>Veículos por disponibilidade</h2>
          <app-top-devedores-bar [data]="porDisponibilidade()" valueFormat="quantity" [showDays]="false" [showPercentage]="true"
            [valueColors]="['#1F8A8C']" [barColors]="['#1F8A8C']" />
        </div>
      </section>

      <section class="card">
        <div class="table-head"><div><h2>Veículos</h2><p>{{ svc.total() }} registros</p></div>
          <button type="button" (click)="exportar()" [disabled]="!svc.dados().length">Exportar página</button></div>
        @if (svc.erro()) { <p class="error" role="alert">{{ svc.erro() }}</p> }
        @if (svc.carregando()) { <p role="status">Carregando posição de estoque…</p> }
        @if (!svc.carregando() && !svc.erro() && svc.total() === 0) { <p class="empty">Nenhum veículo encontrado para os filtros selecionados.</p> }
        <app-data-table [dados]="svc.dados()" [colunas]="colunas" rotulo="veículos" [altura]="520" />
        <div class="pagination"><button type="button" (click)="svc.paginaAnterior()" [disabled]="svc.pagina() <= 1 || svc.carregando()">Anterior</button>
          <span>Página {{ svc.pagina() }} de {{ svc.paginas() }}</span>
          <button type="button" (click)="svc.proximaPagina()" [disabled]="svc.pagina() >= svc.paginas() || svc.carregando()">Próxima</button></div>
      </section>
    </div>
  `,
  styles: [`
    :host { display:block; color:var(--text); }
    .page { display:grid; gap:18px; }
    .page-header,.table-head { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; flex-wrap:wrap; }
    h1,h2,p { margin:0; }
    h2 { font-size:16px; margin-bottom:12px; }
    .page-title { font-size:26px; }.page-title span { color:#f43f5e; }
    .page-sub,.table-head p,.limitation { color:var(--muted); font-size:13px; margin-top:6px; }
    .filters { display:flex; flex-wrap:wrap; gap:8px; }
    input,select,button { min-height:38px; padding:7px 10px; border-radius:8px; border:1px solid var(--border); background:var(--surface); color:var(--text); }
    button { cursor:pointer; } button:disabled { opacity:.5; cursor:default; }
    .kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:14px; }
    .resumo-error,.summary-loading { grid-column:1 / -1; margin:0; }
    .charts { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
    .card { min-width:0; background:var(--card); border:1px solid var(--border); border-radius:14px; padding:16px; }
    .table-head { align-items:center; margin-bottom:12px; }
    .pagination { display:flex; justify-content:flex-end; align-items:center; gap:12px; margin-top:12px; }
    .empty,.error { padding:12px 0; color:var(--muted); }.error { color:#f87171; }
    @media(max-width:900px) { .kpis { grid-template-columns:repeat(2,minmax(0,1fr)); } .charts { grid-template-columns:1fr; } }
    @media(max-width:560px) { .kpis { grid-template-columns:1fr; } .page-title { font-size:22px; } input,select { flex:1 1 100%; } }
  `],
})
export class EstoqueVeiculosComponent {
  protected readonly svc = inject(EstoqueVeiculosService);
  private readonly excel = inject(ExcelExportService);

  protected readonly colunas: ColDef<EstoqueVeiculoApiItem>[] = [
    { field: 'codigo', headerName: 'Código', width: 100, pinned: 'left' },
    { field: 'nome_empresa', headerName: 'Empresa', width: 170 },
    { field: 'placa', headerName: 'Placa', width: 110 },
    { field: 'chassi', headerName: 'Chassi', width: 170 },
    { field: 'modelo', headerName: 'Modelo', width: 220 },
    { field: 'ano_fabricacao', headerName: 'Ano fab.', width: 105 },
    { field: 'ano_modelo', headerName: 'Ano modelo', width: 110 },
    { field: 'quilometragem', headerName: 'Quilometragem', width: 130 },
    { field: 'situacao', headerName: 'Situação', width: 145 },
    { field: 'disponibilidade', headerName: 'Disponibilidade', width: 150 },
    { field: 'ativo_no_estoque', headerName: 'Saldo em estoque', width: 145, valueFormatter: p => this.saldoEstoque(p.value) },
    { field: 'reservado', headerName: 'Reservado', width: 105 },
    { field: 'consignado', headerName: 'Consignado', width: 105 },
    { field: 'custo_total', headerName: 'Custo total', width: 140, valueFormatter: p => this.moeda(p.value) },
    { field: 'preco_efetivo', headerName: 'Preço efetivo', width: 145, valueFormatter: p => this.moeda(p.value) },
    { field: 'margem_bruta', headerName: 'Margem potencial', width: 155, valueFormatter: p => this.moeda(p.value) },
    { field: 'dias_estoque', headerName: 'Dias em estoque', width: 130 },
    { field: 'atualizado_em', headerName: 'Atualizado em', width: 165 },
  ];

  protected readonly porSituacao = computed(() => this.ranking(this.svc.resumo()?.por_situacao ?? []));
  protected readonly porDisponibilidade = computed(() => this.ranking(this.svc.resumo()?.por_disponibilidade ?? []));

  private ranking(linhas: Array<{ nome: string; quantidade: number }>): RankingEstoqueItem[] {
    const total = linhas.reduce((soma, item) => soma + Number(item.quantidade || 0), 0);
    return linhas.map(item => ({
      nome: item.nome,
      valor: Number(item.quantidade || 0),
      percentual: total ? Number(item.quantidade || 0) * 100 / total : 0,
      diasAtrasoMedio: 0,
    }));
  }

  private moeda(valor: unknown): string {
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—';
  }

  private saldoEstoque(ativo: EstoqueVeiculoApiItem['ativo_no_estoque']): string {
    return ativo ? 'Com saldo' : 'Sem saldo';
  }

  exportar(): void {
    const linhas = this.svc.dados().map(v => ({
      Código: v.codigo, Empresa: v.nome_empresa, Placa: v.placa, Chassi: v.chassi,
      Modelo: v.modelo, 'Ano fabricação': v.ano_fabricacao, 'Ano modelo': v.ano_modelo,
      Quilometragem: v.quilometragem, Situação: v.situacao, Disponibilidade: v.disponibilidade,
      'Saldo em estoque': this.saldoEstoque(v.ativo_no_estoque),
      Reservado: v.reservado, Consignado: v.consignado, 'Custo total': v.custo_total,
      'Preço efetivo': v.preco_efetivo, 'Margem potencial': v.margem_bruta,
      'Dias em estoque': v.dias_estoque, 'Última atualização': v.atualizado_em,
    }));
    this.excel.exportar(linhas, 'estoque_disponivel_veiculos_pagina');
  }
}
