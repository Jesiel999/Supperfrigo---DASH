import { AuthService } from '../../../auth/services/auth.service';
import { Component, signal, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import {
  UsuarioAdmin, CreateUsuarioRequest, UpdateUsuarioRequest, Empresas, VinculoPlanejamento,
  AcessoTenantUsuario, AlteracaoAcessoTenant
} from '../../../shared/models/admin/usuario.models';
import { UsuariosService } from '../../../shared/services/usuarios.service';
import { PermissoesService } from '../../../shared/services/permissoes.service';
import { EmpresasService } from '../../../shared/services/empresas.service';
import { mensagemErroApi } from '../../../shared/services/mensagem-erro-api';

interface UsuarioForm {
  id: number;
  username: string;
  nome: string;
  email: string;
  telefone: string;
  password: string;
  perfil_id: number;
  ativo: boolean;
}

interface PerfilOpcao { id: number; nome: string; cor: string; }

@Component({
  selector: 'app-admin-usuarios',
  imports: [FormsModule, CommonModule],
  template: `
    <div class="page">
      <!-- Header -->
      <div class="page-header">
        <div>
          <h1 class="page-title">Gestão de <span>Usuários</span></h1>
          <p class="page-sub">{{ usuariosFiltrados().length }} usuários cadastrados</p>
        </div>
        <button class="btn-primary" (click)="abrirModal()">+ Novo Usuário</button>
      </div>

      <!-- Stats -->
      <div class="stats-row">
        @for (stat of stats(); track stat.label) {
          <div class="stat-card">
            <div class="stat-num" [style.color]="stat.cor">{{ stat.num }}</div>
            <div class="stat-label">{{ stat.label }}</div>
          </div>
        }
      </div>

      <!-- Loading -->
      @if (carregando()) {
        <div class="loading-message">Carregando usuários...</div>
      }

      <!-- Erro -->
      @if (erroGeral()) {
        <div class="alert-erro">⚠️ {{ erroGeral() }}</div>
      }

      <!-- Filters -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Usuários do Sistema</h2>
          <div class="filters">
            <input class="input-f" type="text" placeholder="🔍 Buscar nome ou e-mail…"
                   [(ngModel)]="busca" (ngModelChange)="aplicarFiltro()"/>
            <select class="sel-f" [(ngModel)]="filtroPerfilId" (ngModelChange)="aplicarFiltro()">
              <option [ngValue]="''">Todos os perfis</option>
              @for (p of perfisDisponiveis(); track p.id) {
                <option [ngValue]="p.id">{{ p.nome }}</option>
              }
            </select>
            <select class="sel-f" [(ngModel)]="filtroAtivo" (ngModelChange)="aplicarFiltro()">
              <option value="">Todos</option>
              <option value="true">Ativos</option>
              <option value="false">Inativos</option>
            </select>
          </div>
        </div>

        <!-- Table -->
        <div class="table-wrap">
          <table>
            <thead><tr>
              <th>Usuário</th><th>Login</th><th>Perfil</th>
              <th>Status</th><th>Último acesso</th><th>Ações</th>
            </tr></thead>
            <tbody>
              @for (u of usuariosFiltrados(); track u.id) {
                <tr [class.inativo]="!u.ativo">
                  <td>
                    <div class="user-cell">
                      <div class="avatar-sm" [style.background]="avatarGrad(u.perfil_id)">
                        {{ initials(u.nome) }}
                      </div>
                      <div>
                        <div class="u-nome">{{ u.nome }}</div>
                        <div class="u-email">{{ u.email }}</div>
                      </div>
                    </div>
                  </td>
                  <td class="mono">{{ u.username }}</td>
                  <td>
                    <span class="perfil_id-badge"
                          [style.background]="perfilBg(u.perfil_id)"
                          [style.color]="u.perfil_cor"
                          [style.border-color]="perfilBorder(u.perfil_id)">
                      {{ u.perfil_nome || 'Sem perfil' }}
                    </span>
                  </td>
                  <td>
                    <div class="status-toggle" [class.ativo]="u.ativo" (click)="toggleAtivo(u)">
                      <div class="toggle-knob"></div>
                    </div>
                    <span class="status-text" [class.ativo]="u.ativo">{{ u.ativo ? 'Ativo' : 'Inativo' }}</span>
                  </td>
                  <td class="mono muted">{{ formatarDataAcesso(u.ultimo_acesso) }}</td>
                  <td>
                    <div class="act-row">
                      <div class="act-group">
                        <button type="button" class="btn-icon" title="Editar usuário"
                          aria-label="Editar usuário" (click)="editarUsuario(u)">✏️</button>
                        <button type="button" class="btn-icon" title="Redefinir senha"
                          aria-label="Redefinir senha" (click)="resetSenha(u)">🔑</button>
                      </div>
                      <div class="act-group">
                        <button type="button" class="btn-acesso" (click)="abrirAcessosTenant(u)">
                          <span class="action-glyph action-glyph--tenants" aria-hidden="true"></span>
                          Acesso a tenants
                        </button>
                        @if (u.ativo) {
                          <button type="button" class="btn-acesso btn-acesso--envio"
                            [disabled]="enviandoAcesso() !== null" [attr.aria-busy]="enviandoAcesso() === u.id"
                            (click)="enviarAcesso(u)">
                            @if (enviandoAcesso() === u.id) {
                              <span class="spin" aria-hidden="true"></span>
                              Enviando…
                            } @else {
                              <span class="action-glyph action-glyph--mail" aria-hidden="true"></span>
                              Enviar acesso
                            }
                          </button>
                        }
                      </div>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ───── MODAL ───── -->
    <ng-template #selecaoTenants let-novo="novo">
    @if (carregandoTenants()) {
      <p class="muted" role="status">Carregando tenants…</p>
    } @else if (!acessosTenant().length && !erroTenants()) {
      <p class="muted">Nenhum tenant disponível para administração.</p>
    } @else if (novo && !tenantsEditaveis().length && !erroTenants()) {
      <p class="muted">Nenhum tenant adicional disponível para administração.</p>
    } @else if (!editandoPropriosAcessos() && tenantsComPerfis().length) {
      <button class="btn-cancel tenant-selecionar" type="button" (click)="selecionarTodosTenants()"
              [disabled]="salvandoTenants() || salvando()">Selecionar todos os disponíveis</button>
    }
    @for (acesso of acessosTenant(); track acesso.id) {
      <div class="tenant-row">
        @if (acesso.principal) {
          <span>{{ acesso.nome }} <small class="muted">(tenant principal)</small></span>
          <span>{{ novo ? 'Perfil selecionado acima' : nomePerfilTenant(acesso) }}</span>
        } @else {
          <label class="tenant-check">
            <input type="checkbox" [checked]="tenantsSelecionados().has(acesso.id)"
                   [disabled]="editandoPropriosAcessos() || salvandoTenants() || salvando() || !acesso.perfis.length"
                   (change)="selecionarTenant(acesso.id, $any($event.target).checked)"/>
            {{ acesso.nome }}
          </label>
          @if (tenantsSelecionados().has(acesso.id)) {
            <select class="inp" [attr.aria-label]="'Perfil em ' + acesso.nome"
                    [ngModel]="perfisTenant()[acesso.id] ?? null"
                    (ngModelChange)="selecionarPerfilTenant(acesso.id, $event)"
                    [disabled]="editandoPropriosAcessos() || salvandoTenants() || salvando()">
              <option [ngValue]="null">Selecione um perfil</option>
              @for (perfil of acesso.perfis; track perfil.id) {
                <option [ngValue]="perfil.id">{{ perfil.nome }}</option>
              }
            </select>
          }
        }
      </div>
    }
    @if (erroTenants()) {
      <p role="alert" class="tenant-erro">{{ erroTenants() }}</p>
      @if (!acessosTenant().length) {
        <button class="btn-cancel tenant-selecionar" type="button" (click)="carregarAcessosTenant(usuarioDosTenants()?.id)">
          Tentar novamente
        </button>
      }
    }
    </ng-template>

    @if (usuarioDosTenants(); as usuario) {
      <div class="modal-overlay" (click)="fecharAcessosTenant()">
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-acessos-tenants"
             (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title" id="titulo-acessos-tenants">Acesso a tenants</h2>
            <button class="modal-close" type="button" aria-label="Fechar" (click)="fecharAcessosTenant()">✕</button>
          </div>
          <div class="modal-body tenant-body">
            <strong>{{ usuario.nome }}</strong>
            @if (editandoPropriosAcessos()) {
              <p class="muted">Outro administrador pode alterar os acessos desta conta.</p>
            }
            <ng-container *ngTemplateOutlet="selecaoTenants; context: { novo: false }"></ng-container>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" type="button" (click)="fecharAcessosTenant()">Fechar</button>
            @if (!editandoPropriosAcessos() && tenantsEditaveis().length) {
              <button class="btn-save" type="button" (click)="salvarAcessosTenant()" [disabled]="salvandoTenants()">
                {{ salvandoTenants() ? 'Salvando…' : 'Salvar acessos' }}
              </button>
            }
          </div>
        </div>
      </div>
    }

    @if (modalAberto()) {
      <div class="modal-overlay" (click)="fecharModal()">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">{{ editando() ? 'Editar Usuário' : 'Novo Usuário' }}</h2>
            <button class="modal-close" (click)="fecharModal()">✕</button>
          </div>

          <div class="modal-body">
            <div class="form-grid">
              <div class="field">
                <label class="lbl">Nome completo *</label>
                <input class="inp" type="text" [(ngModel)]="form.nome" placeholder="Ex.: João Silva"/>
              </div>
              <div class="field">
                <label class="lbl">Username *</label>
                <input class="inp" type="text" [(ngModel)]="form.username" placeholder="joao.silva" [disabled]="editando()"/>
              </div>
              <div class="field">
                <label class="lbl">E-mail *</label>
                <input class="inp" type="email" [(ngModel)]="form.email" placeholder="joao@empresa.com.br"/>
              </div>
              <div class="field">
                <label class="lbl">Telefone</label>
                <input class="inp" type="text" [(ngModel)]="form.telefone" placeholder="(11) 99999-0000"/>
              </div>
              @if (!editando()) {
                <div class="field full">
                  <label class="lbl">
                    <input type="checkbox" [(ngModel)]="enviarAcessoAoCriar">
                    Enviar link de primeiro acesso por e-mail
                  </label>
                  @if (!enviarAcessoAoCriar) {
                    <label class="lbl" for="senha-inicial">Senha inicial *</label>
                    <input id="senha-inicial" class="inp" type="password" autocomplete="new-password"
                      maxlength="128" [(ngModel)]="form.password" placeholder="Mínimo 8 caracteres"/>
                  }
                </div>
              }

              <!-- Perfil de permissões -->
              <div class="field full">
                <label class="lbl">Perfil de permissões *</label>
                <div class="perfil-opts">
                  @for (p of perfisDisponiveis(); track p.id) {
                    <div class="perfil-opt" [class.selected]="form.perfil_id === p.id"
                         (click)="form.perfil_id = p.id">
                      <div class="perfil-dot" [style.background]="p.cor"></div>
                      <span>{{ p.nome }}</span>
                      @if (form.perfil_id === p.id) { <span class="check">✓</span> }
                    </div>
                  }
                  @if (perfisDisponiveis().length === 0) {
                    <span class="muted" style="font-size:12.5px">Nenhum perfil cadastrado ainda.</span>
                  }
                </div>
              </div>

              @if (!editando()) {
                <fieldset class="field full tenant-fieldset">
                  <legend class="lbl">Acesso a tenants</legend>
                  <div class="tenant-body">
                    <ng-container *ngTemplateOutlet="selecaoTenants; context: { novo: true }"></ng-container>
                  </div>
                </fieldset>
              }

              <!-- Empresas com acesso — CAMPO IRMÃO, não mais aninhado -->
              <div class="field full">
                <label class="lbl">Empresas com acesso *</label>

                <div class="perfil-opt" [class.selected]="todasEmpresas()" (click)="todasEmpresas.set(true)">
                  <div class="perfil-dot" style="background:#34d399"></div>
                  <span>Todas as empresas (sem restrição)</span>
                  @if (todasEmpresas()) { <span class="check">✓</span> }
                </div>
                <div class="perfil-opt" [class.selected]="!todasEmpresas()" (click)="todasEmpresas.set(false)" style="margin-top:6px">
                  <div class="perfil-dot" style="background:#fb923c"></div>
                  <span>Empresas específicas</span>
                  @if (!todasEmpresas()) { <span class="check">✓</span> }
                </div>

                @if (!todasEmpresas()) {
                  <div class="dd-list" style="border:1px solid var(--border);border-radius:8px;margin-top:8px">
                    @for (emp of empresasDisponiveis(); track emp.codigo_empresa) {
                      <label class="dd-item">
                        <input type="checkbox" class="chk"
                               [checked]="empresasSelecionadas().has(emp.codigo_empresa)"
                               (change)="toggleEmpresa(emp.codigo_empresa)" />
                        <span class="emp-nome">{{ emp.nome_empresa }}</span>
                        <span class="emp-codigo">{{ emp.codigo_empresa }}</span>
                      </label>
                    }
                    @if (empresasDisponiveis().length === 0) {
                      <span class="muted" style="font-size:12.5px;padding:8px 14px;display:block">Nenhuma empresa cadastrada.</span>
                    }
                  </div>
                }
              </div>
              <fieldset class="field full planejamento-acesso">
                <legend class="lbl">Acesso ao Planejamento</legend>
                <p class="muted">Selecione as áreas que o usuário pode consultar. Para liberar alterações, marque Editar ao lado da área.</p>
                <p class="muted">O perfil precisa permitir visualizar o Planejamento Anual. Vínculos de grupo e empresa incluem seus escopos subordinados. Administradores, Diretores e Gestão Geral têm acesso a todo o Planejamento.</p>
                @if (erroEscopos()) {
                  <p role="alert" class="alert-err">{{ erroEscopos() }}</p>
                  <button type="button" class="btn-cancel" (click)="carregarEscopos()">Tentar novamente</button>
                } @else if (escoposPlanejamento() === null) {
                  <p class="muted" role="status">Carregando áreas do Planejamento…</p>
                } @else {
                  <div class="lista-escopos">
                    @for (escopo of escoposPlanejamento(); track escopo.id) {
                      <div class="escopo-opcao">
                        <label>
                          <input #area type="checkbox" class="chk" [checked]="vinculosPlanejamento().has(escopo.id)"
                                 (change)="configurarEscopo(escopo.id, area.checked, false)">
                          <span>{{ escopo.caminho }}</span>
                        </label>
                        <label>
                          <input #edicaoArea type="checkbox" class="chk" [checked]="vinculosPlanejamento().get(escopo.id) === true"
                                 [disabled]="!vinculosPlanejamento().has(escopo.id)"
                                 [attr.aria-label]="'Editar ' + escopo.caminho"
                                 (change)="configurarEscopo(escopo.id, true, edicaoArea.checked)">
                          Editar
                        </label>
                      </div>
                    } @empty {
                      <p class="muted">Nenhuma área ativa do Planejamento foi encontrada.</p>
                    }
                  </div>
                }
              </fieldset>
            </div>

            @if (erroForm()) {
              <div class="alert-err">⚠️ {{ erroForm() }}</div>
            }
            @if (sucessoForm()) {
              <div class="alert-ok">✅ {{ sucessoForm() }}</div>
            }
          </div>

          <div class="modal-footer">
            <button class="btn-cancel" (click)="fecharModal()">Cancelar</button>
            <button class="btn-save" (click)="salvar()" [disabled]="salvando()">
              @if (salvando()) { <span class="spin"></span> Salvando… }
              @else { {{ editando() ? 'Salvar alterações' : 'Criar usuário' }} }
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Modal reset senha -->
    @if (modalSenhaAberto()) {
      <div class="modal-overlay" (click)="modalSenhaAberto.set(false)">
        <div class="modal" style="max-width:380px" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 class="modal-title">🔑 Redefinir Senha</h2>
            <button class="modal-close" (click)="modalSenhaAberto.set(false)">✕</button>
          </div>
          <div class="modal-body">
            <p style="color:var(--muted);font-size:13px;margin-bottom:16px">
              Redefinindo senha de: <strong style="color:var(--text)">{{ usuarioSenha()?.nome }}</strong>
            </p>
            <div class="field">
              <label class="lbl">Nova senha *</label>
              <input class="inp" type="password" [(ngModel)]="novaSenha" placeholder="Mínimo 8 caracteres"/>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" (click)="modalSenhaAberto.set(false)">Cancelar</button>
            <button class="btn-save" (click)="confirmarResetSenha()" [disabled]="salvando()">
              @if (salvando()) { <span class="spin"></span> }
              @else { Confirmar }
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Toast -->
    @if (toast()) {
      <div class="toast" [class]="'toast-' + toastType()">{{ toast() }}</div>
    }
  `,
  styles: [`
    .page{display:flex;flex-direction:column;gap:20px}
    .page-header{display:flex;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;gap:12px}
    .page-title{font-family:'Syne',sans-serif;font-size:22px;font-weight:800;letter-spacing:-.5px}
    .page-title span{background:linear-gradient(90deg,var(--accent),var(--info));-webkit-background-clip:text;-webkit-text-fill-color:transparent}
    .page-sub{color:var(--muted);font-size:13px;margin-top:4px}
    .btn-primary{background:var(--accent);border:none;border-radius:8px;color:var(--accent-contrast);font-size:12.5px;font-weight:600;font-family:'Outfit',sans-serif;padding:9px 18px;cursor:pointer;transition:opacity .2s}
    .btn-primary:hover{opacity:.88}

    .stats-row{display:flex;gap:14px;flex-wrap:wrap}
    .stat-card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px 22px;flex:1;min-width:140px}
    .stat-num{font-family:'JetBrains Mono',monospace;font-size:26px;font-weight:700;letter-spacing:-1px}
    .stat-label{font-size:12px;color:var(--muted);margin-top:4px}

    .loading-message{background:rgba(56,189,248,.1);border:1px solid rgba(56,189,248,.3);color:#38bdf8;padding:12px 16px;border-radius:8px;font-size:13px}
    .alert-erro{background:rgba(244,63,94,.1);border:1px solid rgba(244,63,94,.3);color:var(--neg);padding:12px 16px;border-radius:8px;font-size:13px}

    .card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px}
    .card-header{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:16px}
    .card-title{font-family:'Syne',sans-serif;font-weight:700;font-size:15px}
    .filters{display:flex;gap:8px;flex-wrap:wrap}
    .input-f{background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:12px;font-family:'Outfit',sans-serif;padding:6px 12px;outline:none;width:190px}
    .sel-f{background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:12px;font-family:'Outfit',sans-serif;padding:6px 10px;outline:none}

    .table-wrap{overflow-x:auto}
    table{width:100%;border-collapse:collapse;font-size:13px}
    thead th{text-align:left;padding:9px 14px;font-size:10.5px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:var(--muted);border-bottom:1px solid var(--border);white-space:nowrap}
    tbody tr{border-bottom:1px solid rgba(255,255,255,.03);transition:background .15s}
    tbody tr:hover{background:rgba(255,255,255,.03)}
    tbody tr.inativo{opacity:.5}
    td{padding:11px 14px;vertical-align:middle}

    .user-cell{display:flex;align-items:center;gap:10px}
    .avatar-sm{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:white;flex-shrink:0}
    .u-nome{font-weight:500;font-size:13px}
    .u-email{font-size:11px;color:var(--muted);margin-top:1px}
    .mono{font-family:'JetBrains Mono',monospace;font-size:12px}
    .muted{color:var(--muted)}

    .perfil_id-badge{font-size:11px;font-weight:600;padding:3px 9px;border-radius:20px;border:1px solid}

    .status-toggle{display:inline-flex;width:34px;height:18px;border-radius:20px;background:rgba(255,255,255,.1);position:relative;cursor:pointer;transition:background .2s;vertical-align:middle;margin-right:6px}
    .status-toggle.ativo{background:rgba(52,211,153,.3)}
    .toggle-knob{position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:var(--muted);transition:all .2s}
    .status-toggle.ativo .toggle-knob{left:18px;background:#34d399}
    .status-text{font-size:12px;color:var(--muted)}
    .status-text.ativo{color:#34d399}

    .act-row, .act-group { display: flex; align-items: center; flex-wrap: wrap; }
    .act-row { gap: 8px 12px; }
    .act-group { gap: 6px; }

    .btn-icon, .btn-acesso {
      display: inline-flex; align-items: center; justify-content: center;
      min-height: 36px; border: 1px solid var(--border); border-radius: 8px;
      background: var(--tint-1); color: var(--text);
      cursor: pointer; transition: background .15s, border-color .15s, color .15s;
    }
    .btn-icon { flex: 0 0 36px; width: 36px; padding: 0; font-size: 13px; }
    .btn-acesso {
      gap: 7px; padding: 0 10px; white-space: nowrap;
      font: 600 12px/1.2 'Outfit', sans-serif;
    }
    .btn-icon:hover, .btn-acesso:hover:not(:disabled) {
      background: var(--tint-3); border-color: var(--border-strong);
    }
    .btn-icon:focus-visible, .btn-acesso:focus-visible {
      outline: 2px solid var(--accent); outline-offset: 2px;
    }
    .btn-acesso--envio {
      min-width: 116px; background: var(--accent-soft); color: var(--accent);
      border-color: color-mix(in srgb, var(--accent) 42%, var(--border));
    }
    .btn-acesso--envio:hover:not(:disabled) {
      background: var(--accent); border-color: var(--accent); color: var(--accent-contrast);
    }
    .btn-acesso:disabled { opacity: .62; cursor: wait; }
    .btn-acesso[aria-busy='true'] { opacity: 1; }
    .btn-acesso .spin { border-color: currentColor; border-right-color: transparent; }

    .action-glyph { position: relative; flex: 0 0 16px; width: 16px; height: 16px; }
    .action-glyph--tenants::before {
      content: ''; position: absolute; top: 2px; left: 2px; width: 5px; height: 5px;
      border-radius: 1px; background: currentColor; box-shadow: 7px 0, 0 7px, 7px 7px;
    }
    .action-glyph--mail::before {
      content: ''; position: absolute; inset: 3px 0; border: 1.5px solid currentColor; border-radius: 2px;
    }
    .action-glyph--mail::after {
      content: ''; position: absolute; top: 2px; left: 4px; width: 8px; height: 8px;
      border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor;
      transform: rotate(45deg);
    }
    @media (prefers-reduced-motion: reduce) {
      .btn-icon, .btn-acesso { transition: none; }
      .btn-acesso .spin { animation: none; }
    }

    /* Modal */
    .modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:500;display:flex;align-items:center;justify-content:center;padding:16px}
    .modal{background:var(--surface);border:1px solid var(--border);border-radius:16px;width:100%;max-width:560px;max-height:90vh;overflow-y:auto;box-shadow:0 24px 80px rgba(0,0,0,.6)}
    .modal-header{display:flex;align-items:center;justify-content:space-between;padding:20px 24px;border-bottom:1px solid var(--border)}
    .modal-title{font-family:'Syne',sans-serif;font-size:17px;font-weight:700}
    .modal-close{background:none;border:none;color:var(--muted);font-size:18px;cursor:pointer;padding:0}
    .modal-body{padding:20px 24px;display:flex;flex-direction:column;gap:0}
    .tenant-body{display:flex;flex-direction:column;gap:12px}
    .tenant-fieldset{min-width:0;margin:0;padding:10px 12px;border:1px solid var(--border);border-radius:8px}
    .tenant-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:12px;padding:8px 0;border-top:1px solid var(--border)}
    .tenant-check{display:flex;gap:8px;align-items:center}
    .tenant-selecionar{align-self:flex-start}
    .tenant-erro{color:#f87171}
    .modal-footer{padding:16px 24px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:10px}
    .planejamento-acesso{border:1px solid var(--border);border-radius:10px;padding:12px;min-width:0}
    .planejamento-acesso p{font-size:12.5px;line-height:1.45;margin-bottom:6px}
    .planejamento-acesso legend{padding:0 6px}
    .lista-escopos{max-height:228px;overflow:auto;margin-top:6px}
    .escopo-opcao{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--border);padding:8px 4px;font-size:13px}
    .escopo-opcao label{display:flex;align-items:center;gap:6px}
    .escopo-opcao label:last-child{flex-shrink:0}

    .form-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
    @media(max-width:520px){.form-grid{grid-template-columns:1fr}}
    .field{display:flex;flex-direction:column;gap:6px}
    .field.full{grid-column:1/-1}
    .lbl{font-size:12px;font-weight:600;color:var(--muted);letter-spacing:.3px}
    .inp{background:var(--card);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:13px;font-family:'Outfit',sans-serif;padding:9px 12px;outline:none;transition:border-color .2s}
    .inp:focus{border-color:rgba(167,139,250,.5);box-shadow:0 0 0 3px rgba(167,139,250,.1)}
    .inp:disabled{opacity:.5;cursor:not-allowed}

    .perfil-opts{display:flex;gap:8px;flex-wrap:wrap}
    .perfil-opt{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:8px;border:1px solid var(--border);cursor:pointer;font-size:12.5px;transition:all .18s;color:var(--muted)}
    .perfil-opt:hover{border-color:var(--accent);color:var(--text)}
    .perfil-opt.selected{background:var(--accent-soft);border-color:var(--accent);color:var(--accent)}
    .perfil-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
    .check{margin-left:auto;font-size:11px;color:#a78bfa;font-weight:700}

    .alert-err{margin-top:14px;background:rgba(244,63,94,.1);border:1px solid rgba(244,63,94,.25);color:var(--neg);font-size:12.5px;padding:10px 14px;border-radius:8px}
    .alert-ok{margin-top:14px;background:rgba(52,211,153,.1);border:1px solid rgba(52,211,153,.25);color:#34d399;font-size:12.5px;padding:10px 14px;border-radius:8px}

    .btn-cancel{background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:8px;color:var(--muted);font-size:13px;font-family:'Outfit',sans-serif;padding:8px 18px;cursor:pointer}
    .btn-save{background:var(--accent);border:none;border-radius:8px;color:var(--accent-contrast);font-size:13px;font-weight:600;font-family:'Outfit',sans-serif;padding:8px 20px;cursor:pointer;display:flex;align-items:center;gap:8px;transition:opacity .2s}
    .btn-save:disabled{opacity:.5;cursor:not-allowed}
    .spin{width:14px;height:14px;border:2px solid rgba(255,255,255,.3);border-top-color:white;border-radius:50%;animation:spin .7s linear infinite;display:inline-block}
    @keyframes spin{to{transform:rotate(360deg)}}

    .toast{position:fixed;bottom:24px;right:24px;padding:12px 20px;border-radius:10px;font-size:13px;font-weight:500;z-index:9999;animation:slideIn .3s ease;box-shadow:0 8px 24px rgba(0,0,0,.4)}
    @keyframes slideIn{from{transform:translateY(20px);opacity:0}to{transform:translateY(0);opacity:1}}
    .toast-success{background:#14532d;border:1px solid #34d399;color:#34d399}
    .toast-error{background:#450a0a;border:1px solid #f43f5e;color:var(--neg)}

    /* Reaproveitado do topbar para a lista de empresas */
    .dd-list{max-height:240px;overflow-y:auto;padding:6px 0}
    .dd-list::-webkit-scrollbar{width:4px}
    .dd-list::-webkit-scrollbar-thumb{background:var(--border);border-radius:4px}
    .dd-item{display:flex;align-items:center;gap:10px;padding:8px 14px;cursor:pointer;transition:background .12s}
    .dd-item:hover{background:rgba(255,255,255,.04)}
    .chk{width:15px;height:15px;accent-color:var(--accent);cursor:pointer;flex-shrink:0}
    .emp-nome{font-size:12.5px;color:var(--text);flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .emp-codigo{font-size:10px;color:var(--muted);font-family:'JetBrains Mono',monospace;flex-shrink:0}
  `],
})
export class AdminUsuariosComponent implements OnInit {
  protected readonly usuariosService = inject(UsuariosService);
  protected readonly permissoesService = inject(PermissoesService);
  protected readonly empresasService = inject(EmpresasService);

  // State
  private readonly _usuarios = signal<UsuarioAdmin[]>([]);
  readonly perfisDisponiveis = signal<PerfilOpcao[]>([]);

  // Empresas
  readonly empresasDisponiveis = signal<Empresas[]>([]);
  readonly todasEmpresas = signal(true);
  readonly empresasSelecionadas = signal<Set<number>>(new Set());
  readonly escoposPlanejamento = signal<{ id: number; caminho: string }[] | null>(null);
  readonly vinculosPlanejamento = signal(new Map<number, boolean>());
  readonly erroEscopos = signal('');
  private vinculosAlterados = false;

  readonly carregando = signal(false);
  readonly erroGeral = signal('');
  private readonly auth = inject(AuthService);
  readonly usuarioDosTenants = signal<UsuarioAdmin | null>(null);
  readonly acessosTenant = signal<AcessoTenantUsuario[]>([]);
  readonly tenantsEditaveis = computed(() => this.acessosTenant().filter(acesso => !acesso.principal));
  readonly tenantsComPerfis = computed(() => this.tenantsEditaveis().filter(acesso => acesso.perfis.length));
  readonly editandoPropriosAcessos = computed(() => {
    const usuario = this.usuarioDosTenants();
    return usuario !== null && usuario.id === this.auth.usuario()?.id;
  });
  readonly tenantsSelecionados = signal(new Set<number>());
  readonly perfisTenant = signal<Record<number, number | null>>({});
  readonly carregandoTenants = signal(false);
  readonly salvandoTenants = signal(false);
  readonly erroTenants = signal('');
  private pedidoTenants = 0;

  readonly modalAberto      = signal(false);
  readonly modalSenhaAberto = signal(false);
  readonly editando         = signal(false);
  readonly salvando         = signal(false);
  readonly erroForm         = signal('');
  readonly sucessoForm      = signal('');
  readonly toast            = signal('');
  readonly toastType        = signal<'success'|'error'>('success');
  readonly usuarioSenha     = signal<UsuarioAdmin | null>(null);

  novaSenha = '';
  busca = '';
  filtroPerfilId: number | '' = '';
  filtroAtivo = '';

  form: UsuarioForm = this.emptyForm();
  enviarAcessoAoCriar = true;
  readonly enviandoAcesso = signal<number | null>(null);

  readonly usuariosFiltrados = computed(() => {
    const b = this.busca.toLowerCase();
    const perfilId = this.filtroPerfilId;
    const a = this.filtroAtivo;
    return (this._usuarios() ?? []).filter(u =>
      (!b || u.nome.toLowerCase().includes(b) || u.email.toLowerCase().includes(b)) &&
      (perfilId === '' || u.perfil_id === perfilId) &&
      (a === '' || String(u.ativo) === a)
    );
  });

  readonly stats = computed(() => [
    { label:'Total cadastros', num: this._usuarios().length,                               cor:'#a78bfa' },
    { label:'Ativos',          num: this._usuarios().filter(u => u.ativo).length,          cor:'#34d399' },
    { label:'Inativos',        num: this._usuarios().filter(u => !u.ativo).length,         cor:'#f43f5e' },
    { label:'Administradores', num: this._usuarios().filter(u => u.is_admin).length,       cor:'#fb923c' },
  ]);

  ngOnInit() {
    this.carregarUsuarios();
    this.carregarPerfis();
    this.carregarEmpresas();
  }

  carregarUsuarios() {
    this.carregando.set(true);
    this.erroGeral.set('');

    this.usuariosService.getUsuarios().subscribe({
      next: (response: any) => {
        this._usuarios.set(response.usuarios || []);
        this.carregando.set(false);
      },
      error: (err) => {
        console.error('Erro ao carregar usuários:', err);
        this.erroGeral.set('Erro ao carregar usuários. Tente novamente.');
        this.carregando.set(false);
      }
    });
  }

  carregarPerfis() {
    this.permissoesService.getPerfis().subscribe({
      next: (response: any) => {
        const opcoes: PerfilOpcao[] = (response.perfis || []).map((p: any) => ({
          id: p.id, nome: p.nome, cor: p.cor
        }));
        this.perfisDisponiveis.set(opcoes);
      },
      error: (err) => console.error('Erro ao carregar perfis:', err)
    });
  }

  carregarEmpresas() {
    this.empresasService.listarTodas().subscribe({
      next: (r) => this.empresasDisponiveis.set(r.empresas),
      error: (e) => console.error('Erro ao carregar empresas:', e),
    });
  }

  abrirModal() {
    this.form = this.emptyForm();
    this.enviarAcessoAoCriar = true;
    this.editando.set(false);
    this.erroForm.set(''); this.sucessoForm.set('');
    this.todasEmpresas.set(true);
    this.empresasSelecionadas.set(new Set());
    this.modalAberto.set(true);
    this.carregarEscopos();
    this.carregarAcessosTenant();
  }

  editarUsuario(u: UsuarioAdmin) {
    this.form = {
      id: u.id,
      username: u.username,
      nome: u.nome,
      email: u.email,
      telefone: u.telefone || '',
      password: '',
      perfil_id: u.perfil_id,
      ativo: u.ativo
    };

    this.editando.set(true);
    this.erroForm.set('');
    this.sucessoForm.set('');
    this.modalAberto.set(true);
    this.carregarEscopos();

    this.todasEmpresas.set(true);
    this.empresasSelecionadas.set(new Set());
    this.usuariosService.getEmpresasUsuario(u.id).subscribe({
      next: (r) => {
        this.todasEmpresas.set(r.sem_restricao);
        this.empresasSelecionadas.set(new Set(r.codigos));
      },
      error: (e) => console.error('Erro ao carregar empresas do usuário:', e),
    });
  }

  abrirAcessosTenant(usuario: UsuarioAdmin) {
    this.usuarioDosTenants.set(usuario);
    this.carregarAcessosTenant(usuario.id);
  }

  carregarAcessosTenant(usuarioId?: number) {
    const pedido = ++this.pedidoTenants;
    this.acessosTenant.set([]);
    this.tenantsSelecionados.set(new Set());
    this.perfisTenant.set({});
    this.erroTenants.set('');
    this.carregandoTenants.set(true);
    const consulta = usuarioId
      ? this.usuariosService.listarAcessosTenant(usuarioId)
      : this.usuariosService.listarTenantsParaCadastro();
    consulta.subscribe({
      next: acessos => {
        if (pedido !== this.pedidoTenants) return;
        this.acessosTenant.set(acessos);
        this.tenantsSelecionados.set(new Set(acessos.filter(acesso => acesso.perfil_id !== null).map(acesso => acesso.id)));
        this.perfisTenant.set(Object.fromEntries(acessos.map(acesso => [acesso.id, acesso.perfil_id])));
        this.carregandoTenants.set(false);
      },
      error: erro => {
        if (pedido !== this.pedidoTenants) return;
        this.erroTenants.set(mensagemErroApi(erro, 'Não foi possível carregar os tenants.'));
        this.carregandoTenants.set(false);
      },
    });
  }

  fecharAcessosTenant() {
    if (this.salvandoTenants()) return;
    this.pedidoTenants++;
    this.usuarioDosTenants.set(null);
  }

  selecionarTodosTenants() {
    this.tenantsSelecionados.update(atuais => new Set([
      ...atuais,
      ...this.tenantsComPerfis().map(acesso => acesso.id),
    ]));
  }

  selecionarTenant(tenantId: number, selecionado: boolean) {
    const tenants = new Set(this.tenantsSelecionados());
    if (selecionado) tenants.add(tenantId);
    else tenants.delete(tenantId);
    this.tenantsSelecionados.set(tenants);
  }

  selecionarPerfilTenant(tenantId: number, perfilId: number | null) {
    this.perfisTenant.update(perfis => ({ ...perfis, [tenantId]: perfilId }));
  }

  nomePerfilTenant(acesso: AcessoTenantUsuario) {
    return acesso.perfis.find(perfil => perfil.id === acesso.perfil_id)?.nome ?? 'Sem perfil ativo';
  }

  private montarAlteracoesTenant(): AlteracaoAcessoTenant[] | string {
    const selecionados = this.tenantsSelecionados();
    const perfis = this.perfisTenant();
    const alteracoes: AlteracaoAcessoTenant[] = [];
    for (const acesso of this.tenantsEditaveis()) {
      const perfilId = selecionados.has(acesso.id) ? perfis[acesso.id] : null;
      if (selecionados.has(acesso.id) && !perfilId) {
        return `Selecione um perfil para ${acesso.nome}.`;
      }
      if (perfilId !== acesso.perfil_id) {
        alteracoes.push({ tenant_id: acesso.id, perfil_id: perfilId });
      }
    }
    return alteracoes;
  }

  salvarAcessosTenant() {
    const usuario = this.usuarioDosTenants();
    if (!usuario || this.salvandoTenants() || this.editandoPropriosAcessos()) return;

    const alteracoes = this.montarAlteracoesTenant();
    if (typeof alteracoes === 'string') {
      this.erroTenants.set(alteracoes);
      return;
    }
    if (!alteracoes.length) {
      this.fecharAcessosTenant();
      return;
    }

    this.erroTenants.set('');
    this.salvandoTenants.set(true);
    this.usuariosService.salvarAcessosTenant(usuario.id, alteracoes).subscribe({
      next: () => {
        this.salvandoTenants.set(false);
        this.fecharAcessosTenant();
        this.showToast('Acessos aos tenants atualizados.', 'success');
      },
      error: erro => {
        this.salvandoTenants.set(false);
        this.erroTenants.set(mensagemErroApi(erro, 'Não foi possível salvar os acessos.'));
      },
    });
  }

  toggleEmpresa(codigo: number) {
    const copia = new Set(this.empresasSelecionadas());
    if (copia.has(codigo)) copia.delete(codigo);
    else                   copia.add(codigo);
    this.empresasSelecionadas.set(copia);
  }

  carregarEscopos() {
    const form = this.form;
    this.escoposPlanejamento.set(null);
    this.erroEscopos.set('');
    this.vinculosPlanejamento.set(new Map());
    this.vinculosAlterados = false;
    this.usuariosService.getEscoposPlanejamento(form.id).subscribe({
      next: escopos => {
        if (!this.modalAberto() || this.form !== form) return;
        const porId = new Map(escopos.map(escopo => [escopo.escopo_id, escopo]));
        const opcoes = escopos.map(escopo => {
          const nomes = [escopo.nome];
          const visitados = new Set([escopo.escopo_id]);
          let pai = escopo.pai_escopo_id;
          while (pai !== null && !visitados.has(pai)) {
            const ancestral = porId.get(pai);
            if (!ancestral) break;
            visitados.add(pai);
            nomes.unshift(ancestral.nome);
            pai = ancestral.pai_escopo_id;
          }
          return { id: escopo.escopo_id, caminho: nomes.join(' / ') };
        });
        this.escoposPlanejamento.set(opcoes.sort((a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR')));
        this.vinculosPlanejamento.set(new Map(escopos
          .filter(escopo => escopo.pode_editar !== null)
          .map(escopo => [escopo.escopo_id, Boolean(escopo.pode_editar)])));
      },
      error: err => {
        if (this.modalAberto() && this.form === form) {
          this.erroEscopos.set(mensagemErroApi(err, 'Não foi possível carregar as áreas do Planejamento.'));
        }
      }
    });
  }

  configurarEscopo(id: number, selecionado: boolean, podeEditar: boolean) {
    this.vinculosPlanejamento.update(atuais => {
      const vinculos = new Map(atuais);
      if (selecionado) vinculos.set(id, podeEditar);
      else vinculos.delete(id);
      return vinculos;
    });
    this.vinculosAlterados = true;
  }

  fecharModal() {
    if (this.salvando()) return;
    if (!this.editando()) this.pedidoTenants++;
    this.modalAberto.set(false);
  }

  salvar() {
    if (!this.form.nome || !this.form.username || !this.form.email) {
      this.erroForm.set('Preencha os campos obrigatórios: nome, username e e-mail.');
      return;
    }
    if (!this.editando() && !this.enviarAcessoAoCriar && this.form.password.length < 8) {
      this.erroForm.set('A senha deve ter no mínimo 8 caracteres.');
      return;
    }
    if (!this.form.perfil_id) {
      this.erroForm.set('Selecione um perfil de permissões.');
      return;
    }
    if (!this.todasEmpresas() && this.empresasSelecionadas().size === 0) {
      this.erroForm.set('Selecione ao menos uma empresa, ou marque "Todas as empresas".');
      return;
    }

    const acessosTenant = this.editando() ? undefined : this.montarAlteracoesTenant();
    if (typeof acessosTenant === 'string') {
      this.erroForm.set(acessosTenant);
      return;
    }

    this.salvando.set(true);
    this.erroForm.set('');
    const escopos: VinculoPlanejamento[] | undefined = this.vinculosAlterados
      ? Array.from(this.vinculosPlanejamento(), ([escopo_id, pode_editar]) => ({ escopo_id, pode_editar }))
      : undefined;

    if (this.editando()) {
      const updateData: UpdateUsuarioRequest = {
        nome: this.form.nome,
        email: this.form.email,
        telefone: this.form.telefone,
        perfil_id: this.form.perfil_id,
        ativo: this.form.ativo,
        escopos_planejamento: escopos
      };

      this.usuariosService.atualizarUsuario(this.form.id, updateData).subscribe({
        next: (usuario) => {
          this._usuarios.update(list => list.map(u => u.id === usuario.id ? usuario : u));
          this.salvarEmpresasDoUsuario(usuario.id);
          this.showToast('Usuário atualizado com sucesso!', 'success');
          this.salvando.set(false);
          this.fecharModal();
        },
        error: (err) => {
          console.error('Erro:', err);
          this.erroForm.set(mensagemErroApi(err, 'Não foi possível atualizar o usuário.'));
          this.salvando.set(false);
        }
      });
    } else {
      const createData: CreateUsuarioRequest = {
        username: this.form.username,
        nome: this.form.nome,
        email: this.form.email,
        telefone: this.form.telefone,
        acessos_tenant: acessosTenant,
        password: this.enviarAcessoAoCriar ? undefined : this.form.password,
        enviar_acesso: this.enviarAcessoAoCriar,
        perfil_id: this.form.perfil_id,
        escopos_planejamento: escopos
      };

      this.usuariosService.criarUsuario(createData).subscribe({
        next: (usuario) => {
          this._usuarios.update(list => [usuario, ...list]);
          this.salvarEmpresasDoUsuario(usuario.id);
          if (usuario.email_acesso_enviado === false) {
            this.showToast('Usuário criado. O e-mail falhou. Use Enviar acesso para tentar novamente.', 'error');
          } else if (usuario.email_acesso_local) {
            this.showToast('Usuário criado. Convite salvo na caixa de saída local (.coruja-local/caixa-de-saida).', 'success');
          } else {
            this.showToast(usuario.email_acesso_enviado ? 'Usuário criado e e-mail de acesso enviado.' : 'Usuário criado com sucesso.', 'success');
          }
          this.salvando.set(false);
          this.fecharModal();
        },
        error: (err) => {
          console.error('Erro:', err);
          this.erroForm.set(mensagemErroApi(err, 'Não foi possível criar o usuário.'));
          this.salvando.set(false);
        }
      });
    }
  }

  enviarAcesso(usuario: UsuarioAdmin) {
    if (this.enviandoAcesso() !== null) return;
    this.enviandoAcesso.set(usuario.id);
    this.usuariosService.enviarAcesso(usuario.id).subscribe({
      next: ({ message }) => {
        this.enviandoAcesso.set(null);
        this.showToast(message, 'success');
      },
      error: e => {
        this.enviandoAcesso.set(null);
        this.showToast(mensagemErroApi(e, 'Não foi possível enviar o acesso.'), 'error');
      },
    });
  }

  private salvarEmpresasDoUsuario(usuarioId: number) {
    const codigos = this.todasEmpresas() ? [] : Array.from(this.empresasSelecionadas());
    this.usuariosService.atualizarEmpresasUsuario(usuarioId, codigos).subscribe({
      error: (e) => console.error('Erro ao salvar empresas do usuário:', e),
    });
  }

  toggleAtivo(u: UsuarioAdmin) {
    if (u.is_admin) return; 

    this.usuariosService.toggleAtivo(u.id, !u.ativo).subscribe({
      next: (usuarioAtualizado) => {
        this._usuarios.update(list => list.map(x => x.id === u.id ? usuarioAtualizado : x));
        this.showToast(u.ativo ? 'Usuário desativado.' : 'Usuário ativado!', 'success');
      },
      error: (err) => {
        console.error('Erro:', err);
        this.showToast(mensagemErroApi(err, 'Não foi possível atualizar o status do usuário.'), 'error');
      }
    });
  }

  resetSenha(u: UsuarioAdmin) {
    this.usuarioSenha.set(u);
    this.novaSenha = '';
    this.modalSenhaAberto.set(true);
  }

  confirmarResetSenha() {
    if (this.novaSenha.length < 8) {
      this.showToast('Senha muito curta (mínimo 8 caracteres)', 'error');
      return;
    }

    const usuario = this.usuarioSenha();
    if (!usuario) return;

    this.salvando.set(true);

    this.usuariosService.resetarSenha(usuario.id, this.novaSenha).subscribe({
      next: () => {
        this.showToast('Senha redefinida com sucesso!', 'success');
        this.modalSenhaAberto.set(false);
        this.salvando.set(false);
      },
      error: (err) => {
        console.error('Erro:', err);
        this.showToast(mensagemErroApi(err, 'Não foi possível redefinir a senha.'), 'error');
        this.salvando.set(false);
      }
    });
  }

  aplicarFiltro() { /* filtros são reativos via computed */ }

  private emptyForm(): UsuarioForm {
    return { id: 0, username:'', nome:'', email:'', telefone:'', password:'', perfil_id: 0, ativo:true };
  }

  initials(nome: string) { return nome.split(' ').map(x => x[0]).slice(0, 2).join('').toUpperCase(); }

  private readonly PALETA = [
    '244,63,94',   // rosa
    '52,211,153',  // verde
    '56,189,248',  // azul
    '251,146,60',  // laranja
    '167,139,250', // roxo
  ];

  avatarGrad(perfilId: number) {
    const rgb = this.perfilRgb(perfilId);
    return `linear-gradient(135deg, rgba(${rgb},1), rgba(${rgb},.6))`;
  }

  perfilBg(perfilId: number)     { return `rgba(${this.perfilRgb(perfilId)},.1)`; }
  perfilBorder(perfilId: number) { return `rgba(${this.perfilRgb(perfilId)},.25)`; }

  private perfilRgb(perfilId: number) {
    if (!perfilId) return '100,116,139';
    return this.PALETA[perfilId % this.PALETA.length];
  }

  formatarDataAcesso(data: string | undefined | null): string {
    if (!data) return 'Nunca';
    try {
      const d = new Date(data);
      const agora = new Date();
      const diff = agora.getTime() - d.getTime();
      const dias = Math.floor(diff / (1000 * 60 * 60 * 24));

      if (dias === 0) return 'Hoje';
      if (dias === 1) return 'Ontem';
      if (dias < 7) return `Há ${dias} dias`;
      return d.toLocaleDateString('pt-BR');
    } catch {
      return data;
    }
  }

  private showToast(msg: string, type: 'success'|'error') {
    this.toast.set(msg); this.toastType.set(type);
    setTimeout(() => this.toast.set(''), 3000);
  }
}
