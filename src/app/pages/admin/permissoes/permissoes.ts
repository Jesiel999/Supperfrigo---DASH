import { Component, signal, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Perfil, Permissao, CreatePerfilRequest, TenantPerfil, UpdatePerfilRequest } from '../../../shared/models/admin/usuario.models';
import { PermissoesService } from '../../../shared/services/permissoes.service';

interface NovoPerfilForm {
  nome: string;
  descricao: string;
  cor: string;
}

const CORES_DISPONIVEIS = [
  '#a78bfa', '#38bdf8', '#34d399', '#fb923c',
  '#f43f5e', '#facc15', '#818cf8', '#2dd4bf',
];

@Component({
  selector: 'app-admin-permissoes',
  imports: [FormsModule, CommonModule],
  template: `
    <div class="page">
      <div class="page-header">
        <div>
          <h1 class="page-title">Perfis & <span>Permissões</span></h1>
          <p class="page-sub">Gerencie o que cada perfil pode visualizar e fazer</p>
        </div>
        <button class="btn-primary" (click)="abrirModalNovoPerfil()">+ Novo Perfil</button>
      </div>

      @if (carregando()) {
        <div class="loading-message">Carregando perfis...</div>
      }

      @if (erroGeral()) {
        <div class="alert-erro">⚠️ {{ erroGeral() }}</div>
      }

      <div class="perfil-tabs">
        @for (p of perfis(); track p.id) {
          <div class="perfil-tab" [class.active]="perfilSelecionado()?.id === p.id"
               (click)="selecionarPerfil(p)">
            <div class="ptab-dot" [style.background]="p.cor"></div>
            <div>
              <div class="ptab-nome">{{ p.nome }}</div>
              <div class="ptab-users">{{ p.total_usuarios }} usuário{{ p.total_usuarios !== 1 ? 's' : '' }}</div>
              @if (p.tenants?.length) {
                <div class="ptab-users">{{ nomesTenants(p.tenants) }}</div>
              }
            </div>
            @if (!isPerfilProtegido(p.id)) {
              <button class="ptab-del" title="Excluir perfil" (click)="$event.stopPropagation(); excluirPerfil(p.id)">✕</button>
            }
          </div>
        }
      </div>

      @if (perfilSelecionado()) {
        <div class="card perfil-info-card">
          <div class="perfil-info-row">
            <div class="perfil-color-picker">
              <div class="color-preview" [style.background]="perfilSelecionado()!.cor"></div>
            </div>
            <div class="perfil-fields">
              <input class="inp" type="text" [(ngModel)]="perfilSelecionado()!.nome"
                     [disabled]="isPerfilProtegido(perfilSelecionado()!.id)"
                     placeholder="Nome do perfil"/>
              <input class="inp" type="text" [(ngModel)]="perfilSelecionado()!.descricao"
                     [disabled]="isPerfilProtegido(perfilSelecionado()!.id)"
                     placeholder="Descrição do perfil"/>
            </div>
            @if (!isPerfilProtegido(perfilSelecionado()!.id)) {
              <button class="btn-save-perfil" (click)="salvarPerfil()" [disabled]="salvando()">
                @if (salvando()) { <span class="spin"></span> }
                @else { 💾 Salvar perfil }
              </button>
            } @else {
              <div class="admin-lock">🔒 Perfil protegido</div>
            }
          </div>
          @if (podeDisponibilizar()) {
            <label class="abrangencia-perfil">
              <input type="checkbox" [ngModel]="disponibilizarTodos()"
                     (ngModelChange)="disponibilizarTodos.set($event)" [disabled]="salvando()"/>
              Disponibilizar também nos demais tenants que administro
            </label>
          }
        </div>

        <!-- Matriz de permissões -->
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Matriz de Permissões</h2>
            @if (!isPerfilProtegido(perfilSelecionado()!.id)) {
              <div class="bulk-actions">
                <button class="btn-bulk success" (click)="marcarTodos(true)">✓ Selecionar todos</button>
                <button class="btn-bulk danger"  (click)="marcarTodos(false)">✕ Remover todos</button>
              </div>
            }
          </div>

          <!-- Column headers -->
          <div class="matrix-header">
            <div class="mh-recurso">Recurso</div>
            <div class="mh-acao">👁 Visualizar</div>
            <div class="mh-acao">➕ Criar</div>
            <div class="mh-acao">✏️ Editar</div>
            <div class="mh-acao">🗑️ Excluir</div>
          </div>

          @for (cat of categorias(); track cat) {
            <div class="cat-group">
              <div class="cat-header">
                <span class="cat-label">{{ cat }}</span>
                @if (!isPerfilProtegido(perfilSelecionado()!.id)) {
                  <button class="cat-sel-all" (click)="marcarCategoria(cat, true)">tudo</button>
                  <button class="cat-sel-none" (click)="marcarCategoria(cat, false)">nenhum</button>
                }
              </div>
              @for (perm of getPermsByCategoria(cat); track perm.recurso) {
                <div class="matrix-row" [class.locked]="isPerfilProtegido(perfilSelecionado()!.id)">
                  <div class="mr-label">{{ perm.label }}
                    @if (perm.recurso === 'estoque_notas') {
                      <label class="exportar-fiscal">
                        <input type="checkbox" [(ngModel)]="perm.exportar"
                               [disabled]="isPerfilProtegido(perfilSelecionado()!.id) || !perm.visualizar"/>
                        Exportar CSV fiscal
                      </label>
                    }
                  </div>
                  <div class="mr-check">
                    <label class="ck" [class.checked]="perm.visualizar">
                      <input type="checkbox" [(ngModel)]="perm.visualizar"
                             [disabled]="isPerfilProtegido(perfilSelecionado()!.id)"
                             (change)="onPermChange(perm)"/>
                      <span class="ck-box"></span>
                    </label>
                  </div>
                  @if (perm.recurso !== 'estoque_notas') {
                  <div class="mr-check">
                    <label class="ck" [class.checked]="perm.criar">
                      <input type="checkbox" [(ngModel)]="perm.criar"
                             [disabled]="isPerfilProtegido(perfilSelecionado()!.id) || !perm.visualizar"/>
                      <span class="ck-box"></span>
                    </label>
                  </div>
                  <div class="mr-check">
                    <label class="ck" [class.checked]="perm.editar">
                      <input type="checkbox" [(ngModel)]="perm.editar"
                             [disabled]="isPerfilProtegido(perfilSelecionado()!.id) || !perm.visualizar"/>
                      <span class="ck-box"></span>
                    </label>
                  </div>
                  <div class="mr-check">
                    <label class="ck" [class.checked]="perm.excluir">
                      <input type="checkbox" [(ngModel)]="perm.excluir"
                             [disabled]="isPerfilProtegido(perfilSelecionado()!.id) || !perm.visualizar"/>
                      <span class="ck-box"></span>
                    </label>
                  </div>
                  }
                </div>
              }
            </div>
          }
        </div>
      }
    </div>

    <!-- ───── MODAL NOVO PERFIL ───── -->
    @if (modalNovoPerfilAberto()) {
      <div class="modal-overlay" (click)="fecharModalNovoPerfil()">
        <div class="modal" style="max-width:440px" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">+ Novo Perfil</h2>
            <button class="modal-close" (click)="fecharModalNovoPerfil()">✕</button>
          </div>

          <div class="modal-body">
            <div class="field" style="margin-bottom:14px">
              <label class="lbl">Nome do perfil *</label>
              <input class="inp" type="text" [(ngModel)]="novoPerfilForm.nome" placeholder="Ex.: Cobrança Externa"/>
            </div>
            <div class="field" style="margin-bottom:14px">
              <label class="lbl">Descrição</label>
              <input class="inp" type="text" [(ngModel)]="novoPerfilForm.descricao" placeholder="Ex.: Equipe terceirizada de cobrança"/>
            </div>
            <div class="field">
              <label class="lbl">Cor</label>
              <div class="cor-opts">
                @for (c of coresDisponiveis; track c) {
                  <div class="cor-opt" [style.background]="c"
                       [class.selected]="novoPerfilForm.cor === c"
                       (click)="novoPerfilForm.cor = c"></div>
                }
              </div>
            </div>

            @if (erroNovoPerfil()) {
              <div class="alert-err">⚠️ {{ erroNovoPerfil() }}</div>
            }

            @if (tenantsAdministraveis().length) {
              <p class="muted abrangencia-perfil">Disponível em {{ nomesTenants(tenantsAdministraveis()) }}.</p>
            }
            <p class="muted">Depois de criar o perfil, configure as ações na Matriz de Permissões.</p>
          </div>

          <div class="modal-footer">
            <button class="btn-cancel" (click)="fecharModalNovoPerfil()">Cancelar</button>
            <button class="btn-save" (click)="salvarNovoPerfil()" [disabled]="criandoPerfil()">
              @if (criandoPerfil()) { <span class="spin"></span> Criando… }
              @else { Criar perfil }
            </button>
          </div>
        </div>
      </div>
    }

    @if (toast()) {
      <div class="toast" [class]="'toast-' + toastType()">{{ toast() }}</div>
    }
  `,
  styles: [`
    .page{display:flex;flex-direction:column;gap:20px}
    .page-header{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px}
    .page-sub{color:var(--muted);font-size:13px;margin-top:4px}
    .btn-primary{background:linear-gradient(135deg,#a78bfa,#38bdf8);border:none;border-radius:8px;color:white;font-size:12.5px;font-weight:600;font-family:'Outfit',sans-serif;padding:9px 18px;cursor:pointer}

    .loading-message{background:rgba(56,189,248,.1);border:1px solid rgba(56,189,248,.3);color:#38bdf8;padding:12px 16px;border-radius:8px;font-size:13px}
    .alert-erro{background:rgba(244,63,94,.1);border:1px solid rgba(244,63,94,.3);color:#f43f5e;padding:12px 16px;border-radius:8px;font-size:13px}

    /* Perfil tabs */
    .perfil-tabs{display:flex;gap:10px;flex-wrap:wrap}
    .perfil-tab{display:flex;align-items:center;gap:10px;padding:12px 16px;border-radius:12px;border:1px solid var(--border);background:var(--card);cursor:pointer;transition:all .2s;min-width:160px;position:relative}
    .perfil-tab:hover{border-color:rgba(167,139,250,.3)}
    .perfil-tab.active{border-color:rgba(167,139,250,.4);background:rgba(167,139,250,.08)}
    .ptab-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}
    .ptab-nome{font-size:13px;font-weight:600}
    .ptab-users{font-size:11px;color:var(--muted);margin-top:1px}
    .ptab-del{position:absolute;top:6px;right:6px;background:none;border:none;color:var(--muted);cursor:pointer;font-size:11px;line-height:1;padding:2px;opacity:0;transition:opacity .2s}
    .perfil-tab:hover .ptab-del{opacity:1}

    /* Card */
    .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px}
    .card-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:16px}

    .abrangencia-perfil{display:flex;align-items:center;gap:8px;margin-top:12px;font-size:12px}

    /* Perfil info */
    .perfil-info-card{padding:16px 20px}
    .perfil-info-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
    .color-preview{width:36px;height:36px;border-radius:50%;flex-shrink:0;border:2px solid rgba(255,255,255,.15)}
    .perfil-fields{display:flex;gap:10px;flex:1;flex-wrap:wrap}
    .inp{background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:13px;font-family:'Outfit',sans-serif;padding:7px 12px;outline:none;flex:1;min-width:140px}
    .inp:focus{border-color:rgba(167,139,250,.4)}
    .inp:disabled{opacity:.5}
    .btn-save-perfil{background:linear-gradient(135deg,#34d399,#38bdf8);border:none;border-radius:8px;color:#0b0f1a;font-size:12px;font-weight:700;font-family:'Outfit',sans-serif;padding:8px 16px;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:6px}
    .admin-lock{background:rgba(100,116,139,.1);border:1px solid var(--border);border-radius:8px;color:var(--muted);font-size:12px;padding:7px 14px}

    /* Bulk actions */
    .bulk-actions{display:flex;gap:8px}
    .btn-bulk{font-size:11.5px;font-weight:600;padding:5px 12px;border-radius:6px;cursor:pointer;font-family:'Outfit',sans-serif;border:1px solid}
    .btn-bulk.success{background:rgba(52,211,153,.1);border-color:rgba(52,211,153,.3);color:#34d399}
    .btn-bulk.danger{background:rgba(244,63,94,.1);border-color:rgba(244,63,94,.3);color:#f43f5e}

    /* Matrix */
    .matrix-header{display:grid;grid-template-columns:1fr 100px 100px 100px 100px;gap:0;padding:8px 12px;border-bottom:1px solid var(--border);margin-bottom:8px}
    @media(max-width:700px){
      .matrix-header{grid-template-columns:1fr 60px 60px 60px 60px}
      .mh-acao{font-size:9px}
    }
    .mh-recurso{font-size:10.5px;font-weight:600;letter-spacing:.5px;text-transform:uppercase;color:var(--muted)}
    .mh-acao{font-size:10.5px;font-weight:600;text-transform:uppercase;color:var(--muted);text-align:center}

    .cat-group{margin-bottom:16px}
    .cat-header{display:flex;align-items:center;gap:8px;padding:6px 12px;margin-bottom:4px}
    .cat-label{font-size:11px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--muted)}
    .cat-sel-all,.cat-sel-none{font-size:10px;padding:2px 8px;border-radius:4px;cursor:pointer;border:none;font-family:'Outfit',sans-serif}
    .cat-sel-all{background:rgba(52,211,153,.1);color:#34d399}
    .cat-sel-none{background:rgba(244,63,94,.08);color:var(--muted)}

    .matrix-row{display:grid;grid-template-columns:1fr 100px 100px 100px 100px;align-items:center;padding:8px 12px;border-radius:8px;transition:background .15s}
    @media(max-width:700px){.matrix-row{grid-template-columns:1fr 60px 60px 60px 60px}}
    .matrix-row:hover{background:rgba(255,255,255,.03)}
    .matrix-row.locked .ck-box{opacity:.4}
    .mr-label{font-size:13px;color:var(--text)}
    .exportar-fiscal{display:flex;align-items:center;gap:7px;margin-top:6px;font-size:12px;cursor:pointer}
    .mr-check{display:flex;justify-content:center;align-items:center}

    /* Custom checkbox */
    .ck{display:flex;align-items:center;justify-content:center;cursor:pointer;position:relative}
    .ck input{position:absolute;opacity:0;width:0;height:0}
    .ck-box{width:18px;height:18px;border-radius:5px;border:1.5px solid var(--border);background:rgba(255,255,255,.05);display:flex;align-items:center;justify-content:center;transition:all .18s;position:relative}
    .ck.checked .ck-box{background:#a78bfa;border-color:#a78bfa}
    .ck.checked .ck-box::after{content:'✓';color:white;font-size:11px;font-weight:700;line-height:1}
    .ck:hover .ck-box{border-color:rgba(167,139,250,.5)}

    /* Modal */
    .modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:500;display:flex;align-items:center;justify-content:center;padding:16px}
    .modal{background:var(--surface);border:1px solid var(--border);border-radius:16px;width:100%;max-height:90vh;overflow-y:auto;box-shadow:0 24px 80px rgba(0,0,0,.6)}
    .modal-header{display:flex;align-items:center;justify-content:space-between;padding:20px 24px;border-bottom:1px solid var(--border)}
    .modal-close{background:none;border:none;color:var(--muted);font-size:18px;cursor:pointer;padding:0}
    .modal-body{padding:20px 24px;display:flex;flex-direction:column;gap:0}
    .modal-footer{padding:16px 24px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px}
    .field{display:flex;flex-direction:column;gap:6px}
    .lbl{font-size:12px;font-weight:600;color:var(--muted);letter-spacing:.3px}

    .cor-opts{display:flex;gap:8px;flex-wrap:wrap}
    .cor-opt{width:26px;height:26px;border-radius:50%;cursor:pointer;border:2px solid transparent;transition:transform .15s}
    .cor-opt:hover{transform:scale(1.1)}
    .cor-opt.selected{border-color:var(--text);transform:scale(1.15)}

    .alert-err{margin-top:14px;background:rgba(244,63,94,.1);border:1px solid rgba(244,63,94,.25);color:#f43f5e;font-size:12.5px;padding:10px 14px;border-radius:8px}

    .btn-cancel{background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:8px;color:var(--muted);font-size:13px;font-family:'Outfit',sans-serif;padding:8px 18px;cursor:pointer}
    .btn-save{background:linear-gradient(135deg,#a78bfa,#38bdf8);border:none;border-radius:8px;color:white;font-size:13px;font-weight:600;font-family:'Outfit',sans-serif;padding:8px 20px;cursor:pointer;display:flex;align-items:center;gap:8px;transition:opacity .2s}
    .btn-save:disabled{opacity:.5;cursor:not-allowed}

    .spin{width:14px;height:14px;border:2px solid rgba(255,255,255,.3);border-top-color:white;border-radius:50%;animation:spin .7s linear infinite;display:inline-block}
    @keyframes spin{to{transform:rotate(360deg)}}

    .muted{color:var(--muted)}

    .toast{position:fixed;bottom:24px;right:24px;padding:12px 20px;border-radius:10px;font-size:13px;font-weight:500;z-index:9999;animation:slideIn .3s ease;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    @keyframes slideIn{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}
    .toast-success{background:#14532d;border:1px solid #34d399;color:#34d399}
    .toast-error{background:#450a0a;border:1px solid #f43f5e;color:#f43f5e}
  `],
})
export class AdminPermissoesComponent implements OnInit {
  protected readonly permissoesService = inject(PermissoesService);

