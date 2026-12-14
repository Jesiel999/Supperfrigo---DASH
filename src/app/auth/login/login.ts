import { Component, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { mensagemErroApi } from '../../shared/services/mensagem-erro-api';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <div class="login-bg">
      <div class="glow glow-1"></div>
      <div class="glow glow-2"></div>

      <div class="login-card">
        <!-- Logo -->
        <div class="logo">
          <div class="logo-icon"><img class="logo-wkg" src="favicon-192x192.png"/></div>
          <span class="logo-text"><em>Coruja</em></span>
        </div>

        @if (modo() === 'login') {
        <h1 class="title">Bem-vindo de volta</h1>
        <p class="subtitle">Faça login para acessar</p>
        @if (mensagem()) { <p class="alert-status" role="status">{{ mensagem() }}</p> }

        <!-- Form -->
        <form class="form" (ngSubmit)="onSubmit()">

          <div class="field">
            <label class="label" for="login-usuario">E-mail ou usuário</label>
            <div class="input-wrap" [class.focused]="focusUser">
              <span class="input-icon">👤</span>
              <input
                class="input"
                type="text"
                id="login-usuario"
                placeholder="seu.email@empresa.com.br"
                autocapitalize="none"
                [(ngModel)]="username"
                name="username"
                autocomplete="username"
                (focus)="focusUser = true"
                (blur)="focusUser = false"
                required
              />
            </div>
          </div>

          <div class="field">
            <label class="label">Senha</label>
            <div class="input-wrap" [class.focused]="focusPass">
              <span class="input-icon">🔑</span>
              <input
                class="input"
                [type]="showPass() ? 'text' : 'password'"
                placeholder="••••••••"
                [(ngModel)]="password"
                name="password"
                autocomplete="current-password"
                (focus)="focusPass = true"
                (blur)="focusPass = false"
                required
              />
              <button type="button" class="toggle-pass"
                      (click)="showPass.set(!showPass())">
                {{ showPass() ? '🙈' : '👁️' }}
              </button>
            </div>
          </div>

          @if (erro()) {
            <div class="alert-error">
              ⚠️ {{ erro() }}
            </div>
          }

          <button type="submit" class="btn-login" [disabled]="carregando()">
            @if (carregando()) {
              <span class="spinner"></span> Entrando…
            } @else {
              Entrar no sistema
            }
          </button>

        </form>
        <button type="button" class="link" (click)="mudarModo('recuperar')">Esqueci minha senha</button>
        } @else {
          <h1 class="title">{{ modo() === 'recuperar' ? 'Recuperar senha' : 'Definir senha' }}</h1>
          <p class="subtitle">{{ modo() === 'recuperar'
            ? 'Informe o e-mail cadastrado no Coruja.'
            : 'Crie uma senha para acessar sua conta.' }}</p>
          <form class="form" #formSenha="ngForm" (ngSubmit)="enviarFormularioSenha()">
            @if (modo() === 'recuperar') {
              <label class="field label">E-mail
                <input class="input-wrap input-senha" type="email" name="email" autocomplete="email"
                  [(ngModel)]="email" required email>
              </label>
            } @else {
              <label class="field label">Nova senha
                <input class="input-wrap input-senha" type="password" name="novaSenha"
                  autocomplete="new-password" minlength="8" maxlength="128" [(ngModel)]="novaSenha" required>
              </label>
              <label class="field label">Confirmar senha
                <input class="input-wrap input-senha" type="password" name="confirmacao"
                  autocomplete="new-password" minlength="8" maxlength="128" [(ngModel)]="confirmacao" required>
              </label>
            }
            @if (erro()) { <p class="alert-error" role="alert">{{ erro() }}</p> }
            @if (mensagem()) { <p class="alert-status" role="status">{{ mensagem() }}</p> }
            <button type="submit" class="btn-login" [disabled]="carregando() || formSenha.invalid">
              {{ modo() === 'recuperar' ? 'Enviar link' : 'Salvar nova senha' }}
            </button>
          </form>
          <button type="button" class="link" [disabled]="carregando()" (click)="mudarModo('login')">Voltar ao login</button>
        }

        <p class="footer-text">
          Coruja © {{ ano }}
        </p>
      </div>
    </div>
  `,
  styles: [`
    .login-bg {
      min-height: 100vh;
      background: var(--bg);
      display: flex; align-items: center; justify-content: center;
      position: relative; overflow: hidden;
    }

    .glow {
      position: absolute; border-radius: 50%; filter: blur(100px); opacity: .18; pointer-events: none;
    }
    .glow-1 { width: 500px; height: 500px; background: var(--accent); top: -150px; left: -100px; }
    .glow-2 { width: 400px; height: 400px; background: var(--info); bottom: -100px; right: -80px; }

    .login-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 44px 40px;
      width: 100%; max-width: 420px;
      position: relative; z-index: 1;
      box-shadow: 0 24px 80px var(--shadow-color);
    }

    .logo {
      display: flex; align-items: center; gap: 10px;
      margin-bottom: 28px;
    }
    .logo-icon {
      width: 38px; height: 38px; border-radius: 10px;
      background: linear-gradient(135deg,#0f0560, #000000);
      display: flex; align-items: center; justify-content: center; font-size: 18px;
    }
    .logo-wkg{
      width: 32px; height: 32px;
    }
    .logo-text {
      font-family: 'Syne', sans-serif; font-weight: 800; font-size: 20px;
    }
    .logo-text em { color: var(--accent); font-style: normal; }

    .title    { font-family: 'Syne',sans-serif; font-size: 22px; font-weight: 800; margin-bottom: 6px; }
    .subtitle { color: var(--muted); font-size: 13.5px; margin-bottom: 32px; }

    .form { display: flex; flex-direction: column; gap: 18px; }

    .field { display: flex; flex-direction: column; gap: 7px; }
    .label { font-size: 12.5px; font-weight: 600; color: var(--muted); letter-spacing: .3px; }

    .input-wrap {
      display: flex; align-items: center;
      background: var(--card); border: 1px solid var(--border);
      border-radius: 10px; padding: 0 14px;
      transition: border-color .2s, box-shadow .2s;
    }
    .input-wrap.focused {
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-soft);
    }
    .input-icon { font-size: 14px; margin-right: 10px; flex-shrink: 0; }

    .input {
      flex: 1; background: transparent; border: none; outline: none;
      color: var(--text); font-size: 14px; font-family: 'Outfit',sans-serif;
      padding: 12px 0;
    }
    .input::placeholder { color: var(--muted); }

    .toggle-pass {
      background: none; border: none; cursor: pointer;
      font-size: 14px; padding: 0; line-height: 1;
    }

    .alert-error {
      background: color-mix(in srgb, var(--neg) 12%, transparent); border: 1px solid color-mix(in srgb, var(--neg) 30%, transparent);
      color: var(--neg); font-size: 13px; padding: 10px 14px; border-radius: 8px;
    }
    .alert-status { color: var(--text); font-size: 13px; line-height: 1.45; }
    .input-senha { padding: 12px; color: var(--text); min-width: 0; }
    .input-senha:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    .link { border: 0; background: none; color: var(--accent); padding: 0;
      margin-top: 16px; font: inherit; font-size: 13px; text-decoration: underline; cursor: pointer; }

    .btn-login {
      background: var(--accent);
      border: none; border-radius: 10px; color: var(--accent-contrast);
      font-size: 14px; font-weight: 600; font-family: 'Outfit',sans-serif;
      padding: 13px; cursor: pointer; display: flex; align-items: center;
      justify-content: center; gap: 8px; margin-top: 4px;
      transition: opacity .2s, transform .2s;
    }
    .btn-login:hover:not(:disabled) { opacity: .9; transform: translateY(-1px); }
    .btn-login:disabled { opacity: .5; cursor: not-allowed; }

    .spinner {
      width: 16px; height: 16px; border: 2px solid rgba(255,255,255,.3);
      border-top-color: white; border-radius: 50%;
      animation: spin .7s linear infinite; display: inline-block;
    }
    @keyframes spin { to { transform: rotate(360deg); } }

    .footer-text { text-align: center; font-size: 11.5px; color: var(--muted); margin-top: 28px; }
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
  focusUser  = false;
  focusPass  = false;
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
