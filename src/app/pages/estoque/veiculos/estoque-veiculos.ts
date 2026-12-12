import { Component, computed, inject, signal } from '@angular/core';
import { ColDef } from 'ag-grid-community';
import { firstValueFrom } from 'rxjs';

import { DataTableComponent, TotalConfig } from '../../../shared/components/data-table/data-table';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card';
import { TopDevedoresBarComponent } from '../../../shared/components/line-bar/line-bar';
import { MultiSelectFilterComponent } from '../../../shared/components/multi-select-filter/pessoa_filter';
import { HelpItem } from '../../../shared/models/config.models';
import { EstoqueVeiculoApiItem, RankingEstoqueItem } from '../../../shared/models/estoque/estoque.models';
import { ExcelExportService } from '../../../shared/services/excel-export.service';
import { EstoqueVeiculosService, formatarMarcaModelo } from '../../../shared/services/estoque/estoque-veiculos.service';

@Component({
  selector: 'app-estoque-veiculos',
  standalone: true,
  imports: [DataTableComponent, KpiCardComponent, TopDevedoresBarComponent, MultiSelectFilterComponent],
  template: `
    <div class="page">
      <header class="page-header">
        <div>
          <h1 class="page-title">Estoque disponível de <span>veículos</span></h1>
          <p class="page-sub">Última atualização <strong>{{ svc.ultimaAtualizacaoFormatada() }}</strong></p>
          <p class="page-sub">Próxima atualização prevista <strong>{{ svc.proximaAtualizacaoFormatada() }}</strong></p>
        </div>
        <div class="filters">
          <input type="search" placeholder="Código, placa, chassi, marca ou modelo" [value]="svc.busca()"
            (input)="svc.busca.set($any($event.target).value)" (keydown.enter)="svc.aplicarFiltros()" />
          <app-multi-select-filter label="Marca/Modelo" icon="🚗" [mostrarId]="false"
            [opcoes]="svc.opcoesMarcaModelo()" [selecionados]="svc.marcaModelosSelecionados()"
            (toggleId)="svc.alternarMarcaModelo($event)" (toggleTodasEvt)="svc.alternarTodasMarcasModelos()" />
          <select aria-label="Saldo de estoque" [value]="svc.saldo() ?? ''"
            (change)="svc.saldo.set($any($event.target).value || undefined)">
            <option value="">Saldo de estoque: todos</option>
            <option value="COM_SALDO">Com saldo em estoque</option>
            <option value="SEM_SALDO">Sem saldo em estoque</option>
          </select>
          <select [value]="svc.situacao()" (change)="svc.situacao.set($any($event.target).value)">
            <option value="">Todas as situações</option>
            @for (item of svc.situacoes(); track item) {
              <option [value]="item">{{ item }}</option>
            }
          </select>
          <select [value]="svc.disponibilidade()" (change)="svc.disponibilidade.set($any($event.target).value)">
            <option value="">Todas as disponibilidades</option>
            @for (item of svc.disponibilidades(); track item) {
              <option [value]="item">{{ item }}</option>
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
          <button type="button" class="btn-filtrar" (click)="svc.aplicarFiltros()">Filtrar</button>
          <button type="button" class="help-btn" aria-label="Ajuda do dashboard" title="Ajuda do dashboard"
            (click)="ajudaDialog.showModal()">?</button>
        </div>
      </header>
      @if (svc.erroCatalogo()) {
        <p class="error" role="alert">Não foi possível carregar as opções dos filtros de veículos.</p>
      }

      <dialog #ajudaDialog class="help-modal" aria-labelledby="estoque-ajuda-titulo">
        <header class="help-header"><h2 id="estoque-ajuda-titulo">Como interpretar o estoque de veículos</h2>
          <button type="button" aria-label="Fechar ajuda" (click)="ajudaDialog.close()">✕</button></header>
        <dl class="help-body">
          @for (item of ajuda; track item.titulo) {
            <div><dt>{{ item.titulo }}</dt><dd>{{ item.descricao }}</dd></div>
          }
        </dl>
        <footer><button type="button" class="btn-filtrar" (click)="ajudaDialog.close()">Entendi</button></footer>
      </dialog>

      <section class="kpis">
        @if (svc.erroResumo()) {
          <p class="error resumo-error" role="alert">{{ svc.erroResumo() }}</p>
        } @else if (svc.carregandoResumo()) {
          <p class="summary-loading" role="status">Carregando indicadores do estoque de veículos…</p>
        }
        <app-kpi-card label="Quantidade total" icon="🚗" variant="info" [value]="svc.resumo()?.totais?.veiculos ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Veículos com saldo" icon="📦" variant="info" [value]="svc.resumo()?.totais?.ativos ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Reservados" icon="🔒" variant="warning" [value]="svc.resumo()?.totais?.reservados ?? 0" [isCurrency]="false" [showDelta]="false" />
        <app-kpi-card label="Custo total de compra" icon="💰" variant="success" [value]="custoCompra()"
          [isCurrency]="true" currencyDigits="1.2-2" [showDelta]="false" />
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

      <section class="card grafico-marca-modelo" aria-labelledby="estoque-por-marca-modelo">
        <h2 id="estoque-por-marca-modelo">Veículos por marca/modelo</h2>
        <p class="page-sub">Quantidade de veículos e custo total de compra</p>
        <app-top-devedores-bar [data]="porMarcaModelo()" valueFormat="quantity" [showDays]="false"
          [showPercentage]="false" [barColors]="['#1F8A8C']" />
      </section>

      <section class="card">
        <div class="table-head"><div><h2>Veículos</h2><p>{{ svc.total() }} registros</p></div>
          <button type="button" (click)="exportar()" [disabled]="!svc.total() || svc.carregando() || exportando()">
            {{ exportando() ? 'Exportando…' : 'Exportar Excel' }}
          </button></div>
        @if (erroExportacao()) { <p class="error" role="alert">{{ erroExportacao() }}</p> }
        @if (svc.erro()) { <p class="error" role="alert">{{ svc.erro() }}</p> }
        @if (svc.carregando()) { <p role="status">Carregando posição de estoque…</p> }
        @if (!svc.carregando() && !svc.erro() && svc.total() === 0) { <p class="empty">Nenhum veículo encontrado para os filtros selecionados.</p> }
        <app-data-table [dados]="svc.dados()" [colunas]="colunas" [totais]="totaisPagina" rotulo="veículos" [altura]="520" />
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
    .filters { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
    input,select,button { min-height:38px; padding:7px 10px; border-radius:8px; border:1px solid var(--border); background:var(--surface); color:var(--text); }
    button { cursor:pointer; } button:disabled { opacity:.5; cursor:default; }
    .btn-filtrar { background:rgba(244,63,94,.14); border:1px solid rgba(244,63,94,.3); color:#f43f5e;
      font:500 12px 'Outfit', sans-serif; min-height:auto; padding:5px 14px; }
    .btn-filtrar:hover { background:rgba(244,63,94,.25); }
    .help-btn { width:34px; height:34px; min-height:0; padding:0; border-radius:50%; color:var(--muted);
      background:rgba(255,255,255,.05); font-size:15px; font-weight:700; }
    .help-btn:hover { background:#f43f5e; border-color:#f43f5e; color:white; }
    .help-modal { width:min(720px, 90vw); max-height:85vh; box-sizing:border-box; padding:20px;
      border:1px solid var(--border); border-radius:16px; background:var(--modal-bg, var(--surface)); color:var(--text); }
    .help-modal::backdrop { background:var(--backdrop, rgba(0,0,0,.55)); }
    .help-header { display:flex; align-items:center; justify-content:space-between; gap:12px; }
    .help-header h2 { margin:0; }
    .help-body { display:grid; gap:10px; }
    .help-body div { background:var(--tint-2); padding:10px 12px; border-radius:8px; }
    .help-body dt { font-weight:600; }
    .help-body dd { margin:4px 0 0; color:var(--muted); }
    .help-modal footer { display:flex; justify-content:flex-end; }
    .kpis { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:14px; }
    .resumo-error,.summary-loading { grid-column:1 / -1; margin:0; }
    .charts { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; }
    .card { min-width:0; background:var(--card); border:1px solid var(--border); border-radius:14px; padding:16px; }
    .table-head { align-items:center; margin-bottom:12px; }
    .grafico-marca-modelo h2 { margin-bottom:4px; }
    .grafico-marca-modelo .page-sub { margin-bottom:10px; }
    .pagination { display:flex; justify-content:flex-end; align-items:center; gap:12px; margin-top:12px; }
    .empty,.error { padding:12px 0; color:var(--muted); }.error { color:#f87171; }
    @media(max-width:900px) { .kpis { grid-template-columns:repeat(2,minmax(0,1fr)); } .charts { grid-template-columns:1fr; } }
    @media(max-width:560px) { .kpis { grid-template-columns:1fr; } .page-title { font-size:22px; } input,select { flex:1 1 100%; } }
  `],
})
export class EstoqueVeiculosComponent {
  protected readonly svc = inject(EstoqueVeiculosService);
  private readonly excel = inject(ExcelExportService);

