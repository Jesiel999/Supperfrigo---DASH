import { Component, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import { IconComponent } from '../../shared/components/icon/icon';
import { ThemeToggleComponent } from '../../shared/components/theme-toggle/theme-toggle';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, IconComponent, ThemeToggleComponent],
  template: `
    <div class="login-bg">
      <div class="login-top"><app-theme-toggle /></div>
      <main class="login-card">
        <div class="logo">
          <img src="favicon-192x192.png" width="40" height="40" alt="" />
          Coruja
        </div>

        @if (modo() === 'login') {
        <h1 class="title">Bem-vindo de volta</h1>
        <p class="subtitle">Entre com sua conta para acessar o Coruja.</p>
        @if (mensagem()) { <p class="alert-status" role="status">{{ mensagem() }}</p> }

        <!-- Form -->
        <form class="form" (ngSubmit)="onSubmit()">

          <div class="field">
            <label class="label" for="login-usuario">E-mail ou usuário</label>
            <div class="input-wrap">
              <app-icon name="👤" />
              <input
                class="input"
                type="text"
                id="login-usuario"
                placeholder="seu.email@empresa.com.br"
                autocapitalize="none"
                [(ngModel)]="username"
                name="username"
                autocomplete="username"
                required
              />
            </div>
          </div>

          <div class="field">
            <label class="label" for="login-senha">Senha</label>
            <div class="input-wrap">
              <app-icon name="🔐" />
              <input
                class="input"
                id="login-senha"
                [type]="showPass() ? 'text' : 'password'"
                placeholder="••••••••"
                [(ngModel)]="password"
                name="password"
                autocomplete="current-password"
                required
              />
              <button type="button" class="toggle-pass"
                      [attr.aria-label]="showPass() ? 'Ocultar senha' : 'Mostrar senha'"
                      (click)="showPass.set(!showPass())">
                <app-icon [name]="showPass() ? 'hidden' : 'eye'" />
              </button>
            </div>
          </div>

          @if (erro()) {
            <div class="alert-error" role="alert">
              {{ erro() }}
            </div>
          }

          <button type="submit" class="btn-login" [disabled]="carregando()">
            @if (carregando()) {
              <span class="spinner"></span> Entrando…
            } @else {
              Entrar no sistema <app-icon name="arrow" />
            }
          </button>

        </form>
        <button type="button" class="link" [disabled]="carregando()" (click)="mudarModo('recuperar')">Esqueci minha senha</button>
        } @else {
          <h1 class="title">{{ modo() === 'recuperar' ? 'Recuperar senha' : 'Definir senha' }}</h1>
          <p class="subtitle">{{ modo() === 'recuperar'
            ? 'Informe o e-mail cadastrado no Coruja.'
            : 'Crie uma senha para acessar sua conta.' }}</p>
          <form class="form" #formSenha="ngForm" (ngSubmit)="enviarFormularioSenha()">
            @if (modo() === 'recuperar') {
              <label class="field label">E-mail
                <input class="input-wrap input-senha" type="email" name="email" autocomplete="email"
                  [(ngModel)]="email" required email #endereco="ngModel" placeholder="seu.email@empresa.com.br">
                @if (endereco.touched && endereco.invalid) {
                  <span class="invalid" role="alert">Informe um e-mail válido.</span>
                }
              </label>
            } @else {
              <label class="field label">Nova senha
                <input class="input-wrap input-senha" type="password" name="novaSenha"
                  autocomplete="new-password" minlength="8" maxlength="128" [(ngModel)]="novaSenha" required aria-describedby="regra-senha">
                <span id="regra-senha" class="hint">Use de 8 a 128 caracteres.</span>
              </label>
              <label class="field label">Confirmar senha
                <input class="input-wrap input-senha" type="password" name="confirmacao"
                  autocomplete="new-password" minlength="8" maxlength="128" [(ngModel)]="confirmacao" required #repeticao="ngModel">
                @if (repeticao.touched && confirmacao && novaSenha !== confirmacao) {
                  <span class="invalid" role="alert">As senhas devem ser iguais.</span>
                }
              </label>
            }
            @if (erro()) { <p class="alert-error" role="alert">{{ erro() }}</p> }
            @if (mensagem()) { <p class="alert-status" role="status">{{ mensagem() }}</p> }
            <button type="submit" class="btn-login" [disabled]="carregando() || formSenha.invalid">
              {{ carregando() ? 'Enviando…' : modo() === 'recuperar' ? 'Enviar link' : 'Salvar nova senha' }}
            </button>
          </form>
          <button type="button" class="link" [disabled]="carregando()" (click)="mudarModo('login')">Voltar ao login</button>
        }

      </main>
      <footer>Coruja © {{ ano }}</footer>
    </div>
  `,
  styles: [`
    .login-bg {
      height: 100vh; height: 100dvh; overflow: auto; display: flex; flex-direction: column;
      align-items: center; gap: 24px; padding: var(--page-gutter);
      background: radial-gradient(ellipse at 50% 40%, var(--surface), var(--bg) 72%);
    }
    .login-top { align-self: flex-end; }
    .login-card {
      margin-block: auto; background: var(--surface); border: 1px solid var(--border);
      border-radius: 18px; width: min(100%, 430px); padding: clamp(22px, 5vw, 38px);
      box-shadow: var(--shadow-popover);
    }
    .logo { display: flex; align-items: center; gap: 10px; margin-bottom: 30px;
      font: 800 19px var(--font-heading); color: var(--accent); }
    .logo img { padding: 3px; background: var(--brand-bg); border-radius: 11px; }
    .subtitle { color: var(--muted); font-size: 14px; margin: 6px 0 26px; line-height: 1.45; }
    .form, .field { display: flex; flex-direction: column; gap: 18px; }
    .field { gap: 7px; min-width: 0; }
    .label { font-size: 14px; font-weight: 500; }
    .input-wrap {
      display: flex; align-items: center; gap: 10px; padding: 0 12px; min-height: 46px; color: var(--muted);
      background: var(--card); border: 1px solid var(--control-border); border-radius: var(--radius-control);
      transition: border-color .15s, box-shadow .15s;
    }
    .input-wrap:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); outline: none; }
    app-icon { font-size: 18px; }
    .input, .input-senha { color: var(--text); min-width: 0; width: 100%; font-size: 15px; }
    .input { flex: 1; background: transparent; border: none; outline: none; padding: 12px 0; }
    input::placeholder { color: var(--muted); opacity: 1; }
    button { border: none; cursor: pointer; background: none; color: var(--accent); border-radius: var(--radius-control); }
    .toggle-pass { color: var(--muted); margin-right: -8px; width: 38px; height: 38px; display: grid; place-items: center; }
    .toggle-pass:hover { color: var(--text); background: var(--tint-2); }
    .alert-error, .alert-status {
      background: color-mix(in srgb, currentColor 8%, transparent);
      border: 1px solid color-mix(in srgb, currentColor 35%, transparent);
      font-size: 14px; padding: 10px 12px; border-radius: var(--radius-control); line-height: 1.45; overflow-wrap: anywhere;
    }
    .alert-error, .invalid { color: var(--neg); }
    .alert-status { color: var(--pos); }
    .alert-status + form { margin-top: 16px; }
    .hint, .invalid { font-size: 13px; font-weight: 400; }
    .hint { color: var(--muted); }
    .input-senha.ng-invalid.ng-touched { border-color: var(--neg); }
    .link { display: block; margin: 14px auto 0; min-height: 32px; font-size: 14px; font-weight: 500; }
    .link:hover { text-decoration: underline; }
    .btn-login {
      background: var(--accent); color: var(--accent-contrast); min-height: 46px;
      font-size: 15px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 10px;
      margin-top: 4px; transition: background .15s;
    }
    .btn-login:hover:not(:disabled) { background: var(--accent-hover); }
    button:disabled { opacity: .65; cursor: not-allowed; }
    .spinner {
      width: 16px; height: 16px; border: 2px solid var(--accent-contrast); border-right-color: transparent;
      border-radius: 50%; animation: spin .7s linear infinite;
    }
    footer { color: var(--muted); font-size: 13px; padding-bottom: 8px; }
    @media (max-width: 600px) { .input, .input-senha { font-size: 16px; } }
    @keyframes spin { to { transform: rotate(360deg); } }

  `],
})
export class LoginComponent {
  private readonly auth   = inject(AuthService);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly localizacao = inject(Location);
  private tokenSenha = new URLSearchParams(inject(ActivatedRoute).snapshot.fragment ?? '').get('definir-senha');

