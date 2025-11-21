// Caminho: src/app/pages/checkout/checkout.ts

import { Component, OnInit } from '@angular/core';
import { CommonModule, CurrencyPipe } from '@angular/common'; // 1. Para *ngIf, *ngFor, | currency
import { Router, RouterLink } from '@angular/router';
// 2. Importações de Formulário Reativo
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';

// 3. Componentes e o Serviço
import { HeaderComponent } from '../../components/header/header';
import { FooterComponent } from '../../components/footer/footer';
import { CartService, CartItem } from '../../services/cart.service';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule, // 4. Módulo de Formulário Reativo
    RouterLink,
    HeaderComponent,
    FooterComponent
  ],
  providers: [CurrencyPipe], // Para o pipe de moeda
  templateUrl: './checkout.html',
  styleUrls: ['./checkout.css']
})
export class CheckoutComponent implements OnInit {

  // 1. Estado dos Itens (carregado no init)
  public items: CartItem[] = [];
  public subtotal = 0;

  // 2. Estado do Formulário (substitui form e errors)
  public checkoutForm!: FormGroup;

  // 3. Estado da UI
  public orderPlaced = false;

  constructor(
    private cartService: CartService,
    private router: Router,
    private fb: FormBuilder, // 4. Injeta o FormBuilder
    private currencyPipe: CurrencyPipe // Para o template
  ) {}

  ngOnInit(): void {
    // 5. Lógica do useEffect para carregar itens
    this.loadItems();
    
    // 6. Lógica do useMemo (calcula subtotal inicial)
    this.subtotal = this.items.reduce((acc, it) => acc + (it.price || 0) * (it.quantity || 1), 0);

    // 7. Lógica de Validação (substitui 'validate()')
    // A validação agora é declarativa, junto com a definição do formulário.
    this.checkoutForm = this.fb.group({
      firstName: ['', [Validators.required]],
      lastName: ['', [Validators.required]],
      companyName: [''],
      country: ['brasil', [Validators.required]],
      address: ['', [Validators.required]],
      city: ['', [Validators.required]],
      district: ['osasco', [Validators.required]],
      // Regex para 8 dígitos, ignorando não-dígitos (como o React fazia)
      cep: ['', [Validators.required, Validators.pattern(/^(?:\D*\d){8}\D*$/)]], 
      // Regex para 10+ dígitos (como o React fazia)
      contact: ['', [Validators.required, Validators.pattern(/^(?:\D*\d){10,}\D*$/)]], 
      email: ['', [Validators.required, Validators.email]],
      additionalInfo: ['']
    });
  }

  // 8. Getter para facilitar o acesso aos controles no HTML
  get f() {
    return this.checkoutForm.controls;
  }

  // 9. Lógica de carregamento de itens (do useEffect)
  private loadItems(): void {
    let list = this.cartService.getCheckoutItems();
    if (list && list.length > 0) {
      this.items = list;
      return;
    }
    
    const cart = this.cartService.getCurrentItems();
    if (!cart || cart.length === 0) {
      alert('Seu carrinho está vazio. Adicione itens para continuar.');
      this.router.navigate(['/carrinho'], { replaceUrl: true });
      return;
    }
    
    this.items = cart;
  }

  // 10. Lógica de Submit (substitui 'placeOrder' e 'validate')
  placeOrder(): void {
    if (this.checkoutForm.invalid) {
      alert('Preencha todos os campos obrigatórios corretamente.');
      // 11. Mostra os erros em todos os campos
      this.checkoutForm.markAllAsTouched(); 
      return;
    }
    
    // Sucesso (simulação de compra)
    this.cartService.clearCart();
    this.cartService.clearCheckoutItems();
    this.orderPlaced = true;
    alert('Compra finalizada! Obrigado pela compra.');
  }

  // 11. Fechar o Modal
  closeModal(): void {
    this.orderPlaced = false;
    // (O React não navegava, apenas fechava o modal)
  }

  // 12. Otimização do *ngFor
  trackItem(index: number, item: CartItem): string {
    return `${item.type}-${item.id}`;
  }

  // 13. Função para formatar (substitui 'formatBRL' importado)
  // O Angular faz isso via 'CurrencyPipe', mas o React usava uma função.
  // Vamos usar o 'CurrencyPipe' injetado para replicar.
  formatBRL(value: number): string {
    return this.currencyPipe.transform(value, 'BRL', 'R$') || 'R$0,00';
  }
}