  readonly perfis = signal<Perfil[]>([]);
  readonly tenantsAdministraveis = signal<TenantPerfil[]>([]);
  readonly disponibilizarTodos = signal(false);
  readonly podeDisponibilizar = computed(() => {
    const perfil = this.perfilSelecionado();
    return !!perfil && !perfil.is_admin && perfil.editavel !== false
      && this.tenantsAdministraveis().length > (perfil.tenants?.length ?? 0);
  });
  readonly categorias = signal<string[]>([]);
  readonly perfilSelecionado = signal<Perfil | null>(null);
  readonly carregando = signal(false);
  readonly erroGeral = signal('');
  readonly salvando = signal(false);
  readonly toast     = signal('');
  readonly toastType = signal<'success'|'error'>('success');

  readonly coresDisponiveis = CORES_DISPONIVEIS;
  readonly modalNovoPerfilAberto = signal(false);
  readonly criandoPerfil = signal(false);
  readonly erroNovoPerfil = signal('');
  novoPerfilForm: NovoPerfilForm = this.emptyNovoPerfilForm();

  ngOnInit() {
    this.carregarDados();
  }

  carregarDados() {
    this.carregando.set(true);
    this.erroGeral.set('');

    this.permissoesService.getPerfis(true).subscribe({
      next: (response) => {
        this.perfis.set(response.perfis);
        this.tenantsAdministraveis.set(response.tenants_administraveis ?? []);

        if (response.perfis.length > 0) {
          this.perfilSelecionado.set(response.perfis[0]);
        }

        this.carregando.set(false);
      },
      error: (err) => {
        console.error('Erro ao carregar perfis:', err);
        this.erroGeral.set('Erro ao carregar perfis. Tente novamente.');
        this.carregando.set(false);
      }
    });

    this.permissoesService.getCategorias().subscribe({
      next: (response) => {
        this.categorias.set(response.categorias);
      },
      error: (err) => {
        console.error('Erro ao carregar categorias:', err);
      }
    });
  }

