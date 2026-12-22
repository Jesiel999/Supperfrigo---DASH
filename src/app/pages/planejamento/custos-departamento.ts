import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';
import { KpiCardComponent } from '../../shared/components/kpi-card/kpi-card';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';

interface Escopo {
  escopo_id: number;
  pai_escopo_id: number | null;
  nome: string;
  pode_editar: boolean | number;
}

interface CamposCobranca {
  grupo: string;
  empresa: string;
  fornecedor: string;
  tipo_fornecedor: string | null;
  canal_cobranca: string | null;
  cnpj: string | null;
  dia_vencimento: number | null;
  email_cobranca: string | null;
  descricao: string;
  observacao: string | null;
  previsto: number | null;
  realizado: number | null;
}

interface Cobranca extends CamposCobranca {
  custo_id: number;
  titulo_pai_id: number;
  eh_titulo_pai: boolean | number;
  competencia: string;
  vencimento: string | null;
  versao: number;
  recorrente: boolean | number;
}

interface Mes {
  mes: number;
  previsto: number;
  realizado: number | null;
  cobrancas: number;
  sem_realizado: number;
}

type Consulta = { cobrancas: Cobranca[]; meses: Mes[] };
type Rascunho = CamposCobranca & { mes: number; repetir_ate_dezembro: boolean; recorrente: boolean };

const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const normalizar = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').trim();

