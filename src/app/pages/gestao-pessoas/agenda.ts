import { CommonModule } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../auth/services/auth.service';
import { diaSaoPaulo, erroGp, GP_STYLES, PessoaGp, PessoasApi } from './base';

const tiposRegistro = {
  decisao: 'Decisões', problema_risco: 'Problemas e riscos',
  em_avaliacao: 'Pontos em avaliação', sem_definicao: 'Pontos sem definição',
} as const;
type TipoRegistro = keyof typeof tiposRegistro;
type Resumo = { empresa: string; departamento: string; objetivo: string; pauta: string; contexto: string;
  assuntos: string; observacoes: string; encerramento: string; registros: { tipo: TipoRegistro; descricao: string }[] };
type Compromisso = { id?: number; titulo: string; tipo: 'compromisso' | 'reuniao'; inicio: string; fim: string;
  local: string; descricao: string; compartilhado: boolean; convidados: number[]; responsavel_id?: number; tem_convites?: boolean;
  versao: number; status: 'agendada' | 'realizada' | 'cancelada'; resumo: Resumo | null };
type Acao = { id?: number; titulo: string; prazo: string | null; responsavel_id: number | null; responsavel?: string;
  status: string; justificativa: string };
type Historico = { id: number; registrado_em: string; autor: string; anterior: Acao | null; novo: Acao; justificativa: string };
type Marco = { chave: string; titulo: string; data: string; origem: string };

