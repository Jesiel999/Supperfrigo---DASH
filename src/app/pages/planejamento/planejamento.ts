import { CommonModule } from '@angular/common';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { environment } from '../../../environments/environment';

interface Scope { escopo_id: number; pai_escopo_id: number | null; tipo: string; nome: string; pode_editar: boolean; responsaveis: string[]; }
interface Plan { capa?: string; planejamento_id: number; ano: number; titulo: string; status: string; escopo_id: number; escopo_nome: string; objetivos: number; objetivos_proprios: number; soma_propria: number; progresso_pct: number; }
interface Goal { objetivo_id: number; nome: string; descricao: string | null; progresso_pct: number; status: string; kpis: Kpi[]; acoes: Action[]; }
interface Kpi { kpi_id: number; nome: string; unidade: string; valor_meta: number; valor_atual: number | null; progresso_pct: number; origem_progresso: string; }
interface TargetQuarter { trimestre: number; valor_meta: number; valor_realizado: number | null; progresso_pct: number; progresso_objetivos_pct: number; }
interface Target { meta_id: number; nome: string; tipo: string; unidade: string; valor_anual: number; trimestres: TargetQuarter[]; }
interface Assessment { retrospectiva_id?: number; swot_id?: number; tipo?: string; quadrante?: string; descricao: string; categoria?: string; impacto?: number; indicador?: string; valor?: number; unidade?: string; }
interface Task { tarefa_id: number; nome: string; status: string; progresso_pct: number; vencimento: string | null; }
interface Action { por_que:string; onde:string; quando_inicio:string; responsavel_texto:string; como:string; kpi_id: number | null; acao_id: number; o_que: string; status: string; progresso_pct: number; quando_fim: string; custo_previsto: number; custo_realizado: number; despesa_prevista: number; despesa_realizada: number; tarefas: Task[]; }
type PlanDetail = Omit<Plan, 'objetivos'> & { metas: Target[]; objetivos: Goal[]; swot: Assessment[]; retrospectiva: Assessment[]; data_referencia: string };
type ProgressGroup = 'empresa' | 'filial' | 'responsavel';
type ProgressRow = { label: string; objetivos: number; progresso: number };