  protected readonly exportando = signal(false);
  protected readonly erroExportacao = signal<string | null>(null);
  protected readonly ajuda: HelpItem[] = [
    { titulo: 'Quantidade total', descricao: 'Número de veículos de todas as páginas do estoque filtrado.' },
    { titulo: 'Veículos com saldo', descricao: 'Quantidade de veículos ativos no estoque dentro dos filtros aplicados.' },
    { titulo: 'Reservados', descricao: 'Quantidade de veículos marcados como reservados no resultado filtrado.' },
<<<<<<< HEAD
    { titulo: 'Custo total de compra', descricao: 'Soma do valor de compra dos veículos filtrados. Quando esse valor está ausente, é usado o custo total registrado, que pode incluir despesas.' },
=======
<<<<<<< HEAD
    { titulo: 'Custo total de compra', descricao: 'Soma do valor de compra dos veículos filtrados. Quando esse valor está ausente, é usado o custo total registrado, que pode incluir despesas.' },
=======
    { titulo: 'Custo total de compra', descricao: 'Soma do valor de compra informado para os veículos do estoque filtrado.' },
>>>>>>> 41772d68e0414629f50c2af19d6350b8bf6232e6
>>>>>>> 68739961c2cc637e1053e2716376766f96f1a0af
    { titulo: 'Margem bruta potencial', descricao: 'Soma das margens calculadas na origem com o preço efetivo e o custo que inclui despesas registradas.' },
    { titulo: 'Veículos por situação', descricao: 'Quantidade e participação dos veículos em cada situação do estoque.' },
    { titulo: 'Veículos por disponibilidade', descricao: 'Quantidade e participação dos veículos em cada classificação de disponibilidade.' },
    { titulo: 'Veículos por marca/modelo', descricao: 'Cada barra representa a participação na quantidade total, com o número de veículos e a soma dos valores de compra ao lado.' },
    { titulo: 'Atualizações', descricao: 'A última atualização mostra a última carga concluída ou a última alteração dos dados, se ainda não houver histórico. A próxima é o horário previsto pelo agendamento.' },
    { titulo: 'Tabela e exportação', descricao: 'O rodapé da tabela soma a página exibida. O Excel inclui todas as páginas filtradas, os indicadores e os agrupamentos.' },
  ];

