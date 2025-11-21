// Caminho: src/app/pages/login/login.ts

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms'; // 1. Formulário Reativo
import { Observable } from 'rxjs';

// 2. Componentes e o Serviço
import { HeaderComponent } from '../../components/header/header';
import { FooterComponent } from '../../components/footer/footer';
import { AuthService, User } from '../../services/auth.service'; // 3. Importa o serviço

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule, // 4. Módulo de formulário
    RouterLink,
    HeaderComponent,
    FooterComponent
  ],
  templateUrl: './login.html',
  styleUrls: ['./login.css']
})
export class LoginPageComponent implements OnInit {

  // 1. Estado do Formulário
  public loginForm!: FormGroup;
  
  // 2. Streams de Estado (conectados ao serviço)
  public currentUser$!: Observable<User | null>;
  public isAdmin$!: Observable<boolean>;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    // 4. Conecta os Observables do componente aos do serviço
    this.currentUser$ = this.authService.currentUser$;
    this.isAdmin$ = this.authService.isAdmin$;

    // 5. Inicializa o formulário reativo
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
  }
  
  // 6. Delega o login para o serviço
  handleSubmit(): void {
    if (this.loginForm.invalid) {
      console.warn('Formulário inválido. Preencha o e-mail e a senha.');
      return;
    }

    const { email, password } = this.loginForm.value;

    this.authService.login(email, password).subscribe({
      next: (user) => {
        console.log('Login realizado com sucesso!', user);
        this.router.navigate(['/']);
      },
      error: (err) => {
        console.error('Erro no login:', err);
        alert(err.message || 'E-mail ou senha incorretos.');
      }
    });
  }

  // 7. Delega o logout para o serviço
  handleLogout(): void {
    this.authService.logout();
    console.log('Logout realizado com sucesso.');
  }
}