  username   = '';
  password   = '';
  email = '';
  novaSenha = '';
  confirmacao = '';
  modo = signal<'login' | 'recuperar' | 'definir'>(this.tokenSenha ? 'definir' : 'login');
  mensagem = signal('');
  showPass   = signal(false);
  carregando = signal(false);
  erro       = signal('');
  ano        = new Date().getFullYear();

  constructor() {
    if (this.tokenSenha) this.localizacao.replaceState('/');
  }

  mudarModo(modo: 'login' | 'recuperar') {
    this.tokenSenha = null;
    this.password = this.novaSenha = this.confirmacao = '';
    this.erro.set('');
    this.mensagem.set('');
    this.email = this.username.includes('@') ? this.username.trim() : '';
    this.modo.set(modo);
  }

  enviarFormularioSenha() {
    if (this.carregando()) return;
    const recuperar = this.modo() === 'recuperar';
    this.erro.set('');
    this.mensagem.set('');
    if (!recuperar && this.novaSenha !== this.confirmacao) {
      this.erro.set('As senhas devem ser iguais.');
      return;
    }
    this.carregando.set(true);
    this.http.post<{ message: string }>(
      `${environment.apiUrl}/auth/${recuperar ? 'recuperar-senha' : 'definir-senha'}`,
      recuperar ? { email: this.email.trim() } : { token: this.tokenSenha, nova_senha: this.novaSenha },
    ).subscribe({
      next: resposta => {
        if (!recuperar) this.mudarModo('login');
        this.mensagem.set(resposta.message);
        this.carregando.set(false);
      },
      error: e => {
        this.erro.set(mensagemErroApi(e, recuperar
          ? 'Não foi possível solicitar a recuperação de senha. Tente novamente.'
          : 'Não foi possível definir a senha. Tente novamente.'));
        this.carregando.set(false);
      },
    });
  }

  onSubmit() {
    if (this.carregando()) return;
    if (!this.username || !this.password) {
      this.erro.set('Preencha usuário e senha.');
      return;
    }
    this.erro.set('');
    this.carregando.set(true);

    this.auth.login({ username: this.username, password: this.password }).subscribe({
      next: () => this.router.navigate(['/home']),
      error: (e: Error) => {
        this.erro.set(e.message);
        this.carregando.set(false);
      },
    });
  }
}