@Component({
  selector: 'app-custos-departamento',
  imports: [CommonModule, FormsModule, RouterLink, KpiCardComponent],
  template: `
    <header class="topo">
      <div>
        <a routerLink="/planejamento" class="voltar">← Planejamento Anual</a>
        <h1>Custos do departamento</h1>
      </div>
      <button type="button" class="principal" [disabled]="!editavel() || salvando()" (click)="novo()">Nova cobrança</button>
    </header>

    <section class="painel filtros" aria-label="Filtros do exercício">
      <label>Departamento ou unidade
        <select aria-label="Departamento ou unidade" [ngModel]="escopoId()" (ngModelChange)="mudarEscopo($event)"
          [disabled]="salvando() || !escopos().length">
          <option [ngValue]="null" disabled>Selecione</option>
          @for (escopo of opcoesEscopo(); track escopo.id) { <option [ngValue]="escopo.id">{{ escopo.nome }}</option> }
        </select>
      </label>
      <label>Exercício
        <select aria-label="Exercício" [ngModel]="ano()" (ngModelChange)="mudarAno($event)" [disabled]="salvando()">
          @for (opcao of anos; track opcao) { <option [ngValue]="opcao">{{ opcao }}</option> }
        </select>
      </label>
    </section>

    @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
    @if (aviso()) { <p role="status">{{ aviso() }}</p> }
    @if (carregando()) { <p role="status">Carregando custos…</p> }

    @if (rascunho) {
      <form class="painel formulario" #editor #form="ngForm" (ngSubmit)="salvar()">
        <h2 class="largura-total">{{ editando ? 'Editar cobrança' : 'Cadastrar cobrança' }}</h2>
        <label>Competência
          <select name="mes" [(ngModel)]="rascunho.mes" [disabled]="!!editando" required>
            @for (mes of meses; track $index) { <option [ngValue]="$index + 1">{{ mes }}/{{ ano() }}</option> }
          </select>
        </label>
        <label>Grupo de custo<input name="grupo" [(ngModel)]="rascunho.grupo" required maxlength="100" placeholder="Ex. Sistemas"></label>
        <label>Empresa<input name="empresa" [(ngModel)]="rascunho.empresa" required maxlength="160"></label>
        <label>Fornecedor<input name="fornecedor" [(ngModel)]="rascunho.fornecedor" required maxlength="180"></label>
        <label>Tipo de fornecedor<input name="tipo_fornecedor" [(ngModel)]="rascunho.tipo_fornecedor" maxlength="100" placeholder="Ex. Sistema, Telecom, Site"></label>
        <label>CNPJ da cobrança<input name="cnpj" [(ngModel)]="rascunho.cnpj" maxlength="18"></label>
        <label>Dia do vencimento<input name="dia" type="number" [(ngModel)]="rascunho.dia_vencimento" min="1" max="31" step="1"></label>
        <label>Onde a cobrança chega<select name="canal_cobranca" [(ngModel)]="rascunho.canal_cobranca">
          <option value="E-MAIL">E-MAIL</option><option value="PORTAL DO FORNECEDOR">PORTAL DO FORNECEDOR</option>
          <option value="WHATSAPP">WHATSAPP</option><option value="OUTRO">OUTRO</option>
        </select></label>
        <label>E-mail de cobrança<input name="email" type="email" email [(ngModel)]="rascunho.email_cobranca" maxlength="254"></label>
        <label>Descrição da cobrança<input name="descricao" [(ngModel)]="rascunho.descricao" required maxlength="200"></label>
        <label>Valor previsto (R$)<input name="previsto" type="number" [(ngModel)]="rascunho.previsto" required min="0" step="0.01"></label>
        <label>Valor realizado (R$)<input name="realizado" type="number" [(ngModel)]="rascunho.realizado" min="0" step="0.01" placeholder="Aguardando lançamento"></label>
        <label class="largura-total">Observações da cobrança<textarea name="observacao" [(ngModel)]="rascunho.observacao" maxlength="2000" rows="3"></textarea></label>
        @if (!editando) {
          <label class="checkbox largura-total"><input type="checkbox" name="recorrente" [(ngModel)]="rascunho.recorrente">
            Título pai recorrente: gerar títulos mensais até dezembro</label>
        } @else if (rascunho.recorrente) {
          <p class="largura-total aviso-pai">Este é um título pai recorrente. Alterações de fornecedor, observação, vencimento, empresa, tipo e valor serão replicadas aos títulos gerados.</p>
        }
        <div class="acoes largura-total">
          <button type="submit" class="principal" [disabled]="form.invalid || salvando()">Salvar cobrança</button>
          <button type="button" [disabled]="salvando()" (click)="fecharFormulario()">Cancelar</button>
        </div>
      </form>
    }

    @if (consulta(); as dados) {
      <section class="indicadores" aria-label="Totais do exercício">
        <app-kpi-card label="Previsto no exercício" icon="📋" variant="info" [value]="totais().previsto"
          [isCurrency]="true" currencyDigits="1.2-2" [showDelta]="false" />
        <app-kpi-card label="Realizado lançado" icon="💰" variant="success" [value]="totais().realizado"
          [isCurrency]="true" currencyDigits="1.2-2" [showDelta]="false" />
        <app-kpi-card label="Cobranças sem realizado" icon="◷" variant="warning" [value]="totais().pendentes"
          [isCurrency]="false" [showDelta]="false" />
      </section>
      <section class="painel" aria-labelledby="comparacao-titulo">
        <header class="subtopo">
          <h2 id="comparacao-titulo">Custos mensais · previsto × realizado</h2>
          <div class="legenda"><span><i class="previsto"></i> Previsto</span><span><i class="realizado"></i> Realizado lançado</span></div>
        </header>
        @if (dados.cobrancas.length) {
          <div class="grafico-rolagem">
            <div class="grafico" role="list" aria-label="Comparação mensal de custos">
              @for (mes of dados.meses; track mes.mes) {
                <div class="coluna" role="listitem" [attr.aria-label]="rotuloMes(mes)" [title]="rotuloMes(mes)">
                  <div class="barras" aria-hidden="true">
                    <div class="barra previsto" [style.height.%]="altura(mes.previsto)"></div>
                    <div class="barra realizado" [style.height.%]="altura(mes.realizado)"></div>
                  </div>
                  <span aria-hidden="true">{{ meses[mes.mes - 1].slice(0, 3) }}</span>
                </div>
              }
            </div>
          </div>
          @if (totais().pendentes) { <p class="muted">Os valores realizados incluem apenas cobranças com lançamento registrado.</p> }
        } @else { <p class="muted">Cadastre uma cobrança para visualizar os custos do exercício.</p> }
      </section>

      <section class="painel" aria-labelledby="cobrancas-titulo">
        <header class="subtopo"><h2 id="cobrancas-titulo">Cobranças</h2><span>{{ filtradas().length }} de {{ dados.cobrancas.length }} registros</span></header>
        <div class="filtros listagem">
          <label>Buscar cobrança<input type="search" [ngModel]="busca()" (ngModelChange)="busca.set($event)"
            placeholder="Fornecedor, empresa, CNPJ ou descrição"></label>
          <label>Data de vencimento<input type="date" [ngModel]="filtroVencimento()" (ngModelChange)="filtroVencimento.set($event)"></label>
          <label>Tipo de fornecedor<select [ngModel]="filtroTipoFornecedor()" (ngModelChange)="filtroTipoFornecedor.set($event)">
            <option value="">Todos os tipos</option>
            @for (tipo of tiposFornecedores(); track tipo) { <option [value]="tipo">{{ tipo }}</option> }
          </select></label>
          <label>Empresa<select [ngModel]="filtroEmpresa()" (ngModelChange)="filtroEmpresa.set($event)">
            <option value="">Todas as empresas</option>
            @for (empresa of empresasFiltro(); track empresa) { <option [value]="empresa">{{ empresa }}</option> }
          </select></label>
          <label>Fornecedor<select [ngModel]="filtroFornecedor()" (ngModelChange)="filtroFornecedor.set($event)">
            <option value="">Todos os fornecedores</option>
            @for (fornecedor of fornecedoresFiltro(); track fornecedor) { <option [value]="fornecedor">{{ fornecedor }}</option> }
          </select></label>
          <label>Grupo de custo<select [ngModel]="filtroGrupo()" (ngModelChange)="filtroGrupo.set($event)">
            <option value="">Todos os grupos</option>
            @for (grupo of gruposFiltro(); track grupo) { <option [value]="grupo">{{ grupo }}</option> }
          </select></label>
          <label>Mês da listagem<select aria-label="Mês da listagem" [ngModel]="filtroMes()" (ngModelChange)="filtroMes.set($event)">
            <option [ngValue]="0">Todos os meses</option>
            @for (mes of meses; track $index) { <option [ngValue]="$index + 1">{{ mes }}</option> }
          </select></label>
        </div>
        <div class="rolagem">
          <table>
            <thead><tr>
              <th scope="col">Competência</th><th scope="col">Grupo / empresa</th><th scope="col">Cobrança</th><th scope="col">Tipo</th>
              <th scope="col">Vencimento</th><th scope="col" class="numero">Previsto</th>
              <th scope="col" class="numero">Realizado</th><th scope="col" class="numero" title="Realizado menos previsto">Diferença</th>
              @if (editavel()) { <th scope="col">Ações</th> }
            </tr></thead>
            <tbody>
              @for (c of filtradas(); track c.custo_id) {
                <tr>
                  <td>{{ c.competencia | date:'MM/yyyy' }}</td>
                  <td><strong>{{ c.empresa }}</strong><small>{{ c.grupo }}</small></td>
                  <td><strong>{{ c.descricao }}</strong><small>{{ c.fornecedor }} @if (c.cnpj) { · {{ formatarCnpj(c.cnpj) }} }</small>
                    @if (c.email_cobranca) { <small>{{ c.email_cobranca }}</small> }
                    @if (c.observacao) { <details><summary>Observações</summary><p>{{ c.observacao }}</p></details> }
                  </td>
                  <td>{{ c.tipo_fornecedor || '—' }}<small>@if (c.eh_titulo_pai) { Título pai } @else { ↳ Gerado do pai }</small></td>
                  <td>{{ (c.vencimento | date:'dd/MM/yyyy') ?? '—' }}</td>
                  <td class="numero">{{ c.previsto | currency:'BRL' }}</td>
                  <td class="numero">{{ (c.realizado | currency:'BRL') ?? '—' }}</td>
                  <td class="numero" [class.acima]="c.realizado != null && c.realizado > (c.previsto ?? 0)">
                    {{ c.realizado == null ? '—' : ((c.realizado - (c.previsto ?? 0)) | currency:'BRL') }}
                  </td>
                  @if (editavel()) {
                    <td>
                      @if (confirmando() === c.custo_id) {
                        <div class="acoes">
                          <button type="button" [disabled]="salvando()" (click)="excluir(c)">Confirmar exclusão</button>
                          <button type="button" [disabled]="salvando()" (click)="confirmando.set(null)">Cancelar</button>
                        </div>
                      } @else {
                        <div class="acoes">
                          <button type="button" [disabled]="salvando()" (click)="editarPai(c)">Editar pai</button>
                          <button type="button" [disabled]="salvando()" (click)="confirmando.set(c.custo_id)">Excluir</button>
                        </div>
                      }
                    </td>
                  }
                </tr>
              } @empty {
                <tr><td [attr.colspan]="editavel() ? 9 : 8">Nenhuma cobrança encontrada.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    }
  `,
  styles: [`
    :host { display:grid; gap:16px; padding:clamp(12px, 2vw, 24px); color:var(--text); }
    .topo,.subtopo,.acoes,.filtros,.legenda { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
    .topo,.subtopo { justify-content:space-between; }
    .subtopo { margin-bottom:12px; }
    h1,h2,p { margin:0; }
    h2 { font-size:1.15rem; }
    .voltar { display:inline-block; color:var(--accent); margin-bottom:4px; }
    .painel { min-width:0; padding:16px; background:var(--card); border:1px solid var(--border); border-radius:12px; }
    label { display:grid; gap:4px; }
    .filtros { align-items:end; }
    input,select,textarea,button { min-width:0; padding:8px 10px; color:var(--text);
      background:var(--surface); border:1px solid var(--border); border-radius:7px; font:inherit; }
    button { cursor:pointer; }
    button:disabled { cursor:default; opacity:.55; }
    .principal { background:var(--accent); color:var(--accent-contrast); border-color:var(--accent); }
    .formulario,.indicadores { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr)); gap:12px; }
    .largura-total { grid-column:1 / -1; }
    .checkbox { display:flex; align-items:center; }
    .grafico-rolagem,.rolagem { overflow-x:auto; }
    .grafico { display:grid; grid-template-columns:repeat(12,minmax(42px,1fr)); gap:6px; min-width:600px; }
    .coluna { text-align:center; font-size:.84rem; color:var(--text-secondary,var(--muted)); }
    .barras { height:178px; display:flex; justify-content:center; align-items:flex-end; gap:4px;
      border-bottom:1px solid var(--border); background:repeating-linear-gradient(to top,transparent 0 calc(25% - 1px),var(--border) calc(25% - 1px) 25%); }
    .barra { width:clamp(8px,2vw,30px); border-radius:4px 4px 0 0; }
    .previsto { background:var(--info,#2563eb); }
    .realizado { background:var(--pos,#14865e); }
    .legenda i { display:inline-block; width:10px; height:10px; border-radius:2px; }
    .muted,small { display:block; color:var(--text-secondary,var(--muted)); margin-top:5px; }
    .listagem { margin-bottom:12px; }
    table { width:100%; border-collapse:collapse; }
    th,td { padding:9px 10px; border-bottom:1px solid var(--border); text-align:left; vertical-align:top; }
    .numero { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
    details p { white-space:pre-wrap; overflow-wrap:anywhere; }
    summary { cursor:pointer; }
    .erro,.acima { color:var(--neg,#b91c1c); }
    .aviso-pai { grid-column:1 / -1; padding:10px 12px; border-left:3px solid var(--info,#2563eb); background:color-mix(in srgb, var(--info,#2563eb) 10%, transparent); }
  `],
})
export class CustosDepartamentoComponent {
  private readonly http = inject(HttpClient);
  private readonly rota = inject(ActivatedRoute);
  private readonly base = `${environment.apiUrl}/planejamento`;
  private readonly agora = new Date();
  private readonly moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  private readonly editor = viewChild<ElementRef<HTMLFormElement>>('editor');
  private consultaNumero = 0;
  private lote = '';