  selecionarPerfil(p: Perfil) {
    this.perfilSelecionado.set(p);
    this.disponibilizarTodos.set(false);
  }

  nomesTenants(tenants: TenantPerfil[] | undefined): string {
    return tenants?.map(tenant => tenant.nome).join(', ') ?? '';
  }

  getPermsByCategoria(cat: string): Permissao[] {
    return this.perfilSelecionado()?.permissoes.filter(p => p.categoria === cat) ?? [];
  }

  onPermChange(perm: Permissao) {
    if (!perm.visualizar) {
      perm.exportar = false;
      perm.criar = false;
      perm.editar = false;
      perm.excluir = false;
    }
  }

  marcarTodos(val: boolean) {
    this.perfilSelecionado()?.permissoes.forEach(p => {
      p.visualizar = val;
      if (!val) p.exportar = false;
      p.criar = val;
      p.editar = val;
      p.excluir = val;
    });
  }

  marcarCategoria(cat: string, val: boolean) {
    this.perfilSelecionado()?.permissoes
      .filter(p => p.categoria === cat)
      .forEach(p => {
        p.visualizar = val;
        if (!val) p.exportar = false;
        p.criar = val;
        p.editar = val;
        p.excluir = val;
      });
  }

  salvarPerfil() {
    const perfil = this.perfilSelecionado();
    if (!perfil || this.isPerfilProtegido(perfil.id) || this.salvando()) return;

    this.salvando.set(true);

    const permissoesMap: UpdatePerfilRequest['permissoes'] = {};
    perfil.permissoes.forEach(p => {
      permissoesMap[p.recurso] = {
        visualizar: p.visualizar,
        ...(p.recurso==='estoque_notas' ? {exportar: p.visualizar && !!p.exportar} : {}),
        criar: p.criar,
        editar: p.editar,
        excluir: p.excluir
      };
    });

    const updateData: UpdatePerfilRequest = {
      disponibilizar_todos: this.podeDisponibilizar() && this.disponibilizarTodos(),
      nome: perfil.nome,
      descricao: perfil.descricao,
      cor: perfil.cor,
      permissoes: permissoesMap
    };

    this.permissoesService.atualizarPerfil(perfil.id, updateData).subscribe({
      next: (perfilAtualizado) => {
        this.perfis.update(list => list.map(p => p.id === perfilAtualizado.id ? perfilAtualizado : p));
        this.selecionarPerfil(perfilAtualizado);
        this.showToast('Permissões salvas com sucesso!', 'success');
        this.salvando.set(false);
      },
      error: (err) => {
        console.error('Erro:', err);
        this.showToast(err.error?.detail || 'Erro ao salvar permissões', 'error');
        this.salvando.set(false);
      }
    });
  }

