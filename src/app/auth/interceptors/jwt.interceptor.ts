import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService, VALIDAR_NOVO_TOKEN } from '../services/auth.service';

export const jwtInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url === `${environment.apiUrl}/auth/login` || req.context.get(VALIDAR_NOVO_TOKEN)) return next(req);

  const auth  = inject(AuthService);
  const sessionToken = auth.token();
  const token = auth.getToken();
  if (sessionToken && !token) auth.logout();

  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && sessionToken && auth.token() === sessionToken) {
        auth.logout();
      }
      return throwError(() => err);
    })
  );
};
