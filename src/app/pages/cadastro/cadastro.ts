// Caminho: src/app/pages/cadastro/cadastro.ts

import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
// 1. Importações cruciais para formulários reativos
import { 
  ReactiveFormsModule, 
  FormBuilder, 
  Validators, 
  FormGroup,
  AbstractControl,
  ValidationErrors
} from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

// 3. Componentes e o novo Serviço
import { HeaderComponent } from '../../components/header/header';
import { FooterComponent } from '../../components/footer/footer';
import { AuthService, NewUser } from '../../services/auth.service'; // 4. Importa o serviço

// 5. Validador customizado (fora da classe ou estático)
// Compara se dois campos do formulário são iguais
function passwordMatchValidator(control: AbstractControl): ValidationErrors | null {
  const password = control.get('password');
  const confirmPassword = control.get('confirmPassword');

  if (password && confirmPassword && password.value !== confirmPassword.value) {
    // Retorna um objeto de erro
    return { 'passwordMismatch': true };
  }
  // Retorna null se a validação passar
  return null;
}

@Component({
  selector: 'app-cadastro',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule, // 1. Adicionado
    HeaderComponent,
    FooterComponent
  ],
  templateUrl: './cadastro.html',
  styleUrls: ['./cadastro.css']
})
export class CadastroComponent implements OnInit {

  // 6. ÚNICA propriedade para todo o estado do formulário
  public registerForm!: FormGroup; // '!' indica que será inicializado no ngOnInit

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    // 9. Inicializa o formulário com o FormBuilder
    this.registerForm = this.fb.group({
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      companyName: [''], // Opcional, sem validadores
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      confirmPassword: ['', [Validators.required]]
    }, {
      // 10. Adiciona o validador customizado ao GRUPO do formulário
      validators: passwordMatchValidator
    });
  }

  // 11. Getter para facilitar o acesso aos controles no HTML (opcional, mas útil)
  get f() {
    return this.registerForm.controls;
  }

  // 12. Lógica de Submit
  async handleSubmit(): Promise<void> {
    
    // 13. O formulário reativo já "sabe" se é inválido
    if (this.registerForm.invalid) {
      console.warn('Formulário inválido. Corrija os erros.');
      // Marca todos os campos como "tocados" para exibir as mensagens de erro
      this.registerForm.markAllAsTouched();
      return;
    }

    // 14. O valor já é um objeto limpo
    // Desestruturamos para remover o 'confirmPassword' antes de enviar à API
    const formValue = this.registerForm.value;
    const { confirmPassword, ...newUser } = formValue;

    try {
      // 15. A lógica de API está no serviço!
      const user = await firstValueFrom(this.authService.register(newUser));
      
      console.log('Cadastro realizado com sucesso!', user);
      alert('Cadastro realizado com sucesso!');
      this.router.navigate(['/login']);

    } catch (error) {
      console.error('Erro na comunicação com o servidor:', error);
      alert('Não foi possível realizar o cadastro. Tente novamente.');
    }
  }
}