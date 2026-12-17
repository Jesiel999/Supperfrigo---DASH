import { CommonModule } from '@angular/common';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, ElementRef, OnInit, inject, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AjudaPlanejamentoComponent } from './ajuda-planejamento';
import { MetaPeriodosComponent } from './meta-periodos';
import { CartaoAcaoComponent } from './cartao-acao';
import { PlanejamentoConsolidado, PlanejamentoConsolidadoComponent } from './consolidado';
import { HistoricoAcaoComponent } from './historico-acao';
import { HistoricoProgressoComponent } from './historico-progresso';
import { prepararImagemPlanejamento } from './imagem-planejamento';
import { finalize, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

interface Scope { escopo_id: number; pai_escopo_id: number | null; tipo: string; nome: string; pode_editar: boolean; responsaveis: string[]; }
interface Plan { capa?: string; planejamento_id: number; ano: number; titulo: string; status: string; escopo_id: number; escopo_nome: string; objetivos: number; objetivos_proprios: number; soma_propria: number; progresso_pct: number; }
interface Goal { objetivo_id: number; nome: string; descricao: string | null; progresso_pct: number; status: string; kpis: Kpi[]; acoes: Action[]; }
interface Kpi { kpi_id: number; nome: string; unidade: string; valor_meta: number; valor_atual: number | null; progresso_pct: number; origem_progresso: string; }
interface TargetQuarter { trimestre: number; valor_meta: number; valor_realizado: number | null; progresso_pct: number; progresso_objetivos_pct: number; }
interface Target { meta_id: number; nome: string; tipo: string; unidade: string; valor_anual: number; trimestres: TargetQuarter[]; }
interface Assessment { swot_id?: number; quadrante?: string; descricao: string; impacto?: number; }
interface RetrospectiveDraft { tipo: 'falha' | 'sucesso' | 'em_andamento'; descricao: string; }
interface RetrospectiveEntry extends RetrospectiveDraft { retrospectiva_id: number; }
interface Task { tarefa_id: number; nome: string; descricao: string | null; status: string; progresso_pct: number; vencimento: string | null; }
interface Action { por_que:string; onde:string; quando_inicio:string; responsavel_texto:string; como:string; kpi_id: number | null; acao_id: number; o_que: string; status: string; progresso_pct: number; quando_fim: string; custo_previsto: number; custo_realizado: number; despesa_prevista: number; despesa_realizada: number; tarefas: Task[]; }
export type PlanDetail = Omit<Plan, 'objetivos'> & { metas: Target[]; objetivos: Goal[]; swot: Assessment[]; retrospectiva: RetrospectiveEntry[]; retrospectiva_confirmada: boolean; data_referencia: string };
type ProgressGroup = 'grupo' | 'empresa' | 'filial' | 'responsavel';
type ProgressRow = { label: string; objetivos: number; progresso: number };

@Component({
  selector: 'app-planejamento-anual',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, MetaPeriodosComponent, CartaoAcaoComponent,
    AjudaPlanejamentoComponent, HistoricoAcaoComponent, HistoricoProgressoComponent, PlanejamentoConsolidadoComponent,
    CdkDrag, CdkDragHandle, CdkDropList, CdkDropListGroup],
  styleUrl: './avaliacoes-planejamento.scss',
  template: `
        <div class="layout">
    <div class="main">
      <section class="content">

        <div class="page-heading">
          <div><div class="eyebrow">CICLO ESTRATÉGICO</div><h1>Planejamento anual</h1><p>Transforme prioridades em objetivos, indicadores e execução acompanhável.</p></div>
          <div class="detail-actions">
            <a class="secondary" routerLink="/planejamento-custos"
              [queryParams]="{ ano: detail?.ano ?? selecaoConsolidado?.ano ?? yearFilter }">Custos do departamento</a>
            <a class="secondary" routerLink="/planejamento-gerencial"
              [queryParams]="{ ano: detail?.ano ?? selecaoConsolidado?.ano ?? yearFilter }">Acompanhamento gerencial</a>
            <button *ngIf="editableScopes.length" class="primary" (click)="openPlanForm()">＋ Novo planejamento</button>
            <app-ajuda-planejamento />
          </div>
        </div>

        <div class="notice error" *ngIf="scopeError || plansError" role="alert">
          <p *ngIf="scopeError">{{ scopeError }}</p>
          <p *ngIf="plansError">{{ plansError }}</p>
          <button type="button" (click)="load()">Tentar novamente</button>
        </div>
        <div class="notice error" *ngIf="error" role="alert">{{ error }}</div>
        <p *ngIf="loadingScopes || loadingPlans" role="status">Carregando unidades e ciclos…</p>
        <p *ngIf="!loadingScopes && !scopeError && !scopes.length">Nenhuma unidade de planejamento está disponível para o seu usuário neste ambiente.</p>
        <section class="create-card" *ngIf="showCreate">
          <div class="card-title"><div><h2>Iniciar planejamento</h2><p>Selecione o escopo e o exercício.</p></div><button class="icon-btn" (click)="showCreate=false">×</button></div>
          <form #createForm="ngForm" (ngSubmit)="createPlan()" class="create-form">
            <label>Escopo<select name="scope" [(ngModel)]="newPlan.escopo_id" required><option [ngValue]="null" disabled>Escolha uma unidade</option><option *ngFor="let s of editableScopes" [ngValue]="s.escopo_id">{{ scopePath(s) }}</option></select></label>
            <label>Exercício<input name="year" type="number" min="2000" max="2200" [(ngModel)]="newPlan.ano" required></label>
            <label class="wide">Nome do ciclo<input name="title" [(ngModel)]="newPlan.titulo" required minlength="3" maxlength="180" placeholder="Ex.: Plano estratégico 2027"></label>
            <button class="primary" [disabled]="saving || createForm.invalid || newPlan.titulo.trim().length < 3">{{ saving ? 'Salvando…' : 'Criar planejamento' }}</button>
          </form>
        </section>

    <div class="toolbar">
      <div class="toolbar-title"><h2>Seus ciclos</h2><p>{{ visiblePlans.length }} planejamento{{ visiblePlans.length === 1 ? '' : 's' }} disponível{{ visiblePlans.length === 1 ? '' : 'is' }}</p></div>
      <div class="filters">
        <label class="year-filter">Exercício<select aria-label="Filtrar por exercício" [(ngModel)]="yearFilter" (ngModelChange)="closeDetail()"><option [ngValue]="null">Todos</option><option *ngFor="let y of years" [ngValue]="y">{{ y }}</option></select></label>
        <label>Unidade<select aria-label="Filtrar por unidade" [(ngModel)]="scopeFilter" (ngModelChange)="resetUnitFilter()"><option [ngValue]="null">Todas as unidades</option><option *ngFor="let s of orderedScopes" [ngValue]="s.escopo_id">{{ scopePath(s) }}</option></select></label>
        <label>Responsável
          <select [(ngModel)]="responsibleFilter" (ngModelChange)="closeDetail()">
            <option value="">Todos os responsáveis</option>
            <option *ngFor="let name of responsibleNames" [value]="name">{{ name }}</option>
          </select>
        </label>
      </div>
    </div>
    <section class="panel progress-report" *ngIf="scopes.length">
      <div class="card-title">
        <h2>Avanço do planejamento</h2>
        <label>Agrupar por
          <select aria-label="Agrupar avanço por" [(ngModel)]="progressGroup">
            <option value="grupo">Grupo</option>
            <option value="empresa">Empresa</option>
            <option value="filial">Filial / área</option>
            <option value="responsavel">Responsável</option>
          </select>
        </label>
      </div>
      <div class="progress-report-table">
        <table *ngIf="progressRows as rows">
          <thead><tr><th scope="col">{{ rotulosProgresso[progressGroup] }}</th><th scope="col">Objetivos</th><th scope="col">Avanço</th></tr></thead>
          <tbody>
            <tr *ngFor="let row of rows">
              <th scope="row">{{ row.label }}</th><td>{{ row.objetivos }}</td>
              <td class="report-progress"><div class="progress" aria-hidden="true"><span [style.width.%]="row.progresso"></span></div>{{ row.progresso | number:'1.0-2' }}%</td>
            </tr>
            <tr *ngIf="!rows.length"><td colspan="3">Nenhuma unidade disponível para os filtros selecionados.</td></tr>
          </tbody>
        </table>
      </div>
    </section>
    <div class="plan-grid" *ngIf="visiblePlans.length || consolidacoesSemPlano.length; else empty">
          <button class="plan-card" *ngFor="let p of visiblePlans" (click)="abrirCiclo(p)">
            <div class="plan-top"><span class="plan-year">{{ p.ano }}</span><span class="badge" [class.approved]="p.status==='aprovado'">{{ statusLabel(p.status) }}</span></div>
            <h3>{{ p.titulo }}</h3><p class="scope">⌖ {{ p.escopo_nome }}</p>
            <div class="progress-label"><span>Progresso médio</span><b>{{ p.progresso_pct | number:'1.0-0' }}%</b></div>
            <div class="progress"><span [style.width.%]="p.progresso_pct"></span></div>
            <div class="plan-foot"><span>{{ p.objetivos }} objetivos</span><span>{{ temConsolidado(p.escopo_id) ? 'Abrir consolidado' : 'Abrir ciclo' }} <b>→</b></span></div>
          </button>
          <button class="plan-card" *ngFor="let item of consolidacoesSemPlano" (click)="abrirConsolidado(item.escopo, item.ano)">
            <div class="plan-top"><span class="plan-year">{{ item.ano }}</span></div>
            <h3>{{ item.escopo.nome }}</h3><p class="scope">{{ scopePath(item.escopo) }}</p>
            <div class="plan-foot"><span>Planejamentos das unidades</span><span>Abrir consolidado <b>→</b></span></div>
          </button>
        </div>
        <ng-template #empty><div class="empty" *ngIf="!loadingScopes && !loadingPlans && !scopeError && !plansError && scopes.length"><div class="empty-icon">↗</div><h3>Nenhum ciclo encontrado</h3><p>Crie um planejamento para começar a organizar metas e objetivos.</p><button *ngIf="editableScopes.length" class="secondary" (click)="openPlanForm()">Criar planejamento</button></div></ng-template>

        @if (selecaoConsolidado; as selecionado) {
          <section class="detail" aria-label="Planejamento consolidado">
            <header class="detail-head">
              <div class="detail-title">
                <button class="back" type="button" (click)="closeDetail()">← <span>Voltar aos ciclos</span></button>
                <div class="eyebrow">CICLO {{ selecionado.ano }} <span>·</span> CONSOLIDADO</div>
                <h2>{{ selecionado.escopo.nome }}</h2>
              </div>
            </header>
            @if (consolidado; as dados) {
              <app-planejamento-consolidado [consolidado]="dados" (abrirOrigem)="open({ planejamento_id: $event })" />
            } @else if (!error) {
              <p role="status">Carregando os planejamentos das unidades…</p>
            }
          </section>
        }

        <section class="detail" *ngIf="detail">
      <header class="detail-head">
        <div class="detail-title">
          <button class="back" type="button" (click)="closeDetail()">← <span>Voltar aos ciclos</span></button>
          <div class="eyebrow">CICLO {{ detail.ano }} <span>·</span> {{ detail.escopo_nome }}</div>
          <h2>{{ detail.titulo }}</h2>
          <p *ngIf="detailScope?.tipo === 'filial'">Responsáveis da unidade · {{ detailResponsibles }}</p>
        </div>
        <div class="detail-actions">
          <button *ngIf="detailScope && temConsolidado(detail.escopo_id)" class="secondary" type="button"
            (click)="abrirConsolidado(detailScope, detail.ano)">Ver consolidado</button>
          <label *ngIf="editableDetail" class="cover-upload">{{ detail.capa ? 'Trocar capa' : 'Adicionar capa' }}<input aria-label="Imagem de capa" type="file" accept="image/jpeg,image/png,image/webp" [disabled]="saving" (change)="uploadCover($event, detail)"></label>
          <button *ngIf="screen==='Objetivos' && editableDetail" class="secondary" type="button" (click)="showTarget=!showTarget">＋ Meta anual</button>
        </div>
      </header>
      <img *ngIf="detail.capa" class="detail-cover" [src]="detail.capa" alt="Capa do planejamento">
          <p class="board-feedback" *ngIf="moveNotice" role="status">{{ moveNotice }}</p>
    <nav aria-label="Seções do planejamento" class="plan-tabs"><button *ngFor="let tab of tabs" [attr.aria-current]="screen===tab?'page':null" (click)="screen=tab">{{ tab }}</button></nav>
    <section *ngIf="screen === 'Kanban'" class="panel">
      <div class="card-title">
        <h2>Kanban de ações</h2>
        <label>Ano do prazo
          <select [(ngModel)]="boardYear">
            <option *ngFor="let year of boardYears" [ngValue]="year">{{ year }}</option>
          </select>
        </label>
      </div>
      <nav class="quarter-tabs" aria-label="Trimestre do Kanban">
        <button *ngFor="let quarter of quarters" type="button" class="secondary"
          [attr.aria-pressed]="boardQuarter === quarter" (click)="boardQuarter = quarter">Q{{ quarter }}</button>
      </nav>
      <p class="board-hint" *ngIf="editableDetail">Arraste pelo título para alterar a situação. Selecione o cartão e cole uma imagem com Ctrl+V. Para prorrogar uma ação de trimestre encerrado, abra os detalhes.</p>
      <p *ngIf="!detail.objetivos.length">Cadastre um objetivo e suas ações para iniciar o quadro.</p>
      <div class="kanban" cdkDropListGroup>
        <section *ngFor="let col of columns" class="kanban-column" cdkDropList
          [cdkDropListData]="col.key" [cdkDropListDisabled]="!editableDetail"
          [cdkDropListSortingDisabled]="true" (cdkDropListDropped)="dropCard($event)">
          <ng-container *ngIf="columnCards(detail, col.key) as cards">
            <h5>{{ col.label }} <small>{{ cards.length }}</small></h5>
            <div *ngFor="let a of cards; trackBy: trackCard" class="action-box" cdkDrag
              [cdkDragData]="a" [cdkDragDisabled]="!editableDetail || pendingMoves.has(a.acao_id)"
              [attr.tabindex]="editableDetail ? 0 : null"
              (keydown)="prepareActionPaste($event, kanbanDetails, kanbanHistory)"
              (paste)="pasteActionUpdate($event, kanbanDetails, kanbanHistory)">
              <div class="mini-row action-handle" cdkDragHandle>{{ a.o_que }}</div>
              <small class="action-deadline">{{ a.quando_fim | date:'dd/MM/yyyy' }} · {{ a.responsavel_texto }}</small>
              <button *ngIf="editableDetail" type="button" class="secondary small"
                (click)="openActionUpdate(kanbanDetails, kanbanHistory)">Registrar avanço</button>
              <details #kanbanDetails>
                <summary>Detalhes da ação</summary>
                <p><b>Objetivo</b> · {{ a.goalName }}</p>
                <p><b>Indicador</b> · {{ a.kpiName }}</p>
                <ng-container *ngTemplateOutlet="extensionForm; context: { $implicit: a }"></ng-container>
                <div class="finance-line">
                  <span>Custo {{ a.custo_realizado | currency:'BRL' }} / {{ a.custo_previsto | currency:'BRL' }}</span>
                  <span>Despesa {{ a.despesa_realizada | currency:'BRL' }} / {{ a.despesa_prevista | currency:'BRL' }}</span>
                </div>
                <form *ngIf="editableDetail" class="measure-row" (ngSubmit)="recordActionActuals(a)">
                  <input type="number" min="0" step="0.01" name="actualcost-{{a.acao_id}}" [(ngModel)]="actionActuals[a.acao_id+'-cost']" placeholder="Custo realizado">
                  <input type="number" min="0" step="0.01" name="actualexpense-{{a.acao_id}}" [(ngModel)]="actionActuals[a.acao_id+'-expense']" placeholder="Despesa realizada">
                  <button class="secondary small">Salvar valores</button>
                </form>
                <h5>Fases da ação</h5>
                <label *ngFor="let t of a.tarefas" class="task-row">
                  <input type="checkbox" [disabled]="!editableDetail" [checked]="t.status==='concluida'" (change)="toggleTask(t)">
                  <span>{{ t.descricao || t.nome }}</span><small>{{ t.status==='concluida'?'Concluída':'Em aberto' }}</small>
                </label>
                <form *ngIf="editableDetail" class="inline-form task-form" (ngSubmit)="createActionTask(a)">
                  <input name="task-{{a.acao_id}}" [(ngModel)]="taskNames[a.acao_id]" placeholder="Etapa executável" required minlength="2">
                  <button class="secondary small" [disabled]="saving">＋ Etapa</button>
                </form>
                <app-historico-acao #kanbanHistory [acaoId]="a.acao_id" [editavel]="editableDetail" />
              </details>
            </div>
          </ng-container>
        </section>
      </div>
    </section>

    <ng-template #extensionForm let-action>
      <details *ngIf="canExtend(action)">
        <summary>Prorrogar prazo</summary>
        <form class="action-editor" (ngSubmit)="extendAction(action, due.value, reason.value)">
          <label>Novo prazo<input #due type="date" [min]="detail.data_referencia" required></label>
          <label>Motivo<textarea #reason minlength="2" maxlength="1000" required></textarea></label>
          <button class="secondary" [disabled]="pendingMoves.has(action.acao_id)">Registrar prorrogação</button>
        </form>
      </details>
    </ng-template>

    <ng-template #actionForm let-g>
      <form class="action-editor" #af="ngForm" (ngSubmit)="createAction(g)">
        <h4>{{ editActionId ? 'Editar ação' : 'Nova ação' }}</h4>
        <label>O que será feito?<input name="o_que" [(ngModel)]="actionDraft.o_que" required></label>
        <label>Quem é responsável?
          <select name="responsavel_texto" [(ngModel)]="actionDraft.responsavel_texto" required>
            <option value="" disabled>Selecione um responsável</option>
            @for (responsavel of responsaveisDaAcao; track responsavel) {
              <option [value]="responsavel">{{ responsavel }}</option>
            }
            @if (responsavelAnterior && !responsaveisDaAcao.includes(responsavelAnterior)) {
              <option [value]="responsavelAnterior">{{ responsavelAnterior }} (atual)</option>
            }
          </select>
        </label>
        <label>Por quê?<textarea name="por_que" [(ngModel)]="actionDraft.por_que" required></textarea></label>
        <label>Onde?<input name="onde" [(ngModel)]="actionDraft.onde" required></label>
        <label>KPI<select name="kpi" [(ngModel)]="actionDraft.kpi_id">
          <option [ngValue]="null">Sem KPI</option>
          <option *ngFor="let k of g.kpis" [ngValue]="k.kpi_id">{{ k.nome }}</option>
        </select></label>
        <label>Quando começa?<input name="quando_inicio" [(ngModel)]="actionDraft.quando_inicio" required type="date"></label>
        <label>Quando termina?<input name="quando_fim" [(ngModel)]="actionDraft.quando_fim"
          [readonly]="editActionDue !== null && isClosed(editActionDue)" required type="date"></label>
        <label>Como será feito?<textarea name="como" [(ngModel)]="actionDraft.como"
          aria-describedby="dica-etapas-kanban" required></textarea>
          <small id="dica-etapas-kanban">Numere os passos (1-, 2-, 3-) para gerar etapas no Kanban.</small>
        </label>
        <label>Custo previsto (R$)<input name="custo_previsto" [(ngModel)]="actionDraft.custo_previsto" type="number" min="0" step="0.01" required></label>
        <label>Despesa prevista (R$)<input name="despesa_prevista" [(ngModel)]="actionDraft.despesa_prevista" type="number" min="0" step="0.01" required></label>
        <footer>
          <button class="primary" [disabled]="saving || af.invalid">Salvar ação</button>
          <button type="button" class="secondary" (click)="actionOpenFor=null">Cancelar</button>
        </footer>
      </form>
    </ng-template>

    <section class="panel five-panel" *ngIf="screen === '5W2H'">
      <h2>Planos de ação 5W2H</h2>
      <p *ngIf="!detail.objetivos.length">Adicione um objetivo para criar a primeira ação.</p>
      <section class="five-group" *ngFor="let g of detail.objetivos">
        <header>
          <div>
            <small>Objetivo</small><h3>{{ g.nome }}</h3>
          </div>
          <div class="detail-actions">
            <span class="badge">{{ g.acoes.length }} {{ g.acoes.length === 1 ? 'ação' : 'ações' }}</span>
            <button *ngIf="editableDetail" type="button" class="primary small" (click)="startAction(g)">＋ Nova ação</button>
          </div>
        </header>
        <app-historico-progresso [objetivo]="g" />
        <ng-container *ngIf="actionOpenFor === g.objetivo_id && editActionId === null">
          <ng-container *ngTemplateOutlet="actionForm; context: { $implicit: g }"></ng-container>
        </ng-container>
        <app-cartao-acao *ngFor="let a of g.acoes" [acao]="a"
          [trimestre]="quarterLabel(a.quando_fim)" [situacao]="statusLabel(a.status)">
          <button *ngIf="editableDetail" type="button" class="secondary small" (click)="startAction(g, a)">Editar ação</button>
          <ng-container *ngIf="actionOpenFor === g.objetivo_id && editActionId === a.acao_id; else actionTools">
            <ng-container *ngTemplateOutlet="actionForm; context: { $implicit: g }"></ng-container>
          </ng-container>
          <ng-template #actionTools>
            <ng-container *ngTemplateOutlet="extensionForm; context: { $implicit: a }"></ng-container>
            <app-historico-acao [acaoId]="a.acao_id" [editavel]="editableDetail" />
          </ng-template>
        </app-cartao-acao>
      </section>
    </section>
    <section class="panel avaliacao-panel" *ngIf="screen==='SWOT'">
      <header class="avaliacao-header"><h3>Matriz SWOT</h3></header>
      <details class="swot-adicionar" *ngIf="editableDetail">
        <summary class="secondary">＋ Adicionar fator</summary>
        <form class="avaliacao-form swot-form" #swotForm="ngForm" (ngSubmit)="createSwot()">
          <label>Quadrante
            <select name="swotquad" [(ngModel)]="swotDraft.quadrante">
              @for (q of quadrants; track q.key) { <option [value]="q.key">{{ q.label }}</option> }
            </select>
          </label>
          <label>Impacto
            <select name="impact" [(ngModel)]="swotDraft.impacto">
              <option [ngValue]="null">Selecione (opcional)</option>
              @for (impacto of [1, 2, 3, 4, 5]; track impacto) { <option [ngValue]="impacto">{{ impacto }}/5</option> }
            </select>
          </label>
          <label class="largura-total">Descrição
            <textarea name="swotdesc" [(ngModel)]="swotDraft.descricao" required></textarea>
          </label>
          <div class="avaliacao-acoes largura-total">
            <button class="primary small" [disabled]="swotForm.invalid || saving">Registrar fator</button>
          </div>
        </form>
      </details>
      <div class="swot-matrix">
        @for (q of quadrants; track q.key) {
          @let items = swotItems(q.key);
          <section class="avaliacao-grupo" [attr.data-tom]="q.key" [attr.aria-label]="q.label">
            <header class="avaliacao-grupo-header">
              <span class="avaliacao-icone" aria-hidden="true">{{ q.icone }}</span>
              <div><small>{{ q.origin }}</small><h4>{{ q.label }}</h4></div>
              <span class="avaliacao-contagem">{{ items.length }} {{ items.length === 1 ? 'fator' : 'fatores' }}</span>
            </header>
            <ul class="avaliacao-lista">
              @for (item of items; track item.swot_id) {
                <li class="avaliacao-item">
                  <p>{{ item.descricao }}</p>
                  @if (item.impacto) {
                    <span class="swot-impacto">
                      Impacto <meter min="0" max="5" [value]="item.impacto" aria-label="Impacto"></meter>
                      <strong>{{ item.impacto }}/5</strong>
                    </span>
                  }
                  <div class="avaliacao-acoes" *ngIf="editableDetail">
                    <details class="swot-editar">
                      <summary class="secondary small">Editar</summary>
                      <form class="action-editor" (ngSubmit)="saveFactor(item,sq.value,sd.value,si.value)">
                        <label>Quadrante<select #sq><option *ngFor="let x of quadrants" [value]="x.key" [selected]="x.key===item.quadrante">{{ x.label }}</option></select></label>
                        <label>Impacto (1–5)<input #si type="number" min="1" max="5" [value]="item.impacto ?? ''"></label>
                        <label>Descrição<textarea #sd [value]="item.descricao" required></textarea></label>
                        <footer><button class="primary small" [disabled]="saving">Salvar fator</button></footer>
                      </form>
                    </details>
                    <button class="secondary small avaliar-excluir" type="button" [disabled]="saving"
                      (click)="deleteFactor(item)">Excluir</button>
                  </div>
                </li>
              } @empty {
                <li class="avaliacao-vazio">Nenhum fator registrado.</li>
              }
            </ul>
          </section>
        }
      </div>
    </section>
    <section *ngIf="screen === 'Retrospectiva'" class="panel avaliacao-panel">
      <header class="avaliacao-header">
        <h3>Retrospectiva</h3>
        <span class="retro-confirmada" *ngIf="detail.retrospectiva_confirmada" role="status">
          Retrospectiva confirmada · Somente leitura
        </span>
        <button *ngIf="editableRetrospective && detail.retrospectiva.length" class="primary small" type="button"
          [disabled]="retroBusy || retroEditId !== null || !!retroDraft.descricao.trim()"
          (click)="confirmRetrospective()">Confirmar retrospectiva</button>
      </header>
      <p *ngIf="retroError" class="notice error" role="alert">{{ retroError }}</p>
      <form *ngIf="editableRetrospective" class="avaliacao-form retro-form" [attr.data-tom]="retroDraft.tipo"
        #retroForm="ngForm" (ngSubmit)="saveRetrospective()">
        <label>Resultado<select name="retrotype" [(ngModel)]="retroDraft.tipo">
          <option value="falha">Falha</option>
          <option value="sucesso">Sucesso</option>
          <option *ngIf="retroEditId !== null" value="em_andamento">Em andamento</option>
        </select></label>
        <label>Descrição<textarea #retroDescricao name="retrodesc" [(ngModel)]="retroDraft.descricao" required minlength="2"></textarea></label>
        <div class="avaliacao-acoes largura-total">
          <button class="primary small" [disabled]="retroBusy || retroForm.invalid">{{ retroEditId === null ? 'Registrar' : 'Salvar alterações' }}</button>
          <button *ngIf="retroEditId !== null || retroDraft.descricao" class="secondary small" type="button"
            [disabled]="retroBusy" (click)="resetRetrospectiveForm()">Cancelar</button>
        </div>
      </form>
      <div class="retro-paineis">
        @for (tipo of tiposRetrospectiva; track tipo.key) {
          @let items = itensRetrospectiva(tipo.key);
          @if (tipo.key !== 'em_andamento' || items.length) {
            <section class="avaliacao-grupo" [attr.data-tom]="tipo.key" [attr.aria-label]="tipo.label">
              <header class="avaliacao-grupo-header">
                <span class="avaliacao-icone" aria-hidden="true">{{ tipo.icone }}</span>
                <h4>{{ tipo.label }}</h4>
                <span class="avaliacao-contagem">{{ items.length }} {{ items.length === 1 ? 'registro' : 'registros' }}</span>
              </header>
              <ul class="avaliacao-lista">
                @for (item of items; track item.retrospectiva_id) {
                  <li class="avaliacao-item" [class.retro-em-edicao]="retroEditId === item.retrospectiva_id">
                    <p>{{ item.descricao }}</p>
                    <div *ngIf="editableRetrospective" class="avaliacao-acoes">
                      <button class="secondary small" type="button" [disabled]="retroBusy" (click)="editRetrospective(item)">Editar</button>
                      <button class="secondary small avaliar-excluir" type="button" [disabled]="retroBusy"
                        (click)="deleteRetrospective(item)">Excluir</button>
                    </div>
                  </li>
                } @empty {
                  <li class="avaliacao-vazio">Nenhum registro.</li>
                }
              </ul>
            </section>
          }
        }
      </div>
    </section>
          <article *ngIf="screen === 'Objetivos' && childPlans.length" class="panel">
            <h3>Unidades do ciclo</h3>
            <p>Avanço consolidado · {{ detail.progresso_pct | number:'1.0-2' }}%</p>
            <div class="child-plans">
              <button *ngFor="let child of childPlans" class="secondary" (click)="abrirCiclo(child)">
                {{ child.escopo_nome }} · {{ child.progresso_pct | number:'1.0-2' }}%
              </button>
            </div>
          </article>
    <ng-container *ngIf="screen==='Objetivos'">
          <section class="create-card target-form" *ngIf="showTarget && editableDetail"><div class="card-title"><div><h2>Meta e desdobramento trimestral</h2><p>Distribua o valor anual entre Q1 e Q4. As metas mensais e semanais são calculadas a partir dos trimestres.</p></div><button class="icon-btn" (click)="showTarget=false">×</button></div><form class="entry-form" (ngSubmit)="createTarget()"><div class="form-row"><input name="targetname" [(ngModel)]="targetDraft.nome" placeholder="Nome da meta" required><select name="targettype" [(ngModel)]="targetDraft.tipo"><option value="receita">Receita</option><option value="operacional">Operacional</option><option value="outro">Outra</option></select><input name="targetunit" [(ngModel)]="targetDraft.unidade" placeholder="Unidade (R$, %, unidades)" required><input name="targetyear" type="number" step="0.01" [(ngModel)]="targetDraft.valor_anual" placeholder="Meta anual" required>
        <button class="secondary small" type="button" (click)="distributeTarget()">Dividir entre Q1 e Q4</button></div><div class="form-row"><label>Q1<input name="q1" type="number" step="0.01" [(ngModel)]="targetDraft.trimestres[0]" required></label><label>Q2<input name="q2" type="number" step="0.01" [(ngModel)]="targetDraft.trimestres[1]" required></label><label>Q3<input name="q3" type="number" step="0.01" [(ngModel)]="targetDraft.trimestres[2]" required></label><label>Q4<input name="q4" type="number" step="0.01" [(ngModel)]="targetDraft.trimestres[3]" required></label><button class="primary small" [disabled]="saving">Salvar meta</button></div></form></section>
          <section class="target-grid" *ngIf="detail.metas.length"><article class="target-card" *ngFor="let m of detail.metas; trackBy: targetKey"><div class="target-title"><div><small>{{ m.tipo==='receita'?'META DE RECEITA':'META '+m.tipo.toUpperCase() }}</small><h3>{{ m.nome }}</h3></div><b>{{ m.valor_anual | number:'1.0-2' }} {{ m.unidade }}</b></div><div class="quarter-grid"><div *ngFor="let q of m.trimestres" class="quarter"><small>Q{{ q.trimestre }}</small><b>{{ q.valor_realizado ?? '—' }} / {{ q.valor_meta }} {{ m.unidade }}</b><span>Real: {{ q.progresso_pct | number:'1.0-0' }}% · Objetivos: {{ q.progresso_objetivos_pct | number:'1.0-0' }}%</span><input *ngIf="editableDetail && m.tipo!=='receita'" aria-label="Realizado no trimestre" type="number" placeholder="Atualizar realizado" [(ngModel)]="targetActuals[m.meta_id+'-'+q.trimestre]"><button *ngIf="editableDetail && m.tipo!=='receita'" class="secondary small" (click)="recordTargetActual(m,q)">Registrar realizado</button></div></div>
              <app-meta-periodos [metaId]="m.meta_id" [unidade]="m.unidade" [faturamento]="m.tipo==='receita'"
                [editavel]="editableDetail" [referencia]="m.trimestres" (salvo)="refreshDetail()" />
              <button *ngIf="editableDetail" type="button" class="secondary small" [disabled]="saving"
                (click)="deleteTarget(m)">Excluir meta</button>
              <div class="target-links" *ngIf="editableDetail"><span>Objetivos que contribuem:</span><div *ngFor="let g of detail.objetivos" class="link-target"><span>{{ g.nome }}</span><button class="secondary small" (click)="linkGoalTarget(g,m)">Vincular</button></div></div></article></section>
          <div class="detail-grid">
            <article class="panel"><div class="card-title"><div><h3>Objetivos estratégicos</h3><p>Desdobramento e indicadores de resultado.</p></div><button *ngIf="editableDetail" class="secondary small" (click)="showGoal=!showGoal">＋ Objetivo</button></div>
              <form class="inline-form" *ngIf="showGoal && editableDetail" (ngSubmit)="createGoal()"><input name="goalName" [(ngModel)]="goalName" placeholder="Nome do objetivo" required minlength="3"><input name="goalDescription" [(ngModel)]="goalDescription" placeholder="Descrição (opcional)"><button class="primary small" [disabled]="saving">Adicionar</button></form>
              <div class="goal-list" *ngIf="detail.objetivos.length; else noGoals"><article class="goal" *ngFor="let g of detail.objetivos; trackBy: goalKey"><div class="goal-head"><div><span class="goal-status">{{ statusLabel(g.status) }}</span><h4>{{ g.nome }}</h4><p *ngIf="g.descricao">{{ g.descricao }}</p></div><b>{{ g.progresso_pct | number:'1.0-0' }}%</b></div><div class="progress"><span [style.width.%]="g.progresso_pct"></span></div>
                <app-historico-progresso [objetivo]="g" />
                <details *ngIf="editableDetail"><summary>Editar objetivo</summary><form class="action-editor" (ngSubmit)="saveGoal(g,gn.value,gd.value)"><label>Objetivo<input #gn [value]="g.nome" required minlength="3"></label><label>Descrição<textarea #gd [value]="g.descricao || ''"></textarea></label><button class="primary">Salvar objetivo</button></form></details><div class="goal-actions detail-actions" *ngIf="editableDetail">
                  <button type="button" class="secondary small" (click)="kpiOpenFor=kpiOpenFor===g.objetivo_id?null:g.objetivo_id">＋ KPI</button>
                  <button type="button" class="secondary small" [disabled]="saving" (click)="deleteGoal(g)">Excluir objetivo</button>
                </div>
                <form class="entry-form" *ngIf="editableDetail && kpiOpenFor===g.objetivo_id" (ngSubmit)="createKpi(g)"><b>Novo indicador</b><div class="form-row"><input name="kpiname" [(ngModel)]="kpiDraft.nome" placeholder="Nome do KPI" required><input name="kpiunit" [(ngModel)]="kpiDraft.unidade" placeholder="Unidade (%, R$, qtd.)" required><input name="kpitarget" type="number" [(ngModel)]="kpiDraft.valor_meta" placeholder="Meta" required></div><div class="form-row"><select name="kpiperiod" [(ngModel)]="kpiDraft.periodicidade"><option value="mensal">Mensal</option><option value="trimestral">Trimestral</option><option value="semanal">Semanal</option><option value="anual">Anual</option></select><select name="kpidirection" [(ngModel)]="kpiDraft.direcao"><option value="maior_melhor">Maior é melhor</option><option value="menor_melhor">Menor é melhor</option></select><select name="kpiorigin" [(ngModel)]="kpiDraft.origem_progresso"><option value="medicao">Valor medido</option><option value="execucao">Execução dos planos</option></select><button class="primary small" [disabled]="saving">Salvar KPI</button></div></form>
                <div *ngFor="let k of g.kpis" class="kpi-record"><div class="mini-row"><span>{{ k.nome }} · {{ k.progresso_pct | number:'1.0-0' }}% atingido</span><div class="detail-actions">
                  <b>{{ k.origem_progresso==='execucao'?'progresso pela execução':'lançar valor' }}</b>
                  <button *ngIf="editableDetail" type="button" class="secondary small" [disabled]="saving" (click)="deleteKpi(g,k)">Excluir KPI</button>
                </div></div><form *ngIf="editableDetail && k.origem_progresso!=='execucao'" class="measure-row" (ngSubmit)="recordKpi(k)"><input type="number" name="actual-{{k.kpi_id}}" [(ngModel)]="kpiActuals[k.kpi_id]" placeholder="Valor atual"><button class="secondary small">Registrar medição</button></form></div>

                <form *ngIf="editableDetail && childBranchPlans.length" class="measure-row" (ngSubmit)="deployGoal(g, branch.value)">
                  <label>Desdobrar objetivo para a filial<select #branch required>
                    <option value="">Escolha uma filial</option>
                    <option *ngFor="let child of childBranchPlans" [value]="child.planejamento_id">{{ child.escopo_nome }}</option>
                  </select></label>
                  <button class="secondary small" [disabled]="saving || !branch.value">Criar objetivo na filial</button>
                </form>
                <p class="muted" *ngIf="!g.acoes.length">Cadastre um plano 5W2H para desdobrar as tarefas executáveis.</p>
              </article></div><ng-template #noGoals><div class="empty compact"><h3>Defina o primeiro objetivo</h3><p>Conecte objetivos às metas do ciclo e acompanhe os KPIs.</p></div></ng-template>
            </article>
            <aside class="panel side-panel"><h3>Resumo do ciclo</h3><div class="stat"><span>Objetivos</span><b>{{ detail.objetivos.length }}</b></div><div class="stat"><span>Metas cadastradas</span><b>{{ detail.metas.length }}</b></div><div class="stat"><span>Progresso geral</span><b>{{ detail.progresso_pct | number:'1.0-0' }}%</b></div><div class="quarter-note"><b>Próxima etapa</b><p>Cadastre metas trimestrais e KPIs para acompanhar resultados e avanço do ano.</p></div></aside>
          </div>
        </ng-container></section>

      </section>
    </div>
        </div>
  `,
  styles: [`
    :host {
      display: block;
      min-width: 0;
      min-height: 100%;
      color: var(--text);
    }

    .layout {
      --plan-bg: var(--bg);
      --plan-surface: var(--surface);
      --plan-card: var(--card);
      --plan-line: var(--border);
      --plan-text: var(--text);
      --plan-muted: var(--text-secondary, var(--muted));
      --plan-accent: var(--accent);
      --plan-accent-hover: var(--accent-hover, var(--accent));
      --plan-positive: var(--pos, #34d399);
      --plan-info: var(--info, #38bdf8);
      --plan-warning: var(--warn, #fb923c);
      --plan-negative: var(--neg, #f43f5e);
      width: 100%;
      min-width: 0;
      color: var(--plan-text);
      font: 400 14px/1.5 'Outfit', 'Segoe UI', sans-serif;
    }

    .main,
    .content { width: 100%; min-width: 0; }
    .content { max-width: 1480px; margin-inline: auto; padding: 0; }

    h1, h2, h3, h4, h5, p { margin: 0; }
    h1, h2, h3, h4, h5 { color: var(--plan-text); letter-spacing: -.02em; }
    p { color: var(--plan-muted); }
    button, input, select, textarea { font: inherit; }
    button { color: inherit; }
    button:focus-visible, input:focus-visible, select:focus-visible,
    textarea:focus-visible, summary:focus-visible {
      outline: 2px solid var(--plan-info);
      outline-offset: 2px;
    }

    .page-heading {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 24px;
      margin: 4px 0 28px;
    }
    .eyebrow {
      margin-bottom: 8px;
      color: var(--plan-accent);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: .11em;
      text-transform: uppercase;
    }
    .page-heading h1 { font-size: clamp(26px, 3vw, 36px); line-height: 1.15; }
    .page-heading p { margin-top: 8px; max-width: 62ch; font-size: 15px; }

    .primary, .secondary, .icon-btn, .back, .cover-upload {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 40px;
      padding: 9px 14px;
      border: 1px solid transparent;
      border-radius: 9px;
      font-size: 14px;
      font-weight: 600;
      line-height: 1.2;
      text-decoration: none;
      cursor: pointer;
      transition: background-color .15s ease, border-color .15s ease, transform .15s ease;
    }
    .primary { background: var(--plan-accent); color: var(--accent-contrast); }
    .primary:hover:not(:disabled) { background: var(--plan-accent-hover); transform: translateY(-1px); }
    .primary:disabled, .secondary:disabled { opacity: .55; cursor: not-allowed; }
    .secondary, .cover-upload { border-color: var(--plan-line); background: var(--plan-surface); color: var(--plan-text); }
    .secondary:hover:not(:disabled), .cover-upload:hover { border-color: var(--plan-accent); }
    .small { min-height: 34px; padding: 7px 10px; font-size: 13px; }
    .icon-btn { width: 40px; padding: 0; border-color: var(--plan-line); background: var(--plan-surface); font-size: 22px; }
    .back { min-height: 32px; justify-content: flex-start; padding: 4px 0; border: 0; background: transparent; color: var(--plan-muted); }
    .back:hover { color: var(--plan-accent); }

    .notice {
      margin: 0 0 18px;
      padding: 12px 14px;
      border: 1px solid color-mix(in srgb, var(--plan-negative) 38%, var(--plan-line));
      border-radius: 10px;
      background: color-mix(in srgb, var(--plan-negative) 10%, var(--plan-card));
      color: var(--plan-text);
    }

    .toolbar {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 20px;
      margin: 30px 0 14px;
    }
    .toolbar-title h2 { font-size: 21px; }
    .toolbar-title p { margin-top: 3px; font-size: 13px; }
    .filters { display: flex; align-items: flex-end; gap: 12px; }
    .filters label, .create-form label, .avaliacao-form label, .action-editor label,
    .entry-form label, .cover-upload {
      display: grid;
      gap: 6px;
      min-width: 0;
      color: var(--plan-muted);
      font-size: 13px;
      font-weight: 600;
    }
    .filters select { min-width: 175px; }
    input, select, textarea {
      width: 100%;
      min-width: 0;
      min-height: 42px;
      padding: 9px 11px;
      border: 1px solid var(--plan-line);
      border-radius: 8px;
      background: var(--plan-surface);
      color: var(--plan-text);
    }
    textarea { min-height: 96px; resize: vertical; }
    input::placeholder, textarea::placeholder { color: var(--plan-muted); opacity: .8; }
    input[type=checkbox] { width: 18px; min-height: 18px; accent-color: var(--plan-accent); }

    .create-card, .panel, .empty {
      min-width: 0;
      padding: 22px;
      border: 1px solid var(--plan-line);
      border-radius: 14px;
      background: var(--plan-card);
      color: var(--plan-text);
      box-shadow: 0 8px 24px color-mix(in srgb, var(--shadow-color, #000) 8%, transparent);
    }
    .create-card { margin: 18px 0; }
    .card-title { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; margin-bottom: 16px; }
    .card-title h2, .panel h2 { font-size: 20px; }
    .card-title p { margin-top: 4px; font-size: 14px; }
    .create-form { display: grid; grid-template-columns: minmax(180px, 1.3fr) minmax(130px, .7fr) minmax(220px, 2fr) auto; align-items: end; gap: 14px; }
    .create-form .primary { white-space: nowrap; }

    .plan-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr));
      gap: 16px;
      margin-top: 18px;
    }
    .plan-card {
      display: flex;
      min-width: 0;
      min-height: 220px;
      flex-direction: column;
      align-items: stretch;
      padding: 20px;
      border: 1px solid var(--plan-line);
      border-radius: 14px;
      background: var(--plan-card);
      color: var(--plan-text);
      text-align: left;
      cursor: pointer;
      transition: border-color .16s ease, transform .16s ease, box-shadow .16s ease;
    }
    .plan-card:hover { transform: translateY(-2px); border-color: color-mix(in srgb, var(--plan-accent) 55%, var(--plan-line)); box-shadow: 0 10px 26px color-mix(in srgb, var(--shadow-color, #000) 12%, transparent); }
    .plan-card h3 { margin: 16px 0 5px; font-size: 18px; line-height: 1.35; overflow-wrap: anywhere; }
    .plan-top, .plan-foot, .progress-label { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .plan-year { color: var(--plan-accent); font-size: 13px; font-weight: 700; }
    .badge { padding: 5px 9px; border-radius: 999px; background: var(--tint-2, color-mix(in srgb, var(--plan-muted) 14%, transparent)); color: var(--plan-muted); font-size: 11px; font-weight: 600; }
    .badge.approved { background: color-mix(in srgb, var(--plan-positive) 16%, var(--plan-card)); color: var(--plan-positive); }
    .scope { font-size: 13px; }
    .progress-label { margin-top: auto; padding-top: 20px; color: var(--plan-muted); font-size: 12px; }
    .progress-label b { color: var(--plan-text); font-size: 14px; }
    .progress { height: 7px; overflow: hidden; margin-top: 7px; border-radius: 99px; background: var(--tint-2, color-mix(in srgb, var(--plan-muted) 15%, transparent)); }
    .progress span { display: block; height: 100%; border-radius: inherit; background: var(--plan-positive); transition: width .25s ease; }
    .plan-foot { margin-top: 14px; color: var(--plan-muted); font-size: 12px; }
    .plan-foot span:last-child { color: var(--plan-accent); font-weight: 600; }
    .empty { display: grid; justify-items: center; gap: 10px; margin-top: 18px; padding: 48px 24px; text-align: center; }
    .empty h3 { font-size: 19px; }
    .empty p { max-width: 48ch; }
    .empty-icon { color: var(--plan-accent); font-size: 32px; }
    .empty.compact { margin: 0; padding: 30px 18px; }

    .detail { min-width: 0; margin-top: 28px; }
    .detail-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; margin-bottom: 18px; }
    .detail-title { min-width: 0; }
    .detail-title .eyebrow { margin: 10px 0 4px; }
    .detail-title h2 { font-size: clamp(22px, 2.8vw, 30px); line-height: 1.2; overflow-wrap: anywhere; }
    .detail-title p { margin-top: 5px; }
    .detail-actions { display: flex; align-items: center; gap: 9px; }
    .cover-upload { position: relative; display: inline-flex; min-height: 38px; padding: 8px 12px; white-space: nowrap; }
    .cover-upload input { position: absolute; width: 1px; height: 1px; min-height: 1px; overflow: hidden; opacity: 0; }
    .detail-cover { display: block; width: 100%; max-height: 220px; margin: 0 0 18px; border: 1px solid var(--plan-line); border-radius: 12px; object-fit: cover; }
    .plan-tabs { position: sticky; z-index: 2; top: 0; display: flex; gap: 5px; overflow-x: auto; margin: 0 0 16px; padding: 6px; border: 1px solid var(--plan-line); border-radius: 11px; background: var(--plan-surface); scrollbar-width: thin; }
    .plan-tabs button { flex: 0 0 auto; min-height: 38px; padding: 8px 14px; border: 0; border-radius: 8px; background: transparent; color: var(--plan-muted); font-weight: 600; cursor: pointer; }
    .plan-tabs button[aria-current=page] { background: var(--plan-accent); color: var(--accent-contrast); }
    .panel { margin-bottom: 16px; }
    .panel > h2, .panel > h3 { margin-bottom: 8px; }
    .detail-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(240px, 290px); align-items: start; gap: 16px; }
    .detail-grid > .panel { min-width: 0; }
    .side-panel { position: sticky; top: 70px; }
    .stat { display: flex; justify-content: space-between; gap: 12px; padding: 13px 0; border-bottom: 1px solid var(--plan-line); color: var(--plan-muted); }
    .stat b { color: var(--plan-text); }
    .quarter-note { margin-top: 16px; padding: 14px; border-radius: 10px; background: var(--tint-1, color-mix(in srgb, var(--plan-text) 5%, transparent)); }
    .quarter-note p { margin-top: 5px; font-size: 13px; }

    .goal-list { display: grid; gap: 12px; margin-top: 14px; }
    .goal { min-width: 0; padding: 17px; border: 1px solid var(--plan-line); border-radius: 12px; background: var(--plan-surface); }
    .goal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
    .goal-head h4 { margin: 7px 0 4px; font-size: 17px; }
    .goal-head p { font-size: 14px; }
    .goal-head > b { flex: 0 0 auto; color: var(--plan-positive); font-size: 20px; }
    .goal-status { color: var(--plan-muted); font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .goal-actions, .inline-form, .measure-row, .form-row { display: flex; align-items: center; flex-wrap: wrap; gap: 9px; }
    .goal-actions { margin-top: 12px; }
    .inline-form { margin: 14px 0; }
    .inline-form > * { flex: 1 1 180px; min-width: 0; }
    .goal details, .action-box details { margin-top: 12px; }
    summary { color: var(--plan-info); font-weight: 600; cursor: pointer; }
    .kpi-record { margin-top: 12px; padding: 13px; border: 1px solid var(--plan-line); border-radius: 10px; background: var(--plan-card); }
    .mini-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; color: var(--plan-text); font-weight: 600; }
    .mini-row b { color: var(--plan-muted); font-size: 12px; font-weight: 500; }
    .measure-row { margin-top: 10px; }
    .measure-row input { flex: 1 1 180px; }
    .entry-form { display: grid; gap: 12px; margin-top: 14px; padding: 16px; border: 1px solid var(--plan-line); border-radius: 11px; background: var(--plan-bg); }
    .entry-form > b { color: var(--plan-text); }
    .muted { margin-top: 13px; color: var(--plan-muted); }

    .target-grid { display: grid; gap: 14px; margin-bottom: 16px; }
    .target-card { padding: 18px; border: 1px solid var(--plan-line); border-radius: 12px; background: var(--plan-card); }
    .target-title { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
    .target-title small { color: var(--plan-muted); font-size: 11px; font-weight: 700; letter-spacing: .07em; }
    .target-title h3 { margin-top: 4px; font-size: 17px; }
    .target-title > b { color: var(--plan-positive); text-align: right; }
    .quarter-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
    .quarter { display: grid; align-content: start; gap: 8px; min-width: 0; padding: 12px; border: 1px solid var(--plan-line); border-radius: 10px; }
    .quarter > small { color: var(--plan-accent); font-weight: 700; }
    .quarter > b { font-size: 13px; overflow-wrap: anywhere; }
    .quarter > span { color: var(--plan-muted); font-size: 12px; }
    .target-links { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 14px; color: var(--plan-muted); font-size: 13px; }
    .link-target { display: inline-flex; align-items: center; gap: 6px; padding: 5px 7px 5px 10px; border: 1px solid var(--plan-line); border-radius: 99px; background: var(--plan-surface); color: var(--plan-text); }


    .kanban { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: start; gap: 12px; max-width: 100%; overflow-x: auto; padding: 12px 1px 16px; scrollbar-width: thin; }
    .kanban-column { min-width: 230px; min-height: 140px; padding: 12px; border: 1px solid var(--plan-line); border-top: 3px solid var(--column-color, var(--plan-muted)); border-radius: 12px; background: var(--plan-bg); }
    .kanban-column:nth-child(1) { --column-color: var(--plan-muted); }
    .kanban-column:nth-child(2) { --column-color: var(--plan-info); }
    .kanban-column:nth-child(3) { --column-color: var(--plan-warning); }
    .kanban-column:nth-child(4) { --column-color: var(--plan-positive); }
    .kanban-column h5 { display: flex; justify-content: space-between; gap: 10px; margin: 2px 0 12px; font-size: 14px; }
    .kanban-column h5 small { padding: 2px 8px; border-radius: 999px; background: var(--plan-surface); color: var(--plan-muted); }
    .action-box { min-width: 0; margin: 9px 0; padding: 13px; border: 1px solid var(--plan-line); border-radius: 10px; background: var(--plan-card); overflow-wrap: anywhere; }
    .action-box:focus-visible { outline: 2px solid var(--plan-info); outline-offset: 2px; }
    .action-box .mini-row { line-height: 1.4; }
    .action-box p { margin: 9px 0; font-size: 13px; }
    .kanban-column.cdk-drop-list-receiving { outline: 2px dashed var(--plan-info); outline-offset: -3px; }
    .action-box.cdk-drag-placeholder { opacity: .25; }
    .cdk-drag-preview { background: var(--surface, #fff); box-shadow: 0 12px 28px #0004; }
    .action-handle { font-weight: 600; overflow-wrap: anywhere; }
    .cdk-drag:not(.cdk-drag-disabled) .action-handle { cursor: grab; }
    .action-deadline { display: block; margin-bottom: 8px; color: var(--plan-muted); }
    .quarter-tabs, .child-plans { display: flex; flex-wrap: wrap; gap: 8px; margin-block: 12px; }
    .quarter-tabs button[aria-pressed=true] { border-color: var(--plan-info); background: color-mix(in srgb, var(--plan-info) 15%, var(--plan-card)); }
    .progress-report { margin-block: 12px 20px; }
    .progress-report-table { overflow-x: auto; }
    .progress-report table { width: 100%; border-collapse: collapse; text-align: left; }
    .progress-report th, .progress-report td { padding: 9px 8px; border-bottom: 1px solid var(--plan-line); }
    .report-progress { white-space: nowrap; }
    .report-progress .progress { display: inline-block; vertical-align: middle; width: clamp(40px, 12vw, 120px); margin-inline-end: 10px; }
    .board-hint, .board-feedback { color: var(--plan-muted); font-size: 13px; }
    .finance-line { display: grid; gap: 5px; margin: 10px 0; color: var(--plan-muted); font-size: 12px; }
    .task-row { display: flex; align-items: center; gap: 9px; padding: 9px 0; border-top: 1px solid var(--plan-line); color: var(--plan-text); }
    .task-row span { flex: 1; }
    .task-row small { color: var(--plan-muted); }
    .task-form { display: flex; gap: 8px; margin: 10px 0; }
    .task-form input { flex: 1; }

    .five-group { margin-top: 16px; padding-top: 16px; border-top: 1px solid var(--plan-line); }
    .five-group > header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .five-group > header h3 { margin-top: 3px; font-size: 17px; }
    .action-editor { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; margin: 12px 0; padding: 16px; border: 1px solid var(--plan-line); border-radius: 11px; background: var(--plan-bg); }
    .action-editor h4, .action-editor footer { grid-column: 1 / -1; }
    .action-editor footer { display: flex; gap: 9px; }
    .action-editor label:has(textarea) { grid-column: span 2; }

    @media (max-width: 1100px) {
      .create-form { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .create-form .wide { grid-column: span 2; }
      .kanban { grid-template-columns: repeat(4, minmax(240px, 1fr)); }
      .detail-grid { grid-template-columns: minmax(0, 1fr) 240px; }
    }

    @media (max-width: 800px) {
      .page-heading { align-items: flex-start; flex-direction: column; margin-bottom: 22px; }
      .page-heading > .primary { width: 100%; }
      .toolbar { align-items: stretch; flex-direction: column; gap: 12px; margin-top: 24px; }
      .filters { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .filters select { min-width: 0; }
      .detail-head { align-items: flex-start; flex-direction: column; }
      .detail-actions { width: 100%; flex-wrap: wrap; }
      .detail-grid { grid-template-columns: minmax(0, 1fr); }
      .side-panel { position: static; }
      .quarter-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .kanban { display: flex; overscroll-behavior-inline: contain; scroll-snap-type: x mandatory; }
      .kanban-column { flex: 0 0 min(82vw, 330px); scroll-snap-align: start; }
    }

    @media (max-width: 560px) {
      .content { padding: 0; }
      .page-heading p { font-size: 14px; }
      .create-card, .panel, .empty { padding: 16px; border-radius: 12px; }
      .create-form { grid-template-columns: minmax(0, 1fr); }
      .create-form .wide { grid-column: auto; }
      .create-form .primary { width: 100%; }
      .filters { grid-template-columns: minmax(0, 1fr); }
      .plan-grid { grid-template-columns: minmax(0, 1fr); gap: 11px; }
      .plan-card { min-height: 200px; padding: 16px; }
      .detail-actions > * { flex: 1 1 140px; }
      .plan-tabs { margin-inline: -2px; }
      .plan-tabs button { flex: 1 0 calc(50% - 6px); }
      .quarter-grid { grid-template-columns: minmax(0, 1fr); }
      .target-title { flex-direction: column; }
      .target-title > b { text-align: left; }
      .goal { padding: 14px; }
      .goal-head h4 { font-size: 16px; }
      .goal-head > b { font-size: 18px; }
      .action-editor { grid-template-columns: minmax(0, 1fr); padding: 13px; }
      .action-editor h4, .action-editor footer, .action-editor label:has(textarea) { grid-column: auto; }
      .action-editor footer { flex-direction: column; }
      .action-editor footer button { width: 100%; }
    }
  `],
})
export class PlanejamentoAnualComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly retroDescricao = viewChild<ElementRef<HTMLTextAreaElement>>('retroDescricao');
  private readonly base = `${environment.apiUrl}/planejamento`;
  readonly tabs = ['Retrospectiva', 'SWOT', 'Objetivos', '5W2H', 'Kanban'];
  screen = 'Objetivos';
  scopeFilter: number | null = null;
  responsibleFilter = '';
  progressGroup: ProgressGroup = 'empresa';
  readonly rotulosProgresso: Record<ProgressGroup, string> = {
    grupo: 'Grupo', empresa: 'Empresa', filial: 'Filial / área', responsavel: 'Responsável',
  };

  scopePath(s: Scope): string {
    const parent = this.scopes.find(p => p.escopo_id === s.pai_escopo_id);
    return parent ? this.scopePath(parent) + ' / ' + s.nome : s.nome;
  }
  get editableScopes(): Scope[] { return this.orderedScopes.filter(s => s.pode_editar); }
  get detailScope(): Scope | undefined { return this.scopes.find(s => s.escopo_id === this.detail?.escopo_id); }
  get editableDetail(): boolean { return !!this.detailScope?.pode_editar; }
  get editableRetrospective(): boolean { return this.editableDetail && !this.detail?.retrospectiva_confirmada; }
  get detailResponsibles(): string {
    return this.detailScope?.responsaveis.join(', ') || 'A definir';
  }
  get childPlans(): Plan[] {
    return this.plans.filter(p => p.ano === this.detail?.ano && this.scopes.some(s => s.escopo_id === p.escopo_id && s.pai_escopo_id === this.detail?.escopo_id));
  }
  get childBranchPlans(): Plan[] {
    return this.childPlans.filter(plan => this.scopes.some(scope =>
      scope.escopo_id === plan.escopo_id && scope.tipo === 'filial' && scope.pode_editar));
  }
  get orderedScopes(): Scope[] {
    return [...this.scopes].sort((a,b) => this.scopePath(a).localeCompare(this.scopePath(b),'pt-BR'));
  }
  get responsibleNames(): string[] {
    return [...new Set(this.matchedScopes(false).flatMap(scope => scope.tipo === 'filial' ? this.responsibles(scope) : []))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }
  get visiblePlans(): Plan[] {
    const ids = new Set(this.matchedScopes().map(scope => scope.escopo_id));
    return this.yearPlans.filter(plan => ids.has(plan.escopo_id));
  }
  get yearPlans(): Plan[] {
    return this.plans.filter(plan => this.yearFilter === null || plan.ano === this.yearFilter);
  }
  get consolidacoesSemPlano(): Array<{ escopo: Scope; ano: number }> {
    if (this.responsibleFilter) return [];
    const permitidos = new Map(this.matchedScopes().map(escopo => [escopo.escopo_id, escopo]));
    const existentes = new Set(this.yearPlans.map(plano => `${plano.escopo_id}/${plano.ano}`));
    const faltantes = new Map<string, { escopo: Scope; ano: number }>();
    for (const plano of this.yearPlans) {
      const escopo = permitidos.get(plano.escopo_id);
      if (!escopo) continue;
      for (const pai of this.ancestrais(escopo, permitidos)) {
        const chave = `${pai.escopo_id}/${plano.ano}`;
        if ((pai.tipo === 'grupo' || pai.tipo === 'empresa') && !existentes.has(chave)) {
          faltantes.set(chave, { escopo: pai, ano: plano.ano });
        }
      }
    }
    return [...faltantes.values()].sort((a, b) => b.ano - a.ano ||
      this.scopePath(a.escopo).localeCompare(this.scopePath(b.escopo), 'pt-BR'));
  }
  get progressRows(): ProgressRow[] {
    const totals = new Map<string | number, { label: string; count: number; sum: number }>();
    const yearPlans = this.yearPlans;
    const scopes = new Map(this.scopes.map(scope => [scope.escopo_id, scope]));
    for (const scope of this.matchedScopes()) {
      let grupos: Array<{ chave: string | number; label: string }> = [];
      if (this.progressGroup === 'empresa' || this.progressGroup === 'grupo') {
        const nivel = [scope, ...this.ancestrais(scope, scopes)].find(item => item.tipo === this.progressGroup);
        if (nivel) grupos = [{ chave: nivel.escopo_id, label: nivel.nome }];
      } else if (this.progressGroup === 'filial' && scope.tipo === 'filial') {
        grupos = [{ chave: scope.escopo_id, label: scope.nome }];
      } else if (this.progressGroup === 'responsavel' && scope.tipo === 'filial') {
        grupos = this.responsibles(scope).filter(name => !this.responsibleFilter || name === this.responsibleFilter)
          .map(label => ({ chave: label, label }));
      }
      const plans = yearPlans.filter(plan => plan.escopo_id === scope.escopo_id);
      for (const { chave, label } of grupos) {
        const total = totals.get(chave) ?? { label, count: 0, sum: 0 };
        for (const plan of plans) {
          total.count += Number(plan.objetivos_proprios);
          total.sum += Number(plan.soma_propria);
        }
        totals.set(chave, total);
      }
    }
    return Array.from(totals.values(), ({label, count, sum}) =>
      ({ label, objetivos: count, progresso: count ? sum / count : 0 }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }
  private responsibles(scope: Scope): string[] {
    return scope.responsaveis.length ? scope.responsaveis : ['A definir'];
  }
  private ancestrais(escopo: Scope, escopos: Map<number, Scope>): Scope[] {
    const caminho: Scope[] = [];
    const visitados = new Set<number>([escopo.escopo_id]);
    let pai = escopos.get(escopo.pai_escopo_id ?? 0);
    while (pai && !visitados.has(pai.escopo_id)) {
      caminho.push(pai);
      visitados.add(pai.escopo_id);
      pai = escopos.get(pai.pai_escopo_id ?? 0);
    }
    return caminho;
  }
  private matchedScopes(filterResponsible = true): Scope[] {
    const scopes = new Map(this.scopes.map(scope => [scope.escopo_id, scope]));
    return this.scopes.filter(scope => (
      this.scopeFilter === null || scope.escopo_id === this.scopeFilter ||
      this.ancestrais(scope, scopes).some(item => item.escopo_id === this.scopeFilter)
    ) && (
      !filterResponsible || !this.responsibleFilter ||
      (scope.tipo === 'filial' && this.responsibles(scope).includes(this.responsibleFilter))
    ));
  }
  resetUnitFilter(): void {
    if (!this.responsibleNames.includes(this.responsibleFilter)) this.responsibleFilter = '';
    this.closeDetail();
  }
  scopes: Scope[] = [];
  plans: Plan[] = [];
  detail: PlanDetail | null = null;
  consolidado: PlanejamentoConsolidado | null = null;
  selecaoConsolidado: { escopo: Scope; ano: number } | null = null;
  get years(): number[] {
    const current = new Date().getFullYear();
    return [...new Set([current, current + 1, current + 2, 2027, ...this.plans.map(plan => plan.ano)])].sort((a, b) => b - a);
  }
  yearFilter: number | null = 2027;
  showCreate = false;
  showGoal = false;
  showTarget = false;
  kpiOpenFor: number | null = null;
  actionOpenFor: number | null = null;
  saving = false;
  error = '';
  scopeError = '';
  plansError = '';
  loadingScopes = true;
  loadingPlans = true;
  goalName = '';
  goalDescription = '';
  kpiDraft = { nome: '', unidade: '', valor_meta: 0, periodicidade: 'mensal', direcao: 'maior_melhor', origem_progresso: 'medicao' };
  actionDraft: { kpi_id: number | null; o_que: string; por_que: string; onde: string; quando_inicio: string; quando_fim: string; responsavel_texto: string; como: string; custo_previsto: number; despesa_prevista: number } = { kpi_id: null, o_que: '', por_que: '', onde: '', quando_inicio: '', quando_fim: '', responsavel_texto: '', como: '', custo_previsto: 0, despesa_prevista: 0 };
  taskNames: Record<number, string> = {};
  taskDates: Record<number, string> = {};
  targetActuals: Record<string, number> = {};
  kpiActuals: Record<number, number> = {};
  actionActuals: Record<string, number> = {};
  targetDraft = { nome: '', tipo: 'receita', unidade: 'R$', valor_anual: 0, trimestres: [0, 0, 0, 0] };
  retroDraft: RetrospectiveDraft = { tipo: 'falha', descricao: '' };
  retroEditId: number | null = null;
  retroBusy = false;
  retroError = '';
  readonly columns = [
    {key:'novo', label:'Novo'},
    {key:'em_andamento', label:'Em andamento'},
    {key:'pausado', label:'Pausado'},
    {key:'concluido', label:'Concluído'}
  ];
  readonly quarters = [1, 2, 3, 4];
  boardYear = 2027;
  boardQuarter = 1;
  get boardYears(): number[] {
    if (!this.detail) return [];
    const years = this.detail.objetivos.flatMap(goal => goal.acoes.map(action => Number(action.quando_fim.slice(0, 4))));
    return [...new Set([this.detail.ano, ...years])].sort((a, b) => a - b);
  }
  quarterLabel(date: string): string {
    return `Q${this.quarterOf(date)}/${date.slice(0, 4)}`;
  }
  private quarterOf(date: string): number {
    return Math.ceil(Number(date.slice(5, 7)) / 3);
  }
  isClosed(date: string): boolean {
    const today = this.detail?.data_referencia;
    if (!today) return false;
    const year = date.slice(0, 4);
    const currentYear = today.slice(0, 4);
    return year < currentYear || (year === currentYear && this.quarterOf(date) < this.quarterOf(today));
  }
  canExtend(action: Action): boolean {
    return this.editableDetail && action.status !== 'concluido' && this.isClosed(action.quando_fim);
  }
  extendAction(action: Action, newDue: string, reason: string): void {
    if (!this.canExtend(action) || this.pendingMoves.has(action.acao_id) || !newDue || reason.trim().length < 2) return;
    this.pendingMoves.add(action.acao_id);
    this.error = '';
    this.moveNotice = '';
    const planId = this.detail?.planejamento_id;
    this.http.patch(`${this.base}/actions/${action.acao_id}/extension`, {
      prazo_anterior: action.quando_fim, novo_prazo: newDue, motivo: reason.trim(),
    }).subscribe({
      next: () => {
        this.pendingMoves.delete(action.acao_id);
        if (this.detail?.planejamento_id !== planId) return;
        this.boardYear = Number(newDue.slice(0, 4));
        this.boardQuarter = this.quarterOf(newDue);
        this.moveNotice = `Prazo prorrogado para ${this.quarterLabel(newDue)}.`;
        this.refreshDetail();
      },
      error: error => {
        this.pendingMoves.delete(action.acao_id);
        this.handleError(error);
      },
    });
  }
  columnCards(plan: PlanDetail, status: string) {
    return plan.objetivos.flatMap(goal => goal.acoes
      .filter(action => (this.pendingStatuses.get(action.acao_id) ?? action.status) === status
        && Number(action.quando_fim.slice(0, 4)) === this.boardYear
        && this.quarterOf(action.quando_fim) === this.boardQuarter)
      .map(action => ({
        ...action, goalName: goal.nome,
        kpiName: goal.kpis.find(kpi => kpi.kpi_id === action.kpi_id)?.nome ?? 'Sem KPI vinculado'
      })));
  }
  trackCard(_: number, action: Action): number { return action.acao_id; }

  pendingMoves = new Set<number>();
  private readonly pendingStatuses = new Map<number, string>();
  moveNotice = '';

  dropCard(event: CdkDragDrop<string, string, Action>): void {
    const planId = this.detail?.planejamento_id;
    const { acao_id: actionId } = event.item.data;
    const status = event.container.data;
    if (event.container === event.previousContainer || planId == null
      || !this.editableDetail || this.pendingMoves.has(actionId)) return;

    const column: HTMLElement = event.container.element.nativeElement;
    const release = event.event;
    const pointer = 'changedTouches' in release ? release.changedTouches[0] : release;
    if (!pointer || !column.contains(column.ownerDocument.elementFromPoint(pointer.clientX, pointer.clientY))) return;

    this.error = '';
    this.moveNotice = '';
    this.pendingMoves.add(actionId);
    this.pendingStatuses.set(actionId, status);
    this.cdr.markForCheck();

    this.http.patch(`${this.base}/actions/${actionId}/status`, { status }).pipe(
      finalize(() => {
        this.pendingMoves.delete(actionId);
        this.pendingStatuses.delete(actionId);
        this.cdr.markForCheck();
      }),
    ).subscribe({
      next: () => {
        const detail = this.detail;
        if (detail?.planejamento_id !== planId) return;
        for (const goal of detail.objetivos) {
          const action = goal.acoes.find(item => item.acao_id === actionId);
          if (action) {
            action.status = status;
            break;
          }
        }
        this.moveNotice = `Situação atualizada: ${this.statusLabel(status)}`;
        this.refreshDetail();
      },
      error: error => {
        if (this.detail?.planejamento_id !== planId) return;
        this.moveNotice = this.requestError(error, 'mover a ação');
      },
    });
  }
  readonly quadrants = [
    { key: 'forca', label: 'Forças', origin: 'Fator interno', icone: '+' },
    { key: 'fraqueza', label: 'Fraquezas', origin: 'Fator interno', icone: '−' },
    { key: 'oportunidade', label: 'Oportunidades', origin: 'Fator externo', icone: '↗' },
    { key: 'ameaca', label: 'Ameaças', origin: 'Fator externo', icone: '!' },
  ];
  readonly tiposRetrospectiva = [
    { key: 'falha', label: 'Falhas', icone: '×' },
    { key: 'sucesso', label: 'Sucessos', icone: '✓' },
    { key: 'em_andamento', label: 'Em andamento', icone: '…' },
  ] as const;

  itensRetrospectiva(tipo: RetrospectiveDraft['tipo']): RetrospectiveEntry[] {
    return this.detail?.retrospectiva.filter(item => item.tipo === tipo) ?? [];
  }

  swotItems(key: string): Assessment[] {
    return this.detail?.swot.filter(item => item.quadrante === key) ?? [];
  }
  swotDraft: { quadrante: string; descricao: string; impacto: number | null } = { quadrante: 'forca', descricao: '', impacto: null };
  newPlan: { escopo_id: number | null; ano: number; titulo: string } = { escopo_id: null, ano: new Date().getFullYear(), titulo: '' };

  ngOnInit(): void { this.load(); }
  load(): void {
    this.error = '';
    this.scopeError = '';
    this.loadingScopes = true;
    this.http.get<Scope[]>(`${this.base}/scopes`).pipe(finalize(() => {
      this.loadingScopes = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: scopes => {
        if (!Array.isArray(scopes)) {
          this.scopeError = 'Não foi possível carregar as unidades. A API devolveu uma resposta inesperada.';
          return;
        }
        this.scopes = scopes;
        if (this.progressGroup === 'empresa' && !scopes.some(scope => scope.tipo === 'empresa')) {
          this.progressGroup = 'filial';
        }
      },
      error: e => { this.scopeError = this.requestError(e, 'carregar as unidades'); },
    });
    this.loadPlans();
  }

  loadPlans(): void {
    this.plansError = '';
    this.loadingPlans = true;
    this.http.get<Plan[]>(`${this.base}/plans`).pipe(finalize(() => {
      this.loadingPlans = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: plans => {
        if (Array.isArray(plans)) this.plans = plans;
        else this.plansError = 'Não foi possível carregar os ciclos. A API devolveu uma resposta inesperada.';
      },
      error: e => { this.plansError = this.requestError(e, 'carregar os ciclos'); },
    });
  }

  deployGoal(g: Goal, value: string): void {
    if (!value || this.saving) return;
    const planId=Number(value);
    this.saving=true;
    this.http.post(this.base+'/goals/'+g.objetivo_id+'/deploy/'+planId,{}).subscribe({
      next:()=>{this.saving=false;this.open({planejamento_id:planId});this.loadPlans();},
      error:e=>{this.saving=false;this.handleError(e);}
    });
  }
  openActionUpdate(details: HTMLDetailsElement, history: HistoricoAcaoComponent): void {
    details.open = true;
    history.abrirComentario();
  }

  prepareActionPaste(event: KeyboardEvent, details: HTMLDetailsElement, history: HistoricoAcaoComponent): void {
    if (this.editableDetail && event.target === event.currentTarget &&
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') {
      this.openActionUpdate(details, history);
    }
  }

  pasteActionUpdate(event: ClipboardEvent, details: HTMLDetailsElement, history: HistoricoAcaoComponent): void {
    if (history.colarImagem(event)) this.openActionUpdate(details, history);
  }

  async uploadCover(event: Event, plan: PlanDetail): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error = '';
    this.saving = true;
    try {
      const blob = await prepararImagemPlanejamento(file);
      this.http.put(this.base + '/plans/' + plan.planejamento_id + '/cover', blob).subscribe({
        next: () => { this.saving = false; this.refreshDetail(); },
        error: e => { this.saving = false; this.handleError(e); }
      });
    } catch (e) {
      this.saving = false;
      this.error = e instanceof Error && !(e instanceof DOMException) ? e.message : 'Não foi possível ler a imagem.';
    }
  }

  openPlanForm(): void {
    this.newPlan.ano = this.yearFilter ?? new Date().getFullYear();
    this.showCreate = true;
  }

  createPlan(): void {
    const plan = { ...this.newPlan, titulo: this.newPlan.titulo.trim() };
    if (this.saving || plan.escopo_id === null || !Number.isInteger(plan.ano)
        || plan.ano < 2000 || plan.ano > 2200 || plan.titulo.length < 3 || plan.titulo.length > 180) return;
    this.error = '';
    this.saving = true;
    this.http.post<Pick<Plan, 'planejamento_id'>>(`${this.base}/plans`, plan).subscribe({
      next: created => {
        this.yearFilter = plan.ano;
        this.showCreate = false;
        this.newPlan.titulo = '';
        this.saving = false;
        this.loadPlans();
        this.open(created);
      },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  private detailRequest = 0;
  closeDetail(): void {
    this.detailRequest++;
    this.detail = null;
    this.consolidado = null;
    this.selecaoConsolidado = null;
  }
  temConsolidado(escopoId: number): boolean {
    const escopo = this.scopes.find(item => item.escopo_id === escopoId);
    return escopo?.tipo === 'grupo' || escopo?.tipo === 'empresa';
  }
  abrirCiclo(plano: Plan): void {
    const escopo = this.scopes.find(item => item.escopo_id === plano.escopo_id);
    if (escopo && this.temConsolidado(escopo.escopo_id)) this.abrirConsolidado(escopo, plano.ano);
    else this.open(plano);
  }
  abrirConsolidado(escopo: Scope, ano: number): void {
    this.closeDetail();
    this.error = '';
    this.selecaoConsolidado = { escopo, ano };
    const request = this.detailRequest;
    this.http.get<PlanejamentoConsolidado>(`${this.base}/consolidado`, { params: { escopo_id: escopo.escopo_id, ano } })
      .subscribe({
        next: dados => {
          if (request !== this.detailRequest) return;
          this.consolidado = dados;
          this.cdr.markForCheck();
        },
        error: e => { if (request === this.detailRequest) this.handleError(e); },
      });
  }
  open(plan: Pick<Plan, 'planejamento_id'>): void {
    this.error = '';
    this.selecaoConsolidado = null;
    this.consolidado = null;
    const request = ++this.detailRequest;
    this.http.get<PlanDetail>(`${this.base}/plans/${plan.planejamento_id}`).subscribe({
      next: detail => {
        if (request !== this.detailRequest) return;
        if (this.detail?.planejamento_id !== detail.planejamento_id) {
          this.showGoal = false;
          this.showTarget = false;
          this.kpiOpenFor = null;
          this.actionOpenFor = null;
          this.moveNotice = '';
          this.resetRetrospectiveForm();
          this.retroError = '';
          this.boardYear = detail.ano;
          this.boardQuarter = detail.data_referencia.startsWith(String(detail.ano)) ? this.quarterOf(detail.data_referencia) : 1;
        }
        this.detail = detail;
        this.cdr.markForCheck();
      },
      error: e => { if (request === this.detailRequest) this.handleError(e); },
    });
  }

  createGoal(): void {
    if (!this.detail || !this.goalName.trim()) return;
    this.saving = true;
    this.http.post(`${this.base}/plans/${this.detail.planejamento_id}/goals`, { nome: this.goalName, descricao: this.goalDescription || null }).subscribe({
      next: () => { this.goalName = ''; this.goalDescription = ''; this.showGoal = false; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  createKpi(goal: Goal): void {
    this.saving = true;
    this.http.post(`${this.base}/goals/${goal.objetivo_id}/kpis`, this.kpiDraft).subscribe({
      next: () => { this.kpiDraft = { nome: '', unidade: '', valor_meta: 0, periodicidade: 'mensal', direcao: 'maior_melhor', origem_progresso: 'medicao' }; this.kpiOpenFor = null; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  distributeTarget(): void {
    if (!Number.isFinite(this.targetDraft.valor_anual)) return;
    const centavos = Math.round(this.targetDraft.valor_anual * 100);
    const porTrimestre = Math.trunc(centavos / 4);
    this.targetDraft.trimestres = [porTrimestre, porTrimestre, porTrimestre, centavos - 3 * porTrimestre]
      .map(valor => valor / 100);
  }

  createTarget(): void {
    if (!this.detail) return;
    this.saving = true;
    this.http.post(`${this.base}/plans/${this.detail.planejamento_id}/targets`, this.targetDraft).subscribe({
      next: () => { this.targetDraft = { nome: '', tipo: 'receita', unidade: 'R$', valor_anual: 0, trimestres: [0, 0, 0, 0] }; this.showTarget = false; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  recordTargetActual(target: Target, quarter: TargetQuarter): void {
    const key = `${target.meta_id}-${quarter.trimestre}`;
    const valor_realizado = this.targetActuals[key];
    if (valor_realizado === undefined) return;
    this.http.patch(`${this.base}/targets/${target.meta_id}/quarters/${quarter.trimestre}`, { valor_realizado }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  recordKpi(kpi: Kpi): void {
    const actual = this.kpiActuals[kpi.kpi_id];
    if (actual === undefined) return;
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    this.http.post(`${this.base}/kpis/${kpi.kpi_id}/measurements`, { periodo_inicio: iso(start), periodo_fim: iso(today), valor_realizado: actual }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  linkGoalTarget(goal: Goal, target: Target): void {
    this.http.put(`${this.base}/goals/${goal.objetivo_id}/targets/${target.meta_id}`, { peso_contribuicao: 1 }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  recordActionActuals(action: Action): void {
    const cost = this.actionActuals[`${action.acao_id}-cost`];
    const expense = this.actionActuals[`${action.acao_id}-expense`];
    this.http.patch(`${this.base}/actions/${action.acao_id}/actuals`, { custo_realizado: cost, despesa_realizada: expense }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  resetRetrospectiveForm(): void {
    this.retroDraft = { tipo: 'falha', descricao: '' };
    this.retroEditId = null;
  }

  editRetrospective(item: RetrospectiveEntry): void {
    if (!this.editableRetrospective || this.retroBusy) return;
    this.retroEditId = item.retrospectiva_id;
    this.retroDraft = { tipo: item.tipo, descricao: item.descricao };
    this.retroError = '';
    this.retroDescricao()?.nativeElement.focus();
  }

  saveRetrospective(): void {
    if (!this.detail || !this.editableRetrospective || this.retroBusy) return;
    const descricao = this.retroDraft.descricao.trim();
    if (descricao.length < 2) return;
    const url = `${this.base}/plans/${this.detail.planejamento_id}/retrospective`;
    const data = { tipo: this.retroDraft.tipo, descricao };
    const request = this.retroEditId === null
      ? this.http.post(url, data)
      : this.http.put(`${url}/${this.retroEditId}`, data);
    this.changeRetrospective(request, this.detail.planejamento_id, () => this.resetRetrospectiveForm());
  }

  deleteRetrospective(item: RetrospectiveEntry): void {
    if (!this.detail || !this.editableRetrospective || this.retroBusy) return;
    if (!window.confirm('Excluir este registro da retrospectiva?')) return;
    const planId = this.detail.planejamento_id;
    const request = this.http.delete(`${this.base}/plans/${planId}/retrospective/${item.retrospectiva_id}`);
    this.changeRetrospective(request, planId, () => {
      if (this.retroEditId === item.retrospectiva_id) this.resetRetrospectiveForm();
    });
  }

  confirmRetrospective(): void {
    const plan = this.detail;
    if (!plan?.retrospectiva.length || !this.editableRetrospective || this.retroBusy) return;
    if (this.retroEditId !== null || this.retroDraft.descricao.trim()) return;
    if (!window.confirm('Confirmar a retrospectiva deste ciclo? A confirmação bloqueia novas inclusões, edições e exclusões.')) return;
    const request = this.http.put(`${this.base}/plans/${plan.planejamento_id}/retrospective/confirmation`, {});
    this.changeRetrospective(request, plan.planejamento_id, () => {
      if (this.detail) this.detail.retrospectiva_confirmada = true;
    });
  }

  private changeRetrospective(request: Observable<unknown>, planId: number, onSaved: () => void): void {
    this.retroBusy = true;
    this.retroError = '';
    request.pipe(finalize(() => {
      this.retroBusy = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: () => {
        if (this.detail?.planejamento_id !== planId) return;
        onSaved();
        this.refreshDetail();
      },
      error: e => {
        if (this.detail?.planejamento_id !== planId) return;
        this.retroError = this.requestError(e, 'salvar a retrospectiva');
        if (e.status === 409) this.refreshDetail();
      },
    });
  }

  createSwot(): void {
    if (!this.detail) return;
    this.http.post(`${this.base}/plans/${this.detail.planejamento_id}/swot`, this.swotDraft).subscribe({ next: () => { this.swotDraft = { quadrante: 'forca', descricao: '', impacto: null }; this.refreshDetail(); }, error: e => this.handleError(e) });
  }

  editActionId:number|null=null;
  editActionDue: string | null = null;
  responsavelAnterior: string | null = null;
  get responsaveisDaAcao(): string[] {
    return this.detailScope ? this.responsibles(this.detailScope) : [];
  }

  startAction(g:Goal,a?:Action):void {
    this.actionOpenFor=g.objetivo_id;
    this.editActionId=a?.acao_id ?? null;
    this.editActionDue = a?.quando_fim ?? null;
    this.responsavelAnterior = a?.responsavel_texto || null;
    const opcoes = this.responsaveisDaAcao;
    const responsavel = this.responsavelAnterior ?? (opcoes.length === 1 ? opcoes[0] : '');
    this.actionDraft = a
      ? { ...a, responsavel_texto: responsavel }
      : { kpi_id: null, o_que: '', por_que: '', onde: '', quando_inicio: '', quando_fim: '',
          responsavel_texto: responsavel, como: '', custo_previsto: 0, despesa_prevista: 0 };
  }
  saveGoal(g:Goal,nome:string,descricao:string):void {
    this.http.put(this.base+'/plans/'+this.detail!.planejamento_id+'/goals/'+g.objetivo_id,{nome,descricao}).subscribe({next:()=>this.refreshDetail(),error:e=>this.handleError(e)});
  }
  targetKey(_: number, target: Target): number { return target.meta_id; }
  goalKey(_: number, goal: Goal): number { return goal.objetivo_id; }

  deleteFactor(item: Assessment): void {
    if (this.detail && item.swot_id != null) {
      this.deleteRecord('/plans/' + this.detail.planejamento_id + '/swot/' + item.swot_id,
        'Excluir este fator da SWOT?');
    }
  }

  deleteTarget(target: Target): void {
    if (this.detail) this.deleteRecord('/plans/' + this.detail.planejamento_id + '/targets/' + target.meta_id,
      'Excluir esta meta e os seus lançamentos?');
  }

  deleteGoal(goal: Goal): void {
    if (this.detail) this.deleteRecord('/plans/' + this.detail.planejamento_id + '/goals/' + goal.objetivo_id,
      'Excluir este objetivo, seus indicadores e suas ações?');
  }

  deleteKpi(goal: Goal, kpi: Kpi): void {
    this.deleteRecord('/goals/' + goal.objetivo_id + '/kpis/' + kpi.kpi_id,
      'Excluir este KPI e suas medições?');
  }

  private deleteRecord(path: string, message: string): void {
    const planId = this.detail?.planejamento_id;
    if (!this.editableDetail || this.saving || !window.confirm(message)) return;
    this.saving = true;
    this.error = '';
    this.http.delete(this.base + path).pipe(finalize(() => {
      this.saving = false;
      this.cdr.markForCheck();
    })).subscribe({
      next: () => { if (this.detail?.planejamento_id === planId) this.refreshDetail(); },
      error: e => { if (this.detail?.planejamento_id === planId) this.handleError(e); },
    });
  }

  saveFactor(item:Assessment,quadrante:string,descricao:string,impacto:string):void {
    this.http.put(this.base+'/plans/'+this.detail!.planejamento_id+'/swot/'+item.swot_id,{quadrante,descricao,impacto:impacto?Number(impacto):null}).subscribe({next:()=>this.refreshDetail(),error:e=>this.handleError(e)});
  }
  createAction(goal: Goal): void {
    if (!this.detail || this.saving) return;
    const responsavel = this.actionDraft.responsavel_texto;
    if (!responsavel || (!this.responsaveisDaAcao.includes(responsavel) && responsavel !== this.responsavelAnterior)) {
      this.error = 'Selecione um responsável para a ação.';
      return;
    }
    const planId = this.detail.planejamento_id;
    const due = this.actionDraft.quando_fim;
    const editId = this.editActionId;
    this.saving = true;
    const save = editId
      ? this.http.put(`${this.base}/plans/${planId}/actions/${editId}`, this.actionDraft)
      : this.http.post(`${this.base}/goals/${goal.objetivo_id}/actions`, this.actionDraft);
    save.subscribe({
      next: () => {
        this.saving = false;
        if (this.detail?.planejamento_id !== planId) return;
        this.actionOpenFor = null;
        this.boardYear = Number(due.slice(0, 4));
        this.boardQuarter = this.quarterOf(due);
        this.refreshDetail();
      },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  createActionTask(action: Action): void {
    const nome = this.taskNames[action.acao_id]?.trim(); if (!nome) return;
    this.saving = true;
    this.http.post(`${this.base}/actions/${action.acao_id}/tasks`, { nome }).subscribe({
      next: () => { this.taskNames[action.acao_id] = ''; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  toggleTask(task: Task): void {
    const status = task.status === 'concluida' ? 'a_fazer' : 'concluida';
    this.http.patch(`${this.base}/tasks/${task.tarefa_id}`, { status }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  refreshDetail(): void { if (this.detail) this.open(this.detail); this.loadPlans(); }
  scopeLabel(s: Scope): string { return s.tipo === 'grupo' ? 'Grupo' : s.tipo === 'empresa' ? 'Empresa' : s.tipo === 'corporativo' ? 'Corporativo' : 'Filial'; }
  statusLabel(s: string): string {
    const column = this.columns.find(item => item.key === s);
    if (column) return column.label;
    return ({ rascunho: 'Em elaboração', revisao: 'Em revisão', aprovado: 'Aprovado', encerrado: 'Encerrado',
      planejado: 'Planejado', ativo: 'Em andamento', em_risco: 'Em risco' } as Record<string, string>)[s] ?? s;
  }
  handleError(error: HttpErrorResponse): void {
    this.error = this.requestError(error, 'concluir a operação');
    this.cdr.markForCheck();
  }

  private requestError(error: HttpErrorResponse, operation: string): string {
    const detail = error.error?.detail;
    const failed = `Não foi possível ${operation}.`;
    if (error.status === 0) return `${failed} Verifique a conexão com a API do CORUJA.`;
    if (error.status === 401) return 'Sua sessão expirou. Entre no CORUJA novamente.';
    if (typeof detail === 'string' && detail !== 'Not Found') return `${failed} ${detail}`;
    if (error.status === 403) return `${failed} Verifique o acesso do usuário à unidade.`;
    if (error.status === 404 || error.status === 200) return `${failed} Verifique se a rota /planejamento está publicada na API do CORUJA.`;
    if (error.status === 422) {
      const fields = Array.isArray(detail) ? [...new Set(detail.flatMap(issue => {
        if (!Array.isArray(issue?.loc)) return [];
        const field = issue.loc.slice(1).join('.');
        return field ? [field] : [];
      }))] : [];
      return fields.length
        ? `${failed} Campos rejeitados pela API (HTTP 422): ${fields.join(', ')}.`
        : `${failed} A API rejeitou os dados da requisição (HTTP 422).`;
    }
    return `${failed} A API do Planejamento respondeu com erro HTTP ${error.status}.`;
  }
}
