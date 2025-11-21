// Caminho: src/app/services/cart.service.ts
// (Crie esta pasta e arquivo)

import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

// 1. Interface para definir a "forma" do item (TypeScript)
export interface CartItem {
  id: number;
  type: 'smartwatch' | 'accessory' | string; // Use tipos mais específicos se possível
  title: string;
  price: number;
  image: string | null;
  quantity: number;
}

@Injectable({
  providedIn: 'root' // Singleton: Disponível em toda a aplicação
})
export class CartService {
  
  // 2. O 'BehaviorSubject' é o nosso "estado" reativo.
  // Ele armazena a lista atual de itens e notifica os "assinantes" (subscribers).
  private itemsSubject = new BehaviorSubject<CartItem[]>([]);
  
  // 3. Este é o Observable público que os componentes irão "assistir" (assinar).
  // Ninguém fora do serviço pode "empurrar" (next) novos valores para ele.
  public items$: Observable<CartItem[]> = this.itemsSubject.asObservable();
  
  // 4. Observable derivado para o subtotal (similar ao 'useMemo')
  public subtotal$: Observable<number> = this.items$.pipe(
    map(items => items.reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0))
  );

  constructor() {
    // 5. Ao iniciar o serviço, carregamos o carrinho do localStorage
    const storedCart = localStorage.getItem('cart');
    if (storedCart) {
      this.itemsSubject.next(JSON.parse(storedCart));
    }
  }

  // --- Métodos de Ação (Substituem os 'utils') ---

  public updateQty(id: number, type: string, newQuantity: number | string): void {
    const qty = Number(newQuantity);
    if (isNaN(qty) || qty < 1) return; // Validação

    const currentItems = this.getCurrentItems(); // Pega o valor atual
    const updatedItems = currentItems.map(item =>
      (item.id === id && item.type === type) ? { ...item, quantity: qty } : item
    );
    
    // 6. Atualiza o estado e salva no localStorage
    this.commitUpdates(updatedItems);
  }

  public removeItem(id: number, type: string): void {
    const currentItems = this.getCurrentItems();
    const updatedItems = currentItems.filter(item =>
      !(item.id === id && item.type === type)
    );
    this.commitUpdates(updatedItems);
  }

  // (Substitui 'getCart()')
  public getCurrentItems(): CartItem[] {
    // Retorna o valor "agora" (snapshot) do BehaviorSubject
    return this.itemsSubject.getValue();
  }

  // (Substitui 'setCheckoutItems()')
  public setCheckoutItems(items: CartItem[]): void {
    // O checkout geralmente usa sessionStorage, pois é temporário para a sessão
    sessionStorage.setItem('checkoutItems', JSON.stringify(items));
  }

  // --- Métodos Privados ---

  private commitUpdates(items: CartItem[]): void {
    // 1. Salva no localStorage
    localStorage.setItem('cart', JSON.stringify(items));
    // 2. "Publica" a nova lista para todos os componentes assinados
    this.itemsSubject.next(items);
  }
}