  protected readonly totaisPagina: TotalConfig<EstoqueVeiculoApiItem>[] = [
    { campo: 'quantidade', label: 'Quantidade na página', tipo: 'numero', valor: () => 1 },
<<<<<<< HEAD
    { campo: 'valor_compra', label: 'Custo na página', tipo: 'moeda', valor: v => this.custoVeiculo(v) ?? 0 },
=======
<<<<<<< HEAD
    { campo: 'valor_compra', label: 'Custo na página', tipo: 'moeda', valor: v => this.custoVeiculo(v) ?? 0 },
=======
    { campo: 'valor_compra', label: 'Custo na página', tipo: 'moeda' },
>>>>>>> 41772d68e0414629f50c2af19d6350b8bf6232e6
>>>>>>> 68739961c2cc637e1053e2716376766f96f1a0af
  ];

  protected readonly custoCompra = computed(() => {
    const totais = this.svc.resumo()?.totais;
    return totais && totais.veiculos > totais.sem_custo ? totais.custo_total : null;
  });

  protected readonly colunas: ColDef<EstoqueVeiculoApiItem>[] = [
    { field: 'codigo', headerName: 'Código', width: 100, pinned: 'left' },
    { field: 'nome_empresa', headerName: 'Empresa', width: 170 },
    { field: 'placa', headerName: 'Placa', width: 110 },
    { field: 'chassi', headerName: 'Chassi', width: 170 },
    { field: 'serie_nf_compra', headerName: 'Série', width: 100, headerTooltip: 'Série da nota fiscal de compra' },
<<<<<<< HEAD
    { colId: 'valor_compra', headerName: 'Valor de compra', width: 145, type: 'numericColumn', filter: 'agNumberColumnFilter',
      headerTooltip: 'Valor de compra ou custo total registrado quando o valor de compra estiver ausente',
      valueGetter: p => this.custoVeiculo(p.data), valueFormatter: p => this.moeda(p.value) },
=======
<<<<<<< HEAD
    { colId: 'valor_compra', headerName: 'Valor de compra', width: 145, type: 'numericColumn', filter: 'agNumberColumnFilter',
      headerTooltip: 'Valor de compra ou custo total registrado quando o valor de compra estiver ausente',
      valueGetter: p => this.custoVeiculo(p.data), valueFormatter: p => this.moeda(p.value) },
=======
    { field: 'valor_compra', headerName: 'Valor de compra', headerTooltip: 'Custo de compra', width: 145, valueFormatter: p => this.moeda(p.value) },
>>>>>>> 41772d68e0414629f50c2af19d6350b8bf6232e6
>>>>>>> 68739961c2cc637e1053e2716376766f96f1a0af
    { field: 'situacao', headerName: 'Situação', width: 145 },
    { field: 'disponibilidade', headerName: 'Disponibilidade', width: 150 },
    { headerName: 'Marca/Modelo', width: 240, valueGetter: p => p.data ? this.marcaModelo(p.data) : '' },
    { headerName: 'Saldo em estoque', width: 145, valueGetter: p => this.saldoEstoque(p.data?.ativo_no_estoque) },
  ];

