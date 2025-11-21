// Caminho: src/app/pages/smartwatch/smartwatch.ts

import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule, CurrencyPipe } from '@angular/common';

// 3. Importações de Serviços e "Utils"
import { API_BASE_URL } from '../../utils/config';
import { CartService, CartItem } from '../../services/cart.service'; // 4. O "jeito Angular" de lidar com o carrinho

// 5. Interface para os dados do produto
interface Product {
  id: number;
  title: string;
  price: number;
  images?: string[];
  // ...outras propriedades
}

@Component({
  selector: 'app-smartwatch',
  standalone: true,
  imports: [
    CommonModule,     // Para diretivas (*ngIf, *ngFor)
  ],
  providers: [CurrencyPipe], // 6. Para usar o pipe de moeda no template
  templateUrl: './smartwatch.html',
  styleUrls: ['./smartwatch.css']
})
export class SmartWatchComponent implements OnInit {

  // 1. Substitutos do useState
  public products: Product[] = [];
  public loading = true;
  public error: string | null = null;
  public currentPage = 1;
  public readonly productsPerPage = 16;

  // 2. Substitutos para valores computados (Getters)
  public get totalPages(): number {
    return Math.ceil(this.products.length / this.productsPerPage);
  }
  public get startIndex(): number {
    return (this.currentPage - 1) * this.productsPerPage;
  }
  public get endIndex(): number {
    return this.startIndex + this.productsPerPage;
  }
  public get currentProducts(): Product[] {
    // A lógica de paginação (slice) acontece aqui
    return this.products.slice(this.startIndex, this.endIndex);
  }
  public get currentEndIndex(): number {
    // Para o texto "Mostrando X-Y de Z"
    return Math.min(this.endIndex, this.products.length);
  }

  // 3. Injeção de Dependência
  constructor(
    private http: HttpClient,
    private cartService: CartService
  ) {}

  // 4. Substituição do useEffect (Ciclo de Vida)
  ngOnInit(): void {
    const base = API_BASE_URL;
    // O componente ainda está chamando o http, o que é um anti-padrão.
    // Veja a análise crítica.
    this.http.get<Product[]>(`${base}/products`)
      .subscribe({
        next: (data) => {
          this.products = Array.isArray(data) ? data : [];
        },
        error: (err) => {
          this.error = err.message;
          console.warn('Erro ao carregar produtos:', err.message);
          this.products = [];
        },
        complete: () => {
          this.loading = false;
        }
      });
  }

  // 5. Substitutos dos Event Handlers
  handlePageChange(pageNumber: number | string): void {
    if (typeof pageNumber === 'string') {
      return; // Clicou em '...'
    }
    
    this.currentPage = pageNumber;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  handleAddToCart(product: Product): void {
    const rawImage = (product.images && product.images[0]) || null;
    const image = this.resolveImage(rawImage);
    const cartItem: CartItem = {
      id: product.id,
      title: product.title ?? 'Item sem nome',
      price: product.price,
      image,
      type: 'product',
      quantity: 1
    };
    
    // 6. Delega a lógica ao serviço
    this.cartService.addItem(cartItem, 1);
    alert('Adicionado ao carrinho');
  }

  public resolveImage(img: string | null | undefined): string | null {
    if (!img) return null;
    if (img.startsWith('data:image')) return img;
    if (img.startsWith('/images-home/')) return `assets${img}`; // '/images-home/x.png' -> 'assets/images-home/x.png'
    return img;
  }

  // 7. Lógica de UI (getPageNumbers) - Tradução direta
  getPageNumbers(): (number | string)[] {
    const pageNumbers: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (this.totalPages <= maxVisiblePages) {
      for (let i = 1; i <= this.totalPages; i++) pageNumbers.push(i);
    } else {
      if (this.currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pageNumbers.push(i);
        pageNumbers.push('...');
        pageNumbers.push(this.totalPages);
      } else if (this.currentPage >= this.totalPages - 2) {
        pageNumbers.push(1);
        pageNumbers.push('...');
        for (let i = this.totalPages - 3; i <= this.totalPages; i++) pageNumbers.push(i);
      } else {
        pageNumbers.push(1);
        pageNumbers.push('...');
        for (let i = this.currentPage - 1; i <= this.currentPage + 1; i++) pageNumbers.push(i);
        pageNumbers.push('...');
        pageNumbers.push(this.totalPages);
      }
    }
    return pageNumbers;
  }
  
  // 8. Otimização do *ngFor (equivalente ao 'key' do React)
  trackById(index: number, product: Product): number {
    return product.id;
  }
}