@Component({
  selector: 'app-planejamento-anual',
  standalone: true,
  imports: [CommonModule, FormsModule, CdkDrag, CdkDragHandle, CdkDropList, CdkDropListGroup],
  templateUrl: './planejamento.html',
  styleUrl: './planejamento.scss',
})
export class PlanejamentoAnualComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly base = `${environment.apiUrl}/api/planejamento`;
  readonly tabs = ['Retrospectiva', 'SWOT', 'Objetivos', '5W2H', 'Kanban'];
  screen = 'Objetivos';
  scopeFilter: number | null = null;
  responsibleFilter = '';
  progressGroup: ProgressGroup = 'empresa';

  scopePath(s: Scope): string {
    const parent = this.scopes.find(p => p.escopo_id === s.pai_escopo_id);
    return parent ? this.scopePath(parent) + ' / ' + s.nome : s.nome;
  }
  get editableScopes(): Scope[] { return this.orderedScopes.filter(s => s.pode_editar); }
  get detailScope(): Scope | undefined { return this.scopes.find(s => s.escopo_id === this.detail?.escopo_id); }
  get editableDetail(): boolean { return !!this.detailScope?.pode_editar; }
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
  get progressRows(): ProgressRow[] {
    const totals = new Map<string, { count: number; sum: number }>();
    const yearPlans = this.yearPlans;
    const scopes = new Map(this.scopes.map(scope => [scope.escopo_id, scope]));
    for (const scope of this.matchedScopes()) {
      const company = scope.tipo === 'empresa' ? scope : scopes.get(scope.pai_escopo_id ?? 0);
      let names: string[] = [];
      if (this.progressGroup === 'empresa' && company?.tipo === 'empresa') {
        names = [company.nome];
      } else if (this.progressGroup === 'filial' && scope.tipo === 'filial') {
        names = [scope.nome];
      } else if (this.progressGroup === 'responsavel' && scope.tipo === 'filial') {
        names = this.responsibles(scope).filter(name => !this.responsibleFilter || name === this.responsibleFilter);
      }
      const plans = yearPlans.filter(plan => plan.escopo_id === scope.escopo_id);
      for (const name of names) {
        const total = totals.get(name) ?? { count: 0, sum: 0 };
        for (const plan of plans) {
          total.count += Number(plan.objetivos_proprios);
          total.sum += Number(plan.soma_propria);
        }
        totals.set(name, total);
      }
    }
    return Array.from(totals, ([label, { count, sum }]) =>
      ({ label, objetivos: count, progresso: count ? sum / count : 0 }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }
  private responsibles(scope: Scope): string[] {
    return scope.responsaveis.length ? scope.responsaveis : ['A definir'];
  }
  private matchedScopes(filterResponsible = true): Scope[] {
    const scopes = new Map(this.scopes.map(scope => [scope.escopo_id, scope]));
    const withinFilter = (scope: Scope): boolean => {
      if (this.scopeFilter === null || scope.escopo_id === this.scopeFilter) return true;
      const parent = scopes.get(scope.pai_escopo_id ?? 0);
      return parent ? withinFilter(parent) : false;
    };
    return this.scopes.filter(scope => withinFilter(scope) && (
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
  quarterDrafts: Record<number, { trimestre: number; progresso_pct: number; descricao_entrega: string }> = {};
  targetDraft = { nome: '', tipo: 'receita', unidade: 'R$', valor_anual: 0, trimestres: [0, 0, 0, 0] };
  retroDraft = { tipo: 'falha', descricao: '' };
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
    this.http.patch(`${this.base}/v1/actions/${action.acao_id}/extension`, {
      prazo_anterior: action.quando_fim, novo_prazo: newDue, motivo: reason.trim(),
    }).subscribe({
      next: () => {
        this.pendingMoves.delete(action.acao_id);
        if (this.detail?.planejamento_id !== planId) return;
        this.boardYear = Number(newDue.slice(0, 4));
        this.boardQuarter = this.quarterOf(newDue);
        this.moveNotice = `Prazo prorrogado para ${this.quarterLabel(newDue)}.`;
        delete this.history[action.acao_id];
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
      .filter(action => action.status === status && Number(action.quando_fim.slice(0, 4)) === this.boardYear
        && this.quarterOf(action.quando_fim) === this.boardQuarter)
      .map(action => ({
        ...action, goalName: goal.nome,
        kpiName: goal.kpis.find(kpi => kpi.kpi_id === action.kpi_id)?.nome ?? 'Sem KPI vinculado'
      })));
  }
  trackCard(_: number, action: Action): number { return action.acao_id; }

  pendingMoves = new Set<number>();
  moveNotice = '';

  dropCard(event: CdkDragDrop<string, string, Action>): void {
    if (event.isPointerOverContainer) this.saveMove(event.item.data, event.container.data);
  }
  moveAction(a: Action, event: Event): void {
    const select = event.target as HTMLSelectElement;
    const status = select.value;
    select.value = a.status;
    this.saveMove(a,status);
  }
  private saveMove(a: Action,status: string): void {
    if (!this.editableDetail || status===a.status || this.pendingMoves.has(a.acao_id)) return;
    this.moveNotice = '';
    const planId = this.detail?.planejamento_id;
    this.pendingMoves.add(a.acao_id);
    this.http.patch(this.base + '/v1/actions/' + a.acao_id + '/status', {status}).subscribe({
      next: () => {
        this.pendingMoves.delete(a.acao_id);
        if (this.detail?.planejamento_id !== planId) return;
        this.moveNotice = 'Situação atualizada: ' + this.columns.find(c=>c.key===status)?.label;
        this.refreshDetail();
      },
      error: e => { this.pendingMoves.delete(a.acao_id); this.moveNotice='Falha ao mover a ação.'; this.handleError(e); }
    });
  }
  readonly quadrants = [
    { key: 'forca', label: 'Forças', origin: 'Fator interno' },
    { key: 'fraqueza', label: 'Fraquezas', origin: 'Fator interno' },
    { key: 'oportunidade', label: 'Oportunidades', origin: 'Fator externo' },
    { key: 'ameaca', label: 'Ameaças', origin: 'Fator externo' }
  ];
  swotItems(key: string): Assessment[] {
    return this.detail?.swot.filter(item => item.quadrante === key) ?? [];
  }
  swotDraft: { quadrante: string; categoria: string; descricao: string; impacto: number | null } = { quadrante: 'forca', categoria: '', descricao: '', impacto: null };
  newPlan: { escopo_id: number | null; ano: number; titulo: string } = { escopo_id: null, ano: new Date().getFullYear(), titulo: '' };

  ngOnInit(): void { this.load(); }
  load(): void {
    this.error = '';
    this.scopeError = '';
    this.loadingScopes = true;
    this.http.get<Scope[]>(`${this.base}/v1/scopes`).pipe(finalize(() => {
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
    this.http.get<Plan[]>(`${this.base}/v1/plans`).pipe(finalize(() => {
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
    this.http.post(this.base+'/v1/goals/'+g.objetivo_id+'/deploy/'+planId,{}).subscribe({
      next:()=>{this.saving=false;this.open({planejamento_id:planId});this.loadPlans();},
      error:e=>{this.saving=false;this.handleError(e);}
    });
  }
  history: Record<number,{autor:string;texto:string;criado_em:string;imagem:string|null}[]> = {};
  loadHistory(a: Action,event?: Event): void {
    if (event && !(event.target as HTMLDetailsElement).open) return;
    this.http.get<typeof this.history[number]>(this.base+'/v1/actions/'+a.acao_id+'/history').subscribe({
      next: rows => this.history[a.acao_id]=rows, error:e=>this.handleError(e)
    });
  }
  async postHistory(a:Action,note:HTMLTextAreaElement,photo:HTMLInputElement): Promise<void> {
    if (this.saving || (!note.value.trim() && !photo.files?.length)) return;
    this.saving=true;
    try {
      let imagem='';
      if (photo.files?.[0]) {
        const blob=await this.prepareImage(photo.files[0]);
        const reader=new FileReader();
        imagem=await new Promise<string>((resolve,reject)=>{
          reader.onload=()=>resolve(String(reader.result).split(',')[1]);
          reader.onerror=()=>reject(new Error('Falha ao ler imagem'));
          reader.readAsDataURL(blob);
        });
      }
      this.http.post(this.base+'/v1/actions/'+a.acao_id+'/history',{texto:note.value,imagem}).subscribe({
        next:()=>{this.saving=false; note.value=''; photo.value=''; this.loadHistory(a);},
        error:e=>{this.saving=false;this.handleError(e);}
      });
    } catch { this.saving=false;this.error='Escolha uma imagem JPG, PNG ou WebP de até 12 MB.'; }
  }
  private async prepareImage(file: File): Promise<Blob> {
      if (file.size > 12_000_000) throw new Error('Escolha uma imagem de até 12 MB.');
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 960 / bitmap.width, 540 / bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.72));
      if (!blob || blob.size > 300000) throw new Error('Escolha uma imagem menor.');
      return blob;
  }
  async uploadCover(event: Event, plan: PlanDetail): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error = '';
    this.saving = true;
    try {
      const blob=await this.prepareImage(file);
      this.http.put(this.base + '/v1/plans/' + plan.planejamento_id + '/cover', blob).subscribe({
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
    this.http.post<Pick<Plan, 'planejamento_id'>>(`${this.base}/v1/plans`, plan).subscribe({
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
  }
  open(plan: Pick<Plan, 'planejamento_id'>): void {
    const request = ++this.detailRequest;
    this.http.get<PlanDetail>(`${this.base}/v1/plans/${plan.planejamento_id}`).subscribe({
      next: detail => {
        if (request !== this.detailRequest) return;
        if (this.detail?.planejamento_id !== detail.planejamento_id) {
          this.showGoal = false;
          this.showTarget = false;
          this.kpiOpenFor = null;
          this.actionOpenFor = null;
          this.moveNotice = '';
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
    this.http.post(`${this.base}/v1/plans/${this.detail.planejamento_id}/goals`, { nome: this.goalName, descricao: this.goalDescription || null }).subscribe({
      next: () => { this.goalName = ''; this.goalDescription = ''; this.showGoal = false; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  createKpi(goal: Goal): void {
    this.saving = true;
    this.http.post(`${this.base}/v1/goals/${goal.objetivo_id}/kpis`, this.kpiDraft).subscribe({
      next: () => { this.kpiDraft = { nome: '', unidade: '', valor_meta: 0, periodicidade: 'mensal', direcao: 'maior_melhor', origem_progresso: 'medicao' }; this.kpiOpenFor = null; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  createTarget(): void {
    if (!this.detail) return;
    this.saving = true;
    this.http.post(`${this.base}/v1/plans/${this.detail.planejamento_id}/targets`, this.targetDraft).subscribe({
      next: () => { this.targetDraft = { nome: '', tipo: 'receita', unidade: 'R$', valor_anual: 0, trimestres: [0, 0, 0, 0] }; this.showTarget = false; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  recordTargetActual(target: Target, quarter: TargetQuarter): void {
    const key = `${target.meta_id}-${quarter.trimestre}`;
    const valor_realizado = this.targetActuals[key];
    if (valor_realizado === undefined) return;
    this.http.patch(`${this.base}/v1/targets/${target.meta_id}/quarters/${quarter.trimestre}`, { valor_realizado }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  recordKpi(kpi: Kpi): void {
    const actual = this.kpiActuals[kpi.kpi_id];
    if (actual === undefined) return;
    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    this.http.post(`${this.base}/v1/kpis/${kpi.kpi_id}/measurements`, { periodo_inicio: iso(start), periodo_fim: iso(today), valor_realizado: actual }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  linkGoalTarget(goal: Goal, target: Target): void {
    this.http.put(`${this.base}/v1/goals/${goal.objetivo_id}/targets/${target.meta_id}`, { peso_contribuicao: 1 }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  recordActionActuals(action: Action): void {
    const cost = this.actionActuals[`${action.acao_id}-cost`];
    const expense = this.actionActuals[`${action.acao_id}-expense`];
    this.http.patch(`${this.base}/v1/actions/${action.acao_id}/actuals`, { custo_realizado: cost, despesa_realizada: expense }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  createRetrospective(): void {
    if (!this.detail) return;
    this.http.post(`${this.base}/v1/plans/${this.detail.planejamento_id}/retrospective`, this.retroDraft).subscribe({ next: () => { this.retroDraft = { tipo: 'falha', descricao: '' }; this.refreshDetail(); }, error: e => this.handleError(e) });
  }

  createSwot(): void {
    if (!this.detail) return;
    this.http.post(`${this.base}/v1/plans/${this.detail.planejamento_id}/swot`, this.swotDraft).subscribe({ next: () => { this.swotDraft = { quadrante: 'forca', categoria: '', descricao: '', impacto: null }; this.refreshDetail(); }, error: e => this.handleError(e) });
  }

  quarterDraft(goalId: number): { trimestre: number; progresso_pct: number; descricao_entrega: string } {
    return this.quarterDrafts[goalId] ?? (this.quarterDrafts[goalId] = { trimestre: 1, progresso_pct: 0, descricao_entrega: '' });
  }

  updateGoalQuarter(goal: Goal): void {
    const draft = this.quarterDrafts[goal.objetivo_id];
    if (!draft) return;
    this.http.put(`${this.base}/v1/goals/${goal.objetivo_id}/quarters/${draft.trimestre}`, draft).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  editActionId:number|null=null;
  editActionDue: string | null = null;
  startAction(g:Goal,a?:Action):void {
    this.actionOpenFor=g.objetivo_id;
    this.editActionId=a?.acao_id ?? null;
    this.editActionDue = a?.quando_fim ?? null;
    this.actionDraft=a ? {...a} : {kpi_id:null,o_que:'',por_que:'',onde:'',quando_inicio:'',quando_fim:'',responsavel_texto:this.detailScope?.responsaveis.join(', ') ?? '',como:'',custo_previsto:0,despesa_prevista:0};
  }
  saveGoal(g:Goal,nome:string,descricao:string):void {
    this.http.put(this.base+'/v1/plans/'+this.detail!.planejamento_id+'/goals/'+g.objetivo_id,{nome,descricao}).subscribe({next:()=>this.refreshDetail(),error:e=>this.handleError(e)});
  }
  saveFactor(item:Assessment,quadrante:string,descricao:string,categoria:string,impacto:string):void {
    this.http.put(this.base+'/v1/plans/'+this.detail!.planejamento_id+'/swot/'+item.swot_id,{quadrante,descricao,categoria,impacto:impacto?Number(impacto):null}).subscribe({next:()=>this.refreshDetail(),error:e=>this.handleError(e)});
  }
  createAction(goal: Goal): void {
    this.saving = true;
    (this.editActionId ? this.http.put(this.base+"/v1/plans/"+this.detail!.planejamento_id+"/actions/"+this.editActionId,this.actionDraft) : this.http.post(this.base+"/v1/goals/"+goal.objetivo_id+"/actions",this.actionDraft)).subscribe({
      next: () => { this.actionDraft = { kpi_id: null, o_que: '', por_que: '', onde: '', quando_inicio: '', quando_fim: '', responsavel_texto: '', como: '', custo_previsto: 0, despesa_prevista: 0 }; this.actionOpenFor = null; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  createActionTask(action: Action): void {
    const nome = this.taskNames[action.acao_id]?.trim(); if (!nome) return;
    this.saving = true;
    this.http.post(`${this.base}/v1/actions/${action.acao_id}/tasks`, { nome }).subscribe({
      next: () => { this.taskNames[action.acao_id] = ''; this.saving = false; this.refreshDetail(); },
      error: e => { this.saving = false; this.handleError(e); },
    });
  }

  toggleTask(task: Task): void {
    const status = task.status === 'concluida' ? 'a_fazer' : 'concluida';
    this.http.patch(`${this.base}/v1/tasks/${task.tarefa_id}`, { status }).subscribe({ next: () => this.refreshDetail(), error: e => this.handleError(e) });
  }

  refreshDetail(): void { if (this.detail) this.open(this.detail); this.loadPlans(); }
  scopeLabel(s: Scope): string { return s.tipo === 'grupo' ? 'Grupo' : s.tipo === 'empresa' ? 'Empresa' : s.tipo === 'corporativo' ? 'Corporativo' : 'Filial'; }
  statusLabel(s: string): string { return ({ rascunho: 'Em elaboração', revisao: 'Em revisão', aprovado: 'Aprovado', encerrado: 'Encerrado', planejado: 'Planejado', ativo: 'Em andamento', em_risco: 'Em risco', concluido: 'Concluído' } as Record<string, string>)[s] ?? s; }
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
    if (error.status === 404 || error.status === 200) return `${failed} Verifique se a rota /api/planejamento está publicada na API do CORUJA.`;
    if (error.status === 422) return 'Confira os campos informados e tente novamente.';
    return `${failed} A API do Planejamento respondeu com erro HTTP ${error.status}.`;
  }
}