  protected readonly porSituacao = computed(() => this.ranking(this.svc.resumo()?.por_situacao ?? []));
  protected readonly porDisponibilidade = computed(() => this.ranking(this.svc.resumo()?.por_disponibilidade ?? []));
  protected readonly porMarcaModelo = computed(() => {
    const resumo = this.svc.resumo();
    const quantidadeTotal = resumo?.totais.veiculos ?? 0;
    return (resumo?.por_marca_modelo ?? []).map(({ marca, modelo, quantidade, custo_total }) => ({
      chave: JSON.stringify([marca, modelo]),
      nome: formatarMarcaModelo(marca, modelo),
      valor: quantidade,
      percentual: quantidadeTotal ? quantidade * 100 / quantidadeTotal : 0,
      diasAtrasoMedio: 0,
      valorMonetarioSecundario: custo_total,
    }));
  });

  private ranking(linhas: Array<{ nome: string; quantidade: number }>): RankingEstoqueItem[] {
    const total = linhas.reduce((soma, item) => soma + Number(item.quantidade || 0), 0);
    return linhas.map(item => ({
      nome: item.nome,
      valor: Number(item.quantidade || 0),
      percentual: total ? Number(item.quantidade || 0) * 100 / total : 0,
      diasAtrasoMedio: 0,
    }));
  }

