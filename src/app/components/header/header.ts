// Caminho: src/app/components/header/header.ts

import { Component, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';   // 1. Para *ngIf e [class.open]
import { RouterLink } from '@angular/router';     // 2. Para [routerLink]
import { FormsModule } from '@angular/forms';    // 3. Para [(ngModel)] e (ngSubmit)

// 4. Importação da lógica de negócios.
// Esta abordagem (importar uma função solta) é mais comum em React.
// Em Angular, isso idealmente estaria em um 'AuthService' injetado.
import { isAdminEmail } from '../../utils/config'; 

@Component({
  selector: 'app-header', // Nome da tag HTML <app-header>
  standalone: true,
  imports: [
    CommonModule, 
    RouterLink,
    FormsModule   
  ],
  templateUrl: './header.html',
  styleUrls: ['./header.css']
})
export class HeaderComponent {

  // 1. Substituição do 'useState': Propriedades da classe
  public searchOpen = false;
  public searchValue = '';
  public mobileOpen = false;
  public showAdmin = false; // Lógica de admin

  constructor() {
    // 2. Lógica de 'showAdmin' (antes no corpo do componente React)
    // Movida para o construtor para ser executada na inicialização.
    // **ALERTA DE DESIGN:** Esta lógica não deveria estar no componente.
    this.checkAdminStatus();
  }

  private checkAdminStatus(): void {
    try {
      // O acesso direto ao localStorage no componente é um anti-padrão em Angular.
      // Idealmente, um 'AuthService' faria isso.
      const usuarioLogadoRaw = localStorage.getItem('usuarioLogado');
      const usuarioLogado = usuarioLogadoRaw ? JSON.parse(usuarioLogadoRaw) : null;
      this.showAdmin = !!usuarioLogado && isAdminEmail(usuarioLogado.email);
    } catch (e) {
      console.error("Falha ao verificar status de admin:", e);
      this.showAdmin = false;
    }
  }

  // 3. Substituição do 'useEffect': HostListener
  // Ouve eventos globais de forma declarativa.
  @HostListener('window:resize', ['$event'])
  onResize(event: Event): void {
    if (window.innerWidth > 992 && this.mobileOpen) {
      this.mobileOpen = false;
    }
  }

  // 4. Substituição dos Event Handlers: Métodos da classe
  toggleSearch(): void {
    this.searchOpen = !this.searchOpen;
  }

  toggleMobileMenu(): void {
    this.mobileOpen = !this.mobileOpen;
  }

  // O 'click' na navegação mobile agora fecha o menu
  closeMobileMenu(): void {
    this.mobileOpen = false;
  }

  handleSearchSubmit(): void {
    // e.preventDefault() é implícito com (ngSubmit) se type="submit"
    alert(`Você buscou: "${this.searchValue}"`);
    this.searchValue = '';
    this.searchOpen = false;
  }
}
