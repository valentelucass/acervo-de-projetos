import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { map } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';

export const authGuard = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.currentUser$.pipe(
    map(user => {
      if (user) {
        return true;
      }
      router.navigate(['/login']);
      return false;
    })
  );
};

export const adminGuard = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.isAdmin$.pipe(
    map(isAdmin => {
      console.log('Admin Guard - isAdmin:', isAdmin);
      const currentUser = authService.getCurrentUser();
      console.log('Admin Guard - currentUser:', currentUser);
      
      if (isAdmin) {
        return true;
      }
      
      console.warn('Acesso negado ao admin. Redirecionando para home.');
      router.navigate(['/']);
      alert('Acesso negado. Apenas administradores podem acessar esta área.');
      return false;
    })
  );
};
