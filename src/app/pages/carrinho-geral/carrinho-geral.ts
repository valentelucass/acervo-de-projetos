// Caminho: src/app/pages/cart/cart.ts

import { Component } from '@angular/core';
import { CommonModule } from '@angular/common'; // Para *ngIf (embora não usado neste HTML)
import { RouterLink } from '@angular/router';     // Para routerLink

// Componentes e o Serviço
import { HeaderComponent } from '../../components/header/header';
import { FooterComponent } from '../../components/footer/footer';
// 1. O componente AINDA precisa do serviço para a lógica de clique
import { CartService, CartItem } from '../../services/cart.service'; 
import { Observable } from 'rxjs';

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    HeaderComponent,
    FooterComponent
  ],
  templateUrl: './carrinho-geral.html',
  styleUrls: ['./carrinho-geral.css']
})
export class CartComponent {
  items$: Observable<CartItem[]>;
  subtotal$: Observable<number>;

  constructor(private cartService: CartService) {
    this.items$ = this.cartService.items$;
    this.subtotal$ = this.cartService.subtotal$;
  }

  handleCheckoutClick(event: Event): void {
    const items = this.cartService.getCurrentItems();
    if (!items || items.length === 0) {
      event.preventDefault();
      alert('Seu carrinho está vazio. Adicione itens para continuar.');
      return;
    }
    try {
      this.cartService.setCheckoutItems(items);
    } catch (err) {
      event.preventDefault();
      alert('Não foi possível preparar o checkout. Tente novamente.');
    }
  }

  handleQtyChange(id: number, type: string, e: Event): void {
    const target = e.target as HTMLInputElement;
    const newQty = Number(target.value || 1);
    this.cartService.updateQty(id, type, newQty);
  }

  handleRemove(id: number, type: string): void {
    this.cartService.removeItem(id, type);
  }

  trackCartItem(index: number, item: CartItem): string {
    return `${item.type}-${item.id}`;
  }

  displayImage(item: CartItem): string {
    const img = item.image || '';
    if (!img) return 'assets/images-home/image1.png';
    if (img.startsWith('data:image')) return img;
    if (img.startsWith('/images-home/')) return `assets${img}`;
    return img;
  }
}