  // ── Novo perfil ──────────────────────────────────────────────
  abrirModalNovoPerfil() {
    this.novoPerfilForm = this.emptyNovoPerfilForm();
    this.erroNovoPerfil.set('');
    this.modalNovoPerfilAberto.set(true);
  }

  fecharModalNovoPerfil() {
    this.modalNovoPerfilAberto.set(false);
  }

  salvarNovoPerfil() {
    if (!this.novoPerfilForm.nome.trim()) {
      this.erroNovoPerfil.set('Informe um nome para o perfil.');
      return;
    }

    this.criandoPerfil.set(true);
    this.erroNovoPerfil.set('');

    const data: CreatePerfilRequest = {
      nome: this.novoPerfilForm.nome.trim(),
      descricao: this.novoPerfilForm.descricao.trim(),
      cor: this.novoPerfilForm.cor,
      permissoes: {}, // criado sem permissões — configura depois na matriz
    };

    this.permissoesService.criarPerfil(data).subscribe({
      next: (perfilCriado) => {
        this.perfis.update(list => [...list, perfilCriado]);
        this.selecionarPerfil(perfilCriado);
        this.showToast('Perfil criado com sucesso!', 'success');
        this.criandoPerfil.set(false);
        this.fecharModalNovoPerfil();
      },
      error: (err) => {
        console.error('Erro:', err);
        this.erroNovoPerfil.set(err.error?.detail || 'Erro ao criar perfil');
        this.criandoPerfil.set(false);
      }
    });
  }