  readonly meses = meses;
  readonly ano = signal(this.anoInicial());
  readonly anos = [...new Set([this.ano(), ...Array.from({ length: 8 }, (_, i) => this.agora.getFullYear() - 2 + i)])]
    .sort((a, b) => b - a);
  readonly escopos = signal<Escopo[]>([]);
  readonly escopoId = signal<number | null>(null);
  readonly consulta = signal<Consulta | null>(null);
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly carregando = signal(true);
  readonly salvando = signal(false);
  readonly busca = signal('');
  readonly filtroVencimento = signal('');
  readonly filtroTipoFornecedor = signal('');
  readonly filtroEmpresa = signal('');
  readonly filtroFornecedor = signal('');
  readonly filtroGrupo = signal('');
  readonly filtroMes = signal(0);
  readonly confirmando = signal<number | null>(null);
  rascunho: Rascunho | null = null;
  editando: Cobranca | null = null;

  readonly opcoesEscopo = computed(() => {
    const mapa = new Map(this.escopos().map(s => [s.escopo_id, s]));
    return this.escopos().map(escopo => {
      const nomes = [escopo.nome];
      const vistos = new Set([escopo.escopo_id]);
      let atual = mapa.get(escopo.pai_escopo_id ?? 0);
      while (atual && !vistos.has(atual.escopo_id)) {
        nomes.unshift(atual.nome);
        vistos.add(atual.escopo_id);
        atual = mapa.get(atual.pai_escopo_id ?? 0);
      }
      return { id: escopo.escopo_id, nome: nomes.join(' / ') };
    }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  });
  readonly editavel = computed(() => !!this.escopos().find(s => s.escopo_id === this.escopoId())?.pode_editar);
  readonly maior = computed(() => Math.max(1, ...(this.consulta()?.meses ?? []).flatMap(m => [m.previsto, m.realizado ?? 0])));
  readonly totais = computed(() => {
    let centavosPrevistos = 0, centavosRealizados = 0, pendentes = 0, lancadas = 0;
    for (const mes of this.consulta()?.meses ?? []) {
      centavosPrevistos += Math.round(mes.previsto * 100);
      centavosRealizados += Math.round((mes.realizado ?? 0) * 100);
      pendentes += mes.sem_realizado;
      lancadas += mes.cobrancas - mes.sem_realizado;
    }
    return { previsto: centavosPrevistos / 100, realizado: lancadas ? centavosRealizados / 100 : null, pendentes };
  });
  readonly tiposFornecedores = computed(() => this.opcoesUnicas(c => c.tipo_fornecedor));
  readonly empresasFiltro = computed(() => this.opcoesUnicas(c => c.empresa));
  readonly fornecedoresFiltro = computed(() => this.opcoesUnicas(c => c.fornecedor));
  readonly gruposFiltro = computed(() => this.opcoesUnicas(c => c.grupo));
  readonly filtradas = computed(() => {
    const busca = normalizar(this.busca());
    const vencimento = this.filtroVencimento();
    const tipo = this.filtroTipoFornecedor();
    const empresa = this.filtroEmpresa();
    const fornecedor = this.filtroFornecedor();
    const grupo = this.filtroGrupo();
    const mes = this.filtroMes();
    return (this.consulta()?.cobrancas ?? []).filter(c => {
      if (mes && Number(c.competencia.slice(5, 7)) !== mes) return false;
      if (vencimento && (c.vencimento ?? '').slice(0, 10) !== vencimento) return false;
      if (tipo && c.tipo_fornecedor !== tipo) return false;
      if (empresa && c.empresa !== empresa) return false;
      if (fornecedor && c.fornecedor !== fornecedor) return false;
      if (grupo && c.grupo !== grupo) return false;
      const campos = [c.grupo, c.empresa, c.fornecedor, c.cnpj ?? '', this.formatarCnpj(c.cnpj ?? ''),
        c.email_cobranca ?? '', c.descricao, c.observacao ?? ''];
      return !busca || normalizar(campos.join(' ')).includes(busca);
    });
  });

  private opcoesUnicas(seletor: (c: Cobranca) => string | null) {
    return [...new Set((this.consulta()?.cobrancas ?? []).map(seletor).filter((v): v is string => !!v && !!v.trim()))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  constructor() {
    this.http.get<Escopo[]>(`${this.base}/scopes`).subscribe({
      next: escopos => {
        this.escopos.set(escopos);
        const ti = escopos.find(s => normalizar(s.nome) === 'ti') ??
          escopos.find(s => /departamento de ti|tecnologia da informacao/.test(normalizar(s.nome)));
        if (ti || escopos.length === 1) this.mudarEscopo((ti ?? escopos[0]).escopo_id);
        else {
          this.carregando.set(false);
          if (!escopos.length) this.erro.set('Seu usuário não tem unidades disponíveis no Planejamento.');
        }
      },
      error: e => {
        this.carregando.set(false);
        this.erro.set(mensagemErroApi(e, 'Não foi possível carregar os departamentos.'));
      },
    });
  }

  private anoInicial() {
    const ano = Number(this.rota.snapshot.queryParamMap.get('ano'));
    return Number.isInteger(ano) && ano >= 2000 && ano <= 2200 ? ano : this.agora.getFullYear();
  }

  mudarEscopo(id: number) {
    this.escopoId.set(id);
    this.recarregarSelecao();
  }

  mudarAno(ano: number) {
    this.ano.set(ano);
    this.recarregarSelecao();
  }

  private recarregarSelecao() {
    this.fecharFormulario();
    this.confirmando.set(null);
    this.filtroMes.set(0);
    this.filtroVencimento.set('');
    this.filtroTipoFornecedor.set('');
    this.filtroEmpresa.set('');
    this.filtroFornecedor.set('');
    this.filtroGrupo.set('');
    this.aviso.set('');
    this.carregar();
  }

  private carregar() {
    const escopo = this.escopoId();
    if (!escopo) return;
    const numero = ++this.consultaNumero;
    this.consulta.set(null);
    this.erro.set('');
    this.carregando.set(true);
    this.http.get<Consulta>(`${this.base}/custos`, { params: { escopo_id: escopo, ano: this.ano() } }).subscribe({
      next: dados => {
        if (numero !== this.consultaNumero) return;
        this.consulta.set(dados);
        this.carregando.set(false);
      },
      error: e => {
        if (numero !== this.consultaNumero) return;
        this.carregando.set(false);
        this.erro.set(mensagemErroApi(e, 'Não foi possível carregar as cobranças.'));
      },
    });
  }

  novo() {
    if (!this.editavel()) return;
    this.editando = null;
    this.lote = crypto.randomUUID();
    this.rascunho = {
      mes: this.filtroMes() || (this.ano() === this.agora.getFullYear() ? this.agora.getMonth() + 1 : 1),
      grupo: '', empresa: '', fornecedor: '', cnpj: null, dia_vencimento: null, email_cobranca: null,
      tipo_fornecedor: null, canal_cobranca: 'E-MAIL', descricao: '', observacao: null, previsto: null, realizado: null,
      recorrente: false, repetir_ate_dezembro: false,
    };
    this.mostrarEditor();
  }

  editar(cobranca: Cobranca) {
    if (!this.editavel()) return;
    this.editando = cobranca;
    const { custo_id, titulo_pai_id, eh_titulo_pai, competencia, vencimento, versao, ...campos } = cobranca;
    this.rascunho = {
      ...campos,
      mes: Number(competencia.slice(5, 7)),
      recorrente: Boolean(cobranca.recorrente),
      repetir_ate_dezembro: false,
    };
    this.mostrarEditor();
  }

  editarPai(cobranca: Cobranca) {
    const pai = cobranca.eh_titulo_pai
      ? cobranca
      : (this.consulta()?.cobrancas ?? []).find(item => item.custo_id === cobranca.titulo_pai_id);
    if (pai) this.editar(pai);
  }

  private mostrarEditor() {
    requestAnimationFrame(() => this.editor()?.nativeElement.scrollIntoView({ block: 'start' }));
  }

  fecharFormulario() {
    this.rascunho = null;
    this.editando = null;
  }

  salvar() {
    const escopo = this.escopoId();
    if (!this.rascunho || !escopo || !this.editavel() || this.salvando()) return;
    const { mes, repetir_ate_dezembro, ...dados } = this.rascunho;
    const campos = {
      ...dados,
      escopo_id: escopo,
      email_cobranca: dados.email_cobranca?.trim() || null,
      observacao: this.observacaoEstruturada(dados),
    };
    const edicao = this.editando;
    this.erro.set('');
    this.aviso.set('');
    this.salvando.set(true);
    const url = `${this.base}/custos`;
    const requisicao = edicao
      ? this.http.put(`${url}/${edicao.custo_id}`, { ...campos, versao: edicao.versao })
      : this.http.post(url, { ...campos, ano: this.ano(), mes, repetir_ate_dezembro, lote: this.lote });
    requisicao.pipe(finalize(() => this.salvando.set(false))).subscribe({
      next: () => {
        this.fecharFormulario();
        this.carregar();
        this.aviso.set('Cobrança salva.');
      },
      error: e => this.erro.set(mensagemErroApi(e, 'Não foi possível salvar a cobrança.')),
    });
  }

  private observacaoEstruturada(dados: CamposCobranca) {
    const canal = `${dados.canal_cobranca || 'CANAL NÃO INFORMADO'}${dados.email_cobranca ? ` - ${dados.email_cobranca.trim()}` : ''}`;
    const vencimento = dados.dia_vencimento ? `DIA ${dados.dia_vencimento}` : 'DATA NÃO INFORMADA';
    const observacao = (dados.observacao || '').trim();
    const descricao = observacao.includes('|') ? observacao.split('|').slice(2).join('|').trim() : observacao;
    return `${canal} | ${vencimento} | ${descricao || dados.descricao.trim()}`;
  }

  excluir(cobranca: Cobranca) {
    const escopo = this.escopoId();
    if (!escopo || !this.editavel() || this.salvando() || this.confirmando() !== cobranca.custo_id) return;
    this.salvando.set(true);
    this.erro.set('');
    this.http.delete(`${this.base}/custos/${cobranca.custo_id}`, { params: { escopo_id: escopo, versao: cobranca.versao } })
      .pipe(finalize(() => this.salvando.set(false))).subscribe({
        next: () => {
          if (this.editando?.custo_id === cobranca.custo_id) this.fecharFormulario();
          this.confirmando.set(null);
          this.carregar();
          this.aviso.set('Cobrança excluída.');
        },
        error: e => this.erro.set(mensagemErroApi(e, 'Não foi possível excluir a cobrança.')),
      });
  }

  altura(valor: number | null) { return (valor ?? 0) * 100 / this.maior(); }

  rotuloMes(mes: Mes) {
    const realizado = mes.realizado == null ? 'sem lançamento de realizado' : `realizado ${this.moeda.format(mes.realizado)}`;
    return `${meses[mes.mes - 1]}, previsto ${this.moeda.format(mes.previsto)}, ${realizado}`;
  }

  formatarCnpj(cnpj: string) {
    return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }
}