  private moeda(valor: number | null | undefined): string {
    return valor == null ? '—' : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

<<<<<<< HEAD
=======
<<<<<<< HEAD
>>>>>>> 68739961c2cc637e1053e2716376766f96f1a0af
  private custoVeiculo(veiculo: EstoqueVeiculoApiItem | undefined): number | null {
    return veiculo?.valor_compra ?? veiculo?.custo_total ?? null;
  }

  private marcaModelo(veiculo: EstoqueVeiculoApiItem): string {
    return formatarMarcaModelo(veiculo.marca, veiculo.modelo_catalogo ?? veiculo.modelo);
  }

<<<<<<< HEAD
=======
=======
  private marcaModelo(veiculo: EstoqueVeiculoApiItem): string {
    return formatarMarcaModelo(veiculo.marca, veiculo.modelo_catalogo ?? veiculo.modelo);
  }

>>>>>>> 41772d68e0414629f50c2af19d6350b8bf6232e6
>>>>>>> 68739961c2cc637e1053e2716376766f96f1a0af
  private saldoEstoque(ativo: EstoqueVeiculoApiItem['ativo_no_estoque'] | undefined): string {
    return ativo ? 'Sim' : 'Não';
  }

  protected async exportar(): Promise<void> {
    if (this.exportando()) return;
    this.exportando.set(true);
    this.erroExportacao.set(null);
    try {
      const { dados, resumo } = await firstValueFrom(this.svc.dadosParaExportar());
      if (!dados.length) {
        this.erroExportacao.set('Nenhum veículo encontrado para exportar.');
        return;
      }

      const linhas = dados.map(v => ({
        Código: v.codigo,
        Empresa: v.nome_empresa,
        Placa: v.placa,
        Chassi: v.chassi,
        Série: v.serie_nf_compra ?? null,
<<<<<<< HEAD
        'Valor de compra': this.custoVeiculo(v),
=======
<<<<<<< HEAD
        'Valor de compra': this.custoVeiculo(v),
=======
        'Valor de compra': v.valor_compra ?? null,
>>>>>>> 41772d68e0414629f50c2af19d6350b8bf6232e6
>>>>>>> 68739961c2cc637e1053e2716376766f96f1a0af
        Situação: v.situacao,
        Disponibilidade: v.disponibilidade,
        'Marca/Modelo': this.marcaModelo(v),
        'Saldo em estoque': this.saldoEstoque(v.ativo_no_estoque),
      }));
      this.excel.exportar(linhas, 'estoque_disponivel_veiculos', 'Veículos', [
        { nome: 'Indicadores', dados: [{
          'Quantidade de veículos': resumo.totais.veiculos,
          'Veículos em estoque': resumo.totais.ativos,
          Reservados: resumo.totais.reservados,
          'Custo total de compra': resumo.totais.veiculos > resumo.totais.sem_custo ? resumo.totais.custo_total : null,
          'Valor da margem bruta potencial': resumo.totais.margem_bruta_potencial,
          'Última atualização': this.svc.formatarDataHora(resumo.atualizacoes?.ultima ?? resumo.totais.ultima_atualizacao),
          'Próxima atualização prevista': this.svc.formatarDataHora(resumo.atualizacoes?.proxima),
        }] },
        { nome: 'Por situação', dados: resumo.por_situacao.map(item => ({ Situação: item.nome, Quantidade: item.quantidade })) },
        { nome: 'Por disponibilidade', dados: resumo.por_disponibilidade.map(item => ({
          Disponibilidade: item.nome, Quantidade: item.quantidade,
        })) },
        { nome: 'Por marca e modelo', dados: (resumo.por_marca_modelo ?? []).map(item => ({
          'Marca/Modelo': formatarMarcaModelo(item.marca, item.modelo),
          Quantidade: item.quantidade,
          'Custo total de compra': item.custo_total,
        })) },
      ]);
    } catch (erro) {
      console.error('Erro ao exportar estoque de veículos:', erro);
      this.erroExportacao.set('Não foi possível exportar o estoque. Tente novamente.');
    } finally {
      this.exportando.set(false);
    }
  }
}