@Component({
  selector: 'app-agenda-pessoas', imports: [CommonModule, FormsModule],
  template: `
    <main class="page">
      <header class="cabecalho"><div><h1>{{ reunioes ? 'Reuniões BP' : 'Minha agenda' }}</h1>
        <p>{{ reunioes ? 'Pautas, resumos, decisões e histórico das ações.' : email }}</p></div>
        <div class="acoes">
          @if (!reunioes || editaReunioes) { <button class="primario" (click)="nova()">{{ reunioes ? 'Nova reunião' : 'Novo compromisso' }}</button> }
          @if (!reunioes) { <button (click)="exportar()">Baixar .ics</button><button (click)="assinaturaAberta.set(!assinaturaAberta())">Assinar agenda</button> }
        </div>
      </header>
      @if (erro()) { <p class="erro" role="alert">{{ erro() }}</p> }
      @if (aviso()) { <p class="ok" role="status">{{ aviso() }}</p> }
      @if (assinaturaAberta()) {
        <section class="cartao"><h2>Assinatura da agenda</h2>
          <p class="muted">Use o link no seu aplicativo de calendário para acompanhar os compromissos do Coruja.</p>
          @if (link()) { <input aria-label="Link privado da agenda" [value]="link()" readonly (click)="$any($event.target).select()"> }
          <div class="acoes"><button (click)="assinatura()">Gerar novo link privado</button><button (click)="revogar()">Revogar link</button></div>
        </section>
      }
      <section class="cartao" aria-label="Compromissos do mês">
        <div class="linha"><label>Mês <input type="month" [ngModel]="mes" (ngModelChange)="mes = $event; diaSelecionado.set(''); carregar()"></label>
          <label>Pesquisar<input [(ngModel)]="busca" placeholder="Título do compromisso"></label>
          @if (diaSelecionado()) { <button (click)="diaSelecionado.set('')">Ver mês inteiro</button> }
        </div>
        @if (!reunioes && diasMes().length) {
          <div class="calendario" aria-label="Calendário mensal">
            @for (diaSemana of diasSemana; track diaSemana) { <span class="semana">{{ diaSemana }}</span> }
            @for (vazio of inicioSemana(); track $index) { <span></span> }
            @for (dia of diasMes(); track dia) {
              <button type="button" [attr.aria-pressed]="diaSelecionado() === dia" [class.hoje]="dia === hoje"
                [attr.aria-label]="dia + ', ' + quantidadeNoDia(dia) + ' itens'" (click)="diaSelecionado.set(dia)">
                <b>{{ dia.slice(-2) }}</b> @if (quantidadeNoDia(dia)) { <small>{{ quantidadeNoDia(dia) }}</small> }
              </button>
            }
          </div>
        }
        <div class="tabela"><table><thead><tr><th>Início</th><th>Compromisso</th><th>Situação</th><th></th></tr></thead><tbody>
          @for (item of visiveis(); track item.id) {
            <tr><td>{{ item.inicio | date:'dd/MM HH:mm' }}</td><td>{{ item.titulo }}</td><td>{{ item.status }}</td>
              <td><button (click)="abrir(item.id!)">Abrir</button></td></tr>
          } @empty { <tr><td colspan="4">Nenhum compromisso neste recorte.</td></tr> }
        </tbody></table></div>
        @if (!reunioes && marcosVisiveis().length) {
          <div class="divisor"><h3>Prazos e checkpoints</h3>
            @for (marco of marcosVisiveis(); track marco.chave) {
              <p>{{ marco.data | date:'dd/MM' }} · {{ marco.titulo }} <span class="muted">{{ marco.origem }}</span></p>
            }
          </div>
        }
      </section>

      @if (atual; as c) {
        <section class="cartao" id="compromisso">
          <div class="cabecalho"><h2>{{ c.id ? c.titulo : reunioes ? 'Nova reunião' : 'Novo compromisso' }}</h2>
            <div class="acoes">@if (c.responsavel_id === meuId && c.id && c.tem_convites && (c.tipo !== 'reuniao' || editaReunioes)) { <button (click)="enviar(c.id!)">{{ c.status === 'cancelada' || !c.convidados.length ? 'Enviar cancelamento por e-mail' : 'Enviar convites por e-mail' }}</button> }
            @if (c.id && editavel() && c.status !== 'cancelada') { <button (click)="cancelar(c)">Cancelar compromisso</button> }
            <button (click)="fechar()">Fechar</button></div>
          </div>
          <form (ngSubmit)="salvar()" class="formulario">
            <fieldset [disabled]="!editavel() || ocupado()"><div class="grade">
              <label>Título<input name="titulo" [(ngModel)]="c.titulo" maxlength="200" required></label>
              <label>Início<input name="inicio" type="datetime-local" [(ngModel)]="c.inicio" required></label>
              <label>Fim<input name="fim" type="datetime-local" [(ngModel)]="c.fim" required></label>
              <label>Local<input name="local" [(ngModel)]="c.local" maxlength="250"></label>
              <label>Descrição<textarea name="descricao" [(ngModel)]="c.descricao"></textarea></label>
              <label class="check"><input name="compartilhado" type="checkbox" [(ngModel)]="c.compartilhado"> Compromisso de trabalho</label>
            </div>
            @if (c.compartilhado || c.convidados.length) {
              <label>Participantes<select name="convidados" [(ngModel)]="c.convidados" multiple>
                  @for (p of pessoas(); track p.id) { @if (p.id !== meuId) { <option [ngValue]="p.id">{{ p.nome }}</option> } }
              </select></label>
            }
            @if (c.resumo; as r) {
              <div class="divisor"><h3>Identificação da reunião</h3><div class="grade">
                <label>Empresa<input name="empresa" [(ngModel)]="r.empresa"></label>
                <label>Departamento<input name="departamento" [(ngModel)]="r.departamento"></label>
                <label>Objetivo<input name="objetivo" [(ngModel)]="r.objetivo"></label>
              </div></div>
              <div class="divisor"><h3>Resumo da reunião</h3><div class="grade">
                <label>Pauta<textarea name="pauta" [(ngModel)]="r.pauta"></textarea></label>
                <label>Contexto e resumo<textarea name="contexto" [(ngModel)]="r.contexto"></textarea></label>
                <label>Assuntos discutidos<textarea name="assuntos" [(ngModel)]="r.assuntos"></textarea></label>
                <label>Observações<textarea name="observacoes" [(ngModel)]="r.observacoes"></textarea></label>
              </div></div>
              <div class="divisor"><h3>Decisões, problemas e pontos em aberto</h3>
                @for (registro of r.registros; track $index; let i = $index) {
                  <div class="linha"><select [name]="'tipo'+i" [(ngModel)]="registro.tipo" aria-label="Tipo do registro">
                    @for (tipo of tipos | keyvalue; track tipo.key) { <option [value]="tipo.key">{{ tipo.value }}</option> }
                  </select><input [name]="'registro'+i" [(ngModel)]="registro.descricao" aria-label="Descrição do registro" required>
                  <button type="button" (click)="r.registros.splice(i, 1)">Remover</button></div>
                }
                <button type="button" (click)="r.registros.push({tipo:'decisao',descricao:''})">Adicionar registro</button>
              </div>
              <div class="divisor"><h3>Encerramento</h3>
                <label>Registro de encerramento<textarea name="encerramento" [(ngModel)]="r.encerramento"></textarea></label>
                <label class="check"><input type="checkbox" [ngModel]="c.status === 'realizada'" name="realizada"
                  (ngModelChange)="c.status = $event ? 'realizada' : 'agendada'"> Reunião realizada</label>
              </div>
            }
            </fieldset>
            @if (editavel()) { <button class="primario" [disabled]="ocupado()">Salvar {{ reunioes || c.tipo === 'reuniao' ? 'reunião' : 'compromisso' }}</button> }
          </form>
        </section>
        @if (c.id && c.tipo === 'reuniao') {
          <section class="cartao"><h2>Ações e acompanhamentos</h2>
            @if (editavel()) {
              <form (ngSubmit)="salvarAcao(c.id!)" class="grade">
                <label>Ação<input name="acao" [(ngModel)]="acao.titulo" required></label>
                <label>Responsável<select name="responsavel" [(ngModel)]="acao.responsavel_id" required>
                  <option [ngValue]="null">Selecione</option>
                  @for (p of responsaveis(c); track p.id) { <option [ngValue]="p.id">{{ p.nome }}</option> }
                </select></label>
                <label>Prazo<input type="date" name="prazo" [(ngModel)]="acao.prazo"></label>
                <label>Status<select name="statusAcao" [(ngModel)]="acao.status">
                  @for (status of statusAcoes; track status) { <option [value]="status">{{ status }}</option> }
                </select></label>
                <label>Justificativa<textarea name="justificativa" [(ngModel)]="acao.justificativa"></textarea></label>
                <div class="acoes"><button class="primario" [disabled]="ocupado()">{{ acao.id ? 'Salvar andamento' : 'Criar ação' }}</button>
                @if (acao.id) { <button type="button" (click)="acao = novaAcao()">Cancelar edição</button> }</div>
              </form>
            }
            <div class="tabela"><table><thead><tr><th>Ação</th><th>Responsável</th><th>Prazo</th><th>Situação</th><th></th></tr></thead><tbody>
              @for (a of acoes(); track a.id) { <tr><td>{{ a.titulo }}</td><td>{{ a.responsavel }}</td><td>{{ a.prazo || 'Sem prazo' }}</td><td>{{ a.status }}</td>
                <td><button (click)="abrirHistorico(a)">Histórico</button> @if (editavel()) { <button (click)="editarAcao(a)">Atualizar</button> }</td></tr> }
            </tbody></table></div>
            @if (tituloHistorico()) { <h3>Histórico · {{ tituloHistorico() }}</h3>
              @for (evento of historico(); track evento.id) {
                <p class="detalhe">{{ evento.registrado_em | date:'dd/MM HH:mm' }} · {{ evento.autor }} · {{ evento.anterior?.status || 'criação' }} → {{ evento.novo.status }} {{ evento.justificativa }}</p>
              } @empty { <p class="muted">Sem registros de acompanhamento.</p> }
            }
          </section>
        }
      }
    </main>
  `,
  styles: [GP_STYLES, `
    .calendario{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}.semana{font-size:12px;text-align:center;color:var(--muted)}
    .calendario button{min-height:38px;display:flex;align-items:center;justify-content:space-between;gap:3px;padding:5px}
    .calendario button[aria-pressed=true],.hoje{border-color:var(--accent)}.calendario small{color:var(--accent)}
    fieldset{border:0;margin:0;padding:0;min-width:0;display:grid;gap:14px}.formulario{display:grid;gap:14px}
    select[multiple]{min-height:92px}
  `],
})
export class AgendaPessoasComponent {
  private readonly api = inject(PessoasApi);
  private readonly auth = inject(AuthService);
  readonly reunioes = inject(ActivatedRoute).snapshot.data['modo'] === 'reuniao';
  readonly editaReunioes = this.auth.temPermissao('gp_reunioes', 'editar');
  readonly meuId = this.auth.usuario()?.id;
  readonly email = this.auth.usuario()?.email;
  readonly hoje = diaSaoPaulo();
  readonly diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  readonly tipos = tiposRegistro;
  readonly statusAcoes = ['nao_iniciada', 'em_andamento', 'bloqueada', 'concluida', 'cancelada'];
  readonly pessoas = signal<PessoaGp[]>([]);
  readonly itens = signal<Compromisso[]>([]);
  readonly marcos = signal<Marco[]>([]);
  readonly acoes = signal<Acao[]>([]);
  readonly historico = signal<Historico[]>([]);
  readonly tituloHistorico = signal('');
  readonly diaSelecionado = signal('');
  readonly assinaturaAberta = signal(false);
  readonly link = signal('');
  readonly erro = signal('');
  readonly aviso = signal('');
  readonly ocupado = signal(false);
  mes = this.hoje.slice(0, 7);
  busca = '';
  atual: Compromisso | null = null;
  acao = this.novaAcao();