  private emptyNovoPerfilForm(): NovoPerfilForm {
    return { nome: '', descricao: '', cor: CORES_DISPONIVEIS[0] };
  }

  excluirPerfil(id: number) {
    const perfil = this.perfis().find(p => p.id === id);
    const pergunta = (perfil?.tenants?.length ?? 0) > 1
      ? 'Excluir este perfil em todos os tenants em que está disponível?'
      : 'Excluir este perfil?';
    if (!perfil || this.isPerfilProtegido(id) || !confirm(pergunta)) {
      return;
    }

    this.permissoesService.deletarPerfil(id).subscribe({
      next: () => {
        this.perfis.update(list => list.filter(p => p.id !== id));
        if (this.perfilSelecionado()?.id === id) {
          this.perfilSelecionado.set(this.perfis()[0] ?? null);
        }
        this.showToast('Perfil excluído com sucesso', 'success');
      },
      error: (err) => {
        console.error('Erro:', err);
        this.showToast(err.error?.detail || 'Erro ao excluir perfil', 'error');
      }
    });
  }

  temPermissao(perfilId: number, recurso: string, acao: keyof Permissao): boolean {
    const perfil = this.perfis().find(p => p.id === perfilId);
    if (!perfil) return false;

    const permissao = perfil.permissoes.find(p => p.recurso === recurso);
    return Boolean(permissao?.[acao]);
  }

  isPerfilProtegido(perfilId: number): boolean {
    const perfil = this.perfis().find(p => p.id === perfilId);
    return !!perfil?.is_admin || perfil?.editavel === false;
  }

  private showToast(msg: string, type: 'success'|'error') {
    this.toast.set(msg);
    this.toastType.set(type);
    setTimeout(() => this.toast.set(''), 3000);
  }
}
