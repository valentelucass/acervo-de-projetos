import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface CartItem {
  id: number;
  type: 'smartwatch' | 'accessory' | string;
  title: string;
  price: number;
  image: string | null;
  quantity: number;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private itemsSubject = new BehaviorSubject<CartItem[]>([]);
  public items$: Observable<CartItem[]> = this.itemsSubject.asObservable();
  public subtotal$: Observable<number> = this.items$.pipe(
    map(items => items.reduce((acc, i) => acc + (i.price || 0) * (i.quantity || 1), 0))
  );

  constructor() {
    const storedCart = localStorage.getItem('cart');
    if (storedCart) {
      this.itemsSubject.next(JSON.parse(storedCart));
    }
  }

  addItem(item: CartItem, qty: number = 1): void {
    const current = this.getCurrentItems();
    const index = current.findIndex(i => i.id === item.id && i.type === item.type);
    if (index >= 0) {
      const updated = [...current];
      updated[index] = { ...updated[index], quantity: (updated[index].quantity || 0) + qty };
      this.commitUpdates(updated);
    } else {
      this.commitUpdates([...current, { ...item, quantity: qty }]);
    }
  }

  updateQty(id: number, type: string, newQuantity: number | string): void {
    const qty = Number(newQuantity);
    if (isNaN(qty) || qty < 1) return;
    const currentItems = this.getCurrentItems();
    const updatedItems = currentItems.map(item =>
      (item.id === id && item.type === type) ? { ...item, quantity: qty } : item
    );
    this.commitUpdates(updatedItems);
  }

  removeItem(id: number, type: string): void {
    const currentItems = this.getCurrentItems();
    const updatedItems = currentItems.filter(item => !(item.id === id && item.type === type));
    this.commitUpdates(updatedItems);
  }

  getCurrentItems(): CartItem[] {
    return this.itemsSubject.getValue();
  }

  setCheckoutItems(items: CartItem[]): void {
    sessionStorage.setItem('checkoutItems', JSON.stringify(items));
  }

  getCheckoutItems(): CartItem[] {
    try {
      const raw = sessionStorage.getItem('checkoutItems');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  clearCart(): void {
    this.commitUpdates([]);
  }

  clearCheckoutItems(): void {
    sessionStorage.removeItem('checkoutItems');
  }

  private commitUpdates(items: CartItem[]): void {
    localStorage.setItem('cart', JSON.stringify(items));
    this.itemsSubject.next(items);
  }
}