  constructor() {
    this.carregar();
    this.api.get<PessoaGp[]>('/usuarios').subscribe({ next: p => this.pessoas.set(p), error: e => this.erro.set(erroGp(e)) });
  }

  diasMes(): string[] {
    if (!/^\d{4}-\d{2}$/.test(this.mes)) return [];
    const [ano, mes] = this.mes.split('-').map(Number);
    return Array.from({ length: new Date(Date.UTC(ano, mes, 0)).getUTCDate() }, (_, i) => `${this.mes}-${String(i + 1).padStart(2, '0')}`);
  }
  inicioSemana() { return Array.from({ length: new Date(`${this.mes}-01T00:00:00Z`).getUTCDay() }); }
  noDia(dia: string) { return this.itens().filter(i => i.inicio.slice(0, 10) <= dia && i.fim.slice(0, 10) >= dia && i.status !== 'cancelada'); }
  quantidadeNoDia(dia: string) { return this.noDia(dia).length + this.marcos().filter(m => m.data === dia).length; }
  marcosVisiveis() { return this.marcos().filter(m => !this.diaSelecionado() || m.data === this.diaSelecionado()); }
  visiveis() {
    const base = this.diaSelecionado() ? this.noDia(this.diaSelecionado()) : this.itens();
    return base.filter(i => i.titulo.toLocaleLowerCase().includes(this.busca.trim().toLocaleLowerCase()));
  }
  carregar() {
    const dias = this.diasMes();
    if (!dias.length) return;
    const params: Record<string, string> = { de: dias[0], ate: dias.at(-1)! };
    if (this.reunioes) params['tipo'] = 'reuniao';
    this.api.get<Compromisso[]>('/agenda', params).subscribe({ next: itens => this.itens.set(itens), error: e => this.erro.set(erroGp(e)) });
    if (!this.reunioes) this.api.get<Marco[]>('/agenda/marcos', params).subscribe({ next: itens => this.marcos.set(itens), error: e => this.erro.set(erroGp(e)) });
  }
  nova() {
    const d = this.diaSelecionado() || (this.hoje.startsWith(this.mes) ? this.hoje : this.diasMes()[0]) || this.hoje;
    this.fechar();
    this.atual = { titulo: '', tipo: this.reunioes ? 'reuniao' : 'compromisso', inicio: d + 'T08:00', fim: d + 'T09:00',
      local: '', descricao: '', convidados: [], compartilhado: this.reunioes, versao: 0, status: 'agendada',
      resumo: this.reunioes ? { empresa: '', departamento: '', objetivo: '', pauta: '', contexto: '', assuntos: '', observacoes: '', encerramento: '', registros: [] } : null };
  }
  fechar() { this.atual = null; this.acoes.set([]); this.historico.set([]); this.tituloHistorico.set(''); this.acao = this.novaAcao(); this.erro.set(''); this.aviso.set(''); }
  editavel() {
    return !!this.atual && (this.atual.tipo !== 'reuniao' || this.editaReunioes)
      && (!this.atual.id || this.atual.responsavel_id === this.meuId) && this.atual.status !== 'cancelada';
  }
  abrir(id: number) {
    this.fechar();
    this.api.get<Compromisso>(`/agenda/${id}`).subscribe({
      next: item => { this.atual = { ...item, inicio: item.inicio.slice(0, 16), fim: item.fim.slice(0, 16), compartilhado: !!item.compartilhado }; if (item.tipo === 'reuniao') this.carregarAcoes(id); },
      error: e => this.erro.set(erroGp(e)),
    });
  }
  salvar(item = this.atual) {
    if (!item || this.ocupado() || !item.titulo.trim()) return;
    this.ocupado.set(true); this.erro.set(''); this.aviso.set('');
    const payload = { ...item, convidados: item.compartilhado ? item.convidados : [] };
    const op = item.id ? this.api.put<Compromisso>(`/agenda/${item.id}`, payload) : this.api.post<Compromisso>('/agenda', payload);
    op.subscribe({ next: salvo => { this.ocupado.set(false); this.atual = { ...salvo, inicio: salvo.inicio.slice(0, 16), fim: salvo.fim.slice(0, 16), compartilhado: !!salvo.compartilhado }; this.aviso.set('Compromisso salvo.'); this.carregar(); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); } });
  }
  cancelar(item: Compromisso) { if (window.confirm('Cancelar este compromisso?')) this.salvar({ ...item, status: 'cancelada' }); }
  enviar(id: number) {
    this.erro.set(''); this.aviso.set('');
    this.api.post<{ enviados: number; falhas: number; caixa_local: boolean }>(`/agenda/${id}/convites`).subscribe({
      next: r => this.aviso.set(`${r.enviados} convite(s) ${r.caixa_local ? 'na caixa de teste' : 'aceitos pelo SMTP'}; ${r.falhas} com falha.`), error: e => this.erro.set(erroGp(e)),
    });
  }
  exportar() {
    this.api.arquivo('/agenda/exportar.ics').subscribe({ next: blob => {
      const url = URL.createObjectURL(blob); const a = document.createElement('a');
      a.href = url; a.download = 'agenda-coruja.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 3000);
    }, error: e => this.erro.set(erroGp(e)) });
  }
  assinatura() {
    this.api.post<{ url: string }>('/agenda/assinatura').subscribe({ next: r => this.link.set(new URL(r.url, location.origin).href), error: e => this.erro.set(erroGp(e)) });
  }
  revogar() { this.api.delete('/agenda/assinatura').subscribe({ next: () => { this.link.set(''); this.aviso.set('Link revogado.'); }, error: e => this.erro.set(erroGp(e)) }); }

  novaAcao(): Acao { return { titulo: '', prazo: null, responsavel_id: this.meuId ?? null, status: 'nao_iniciada', justificativa: '' }; }
  editarAcao(item: Acao) { this.acao = { ...item, justificativa: '' }; }
  responsaveis(c: Compromisso) { return this.pessoas().filter(p => p.id === c.responsavel_id || c.convidados.includes(p.id)); }
  carregarAcoes(chave: number) { this.api.get<Acao[]>(`/agenda/${chave}/acoes`).subscribe({ next: r => this.acoes.set(r), error: e => this.erro.set(erroGp(e)) }); }
  salvarAcao(chave: number) {
    if (this.ocupado() || !this.acao.titulo || !this.acao.responsavel_id) return;
    const dados = { ...this.acao, prazo: this.acao.prazo || null };
    this.ocupado.set(true); this.erro.set('');
    const rota = `/agenda/${chave}/acoes`;
    const op = dados.id ? this.api.put(`${rota}/${dados.id}`, dados) : this.api.post(rota, dados);
    op.subscribe({ next: () => { this.ocupado.set(false); this.acao = this.novaAcao(); this.carregarAcoes(chave); },
      error: e => { this.ocupado.set(false); this.erro.set(erroGp(e)); } });
  }
  abrirHistorico(acao: Acao) {
    this.tituloHistorico.set(acao.titulo);
    this.api.get<Historico[]>(`/acoes/${acao.id}/historico`).subscribe({ next: r => this.historico.set(r), error: e => this.erro.set(erroGp(e)) });
  }
}
