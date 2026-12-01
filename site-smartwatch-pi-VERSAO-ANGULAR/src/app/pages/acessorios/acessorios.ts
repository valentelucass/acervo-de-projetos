// Caminho: src/app/pages/acessorios/acessorios.ts

import { Component, OnInit } from '@angular/core';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { CommonModule, CurrencyPipe } from '@angular/common';
import { CartService } from '../../services/cart.service';

// 2. Importações de "utils" (Anti-padrão em Angular, mas parte da tradução literal)
import { API_BASE_URL } from '../../utils/config';

// 3. Definição de Interfaces
// (Sempre defina a "forma" dos seus dados em TypeScript)
interface Accessory {
  id: number;
  title?: string;
  name?: string;
  price: number;
  images?: string[];
  // ...outras propriedades que a API possa retornar
}

interface CartItem {
  id: number;
  title: string;
  price: number;
  image: string | null;
  type: string;
}

@Component({
  selector: 'app-acessorios',
  standalone: true,
  imports: [
    CommonModule,
    HttpClientModule
  ],
  // 4. CurrencyPipe será usado no template
  providers: [CurrencyPipe], 
  templateUrl: './acessorios.html',
  styleUrls: ['./acessorios.css']
})
export class AcessoriosComponent implements OnInit {

  // 1. Substitutos do useState
  public items: Accessory[] = [];
  public loading = true;
  public error: string | null = null;
  public currentPage = 1;
  public readonly itemsPerPage = 16;

  // 2. Substitutos para valores computados (usando getters)
  public get totalPages(): number {
    return Math.ceil(this.items.length / this.itemsPerPage);
  }
  public get startIndex(): number {
    return (this.currentPage - 1) * this.itemsPerPage;
  }
  public get endIndex(): number {
    return this.startIndex + this.itemsPerPage;
  }
  // Valor a ser exibido (para evitar Math.min no template)
  public get currentEndIndex(): number {
    return Math.min(this.endIndex, this.items.length);
  }
  public get currentItems(): Accessory[] {
    return this.items.slice(this.startIndex, this.endIndex);
  }

  // 3. Injeção de Dependência (O "jeito Angular")
  // Em vez de importar o 'axios' globalmente, injetamos o 'HttpClient'.
  constructor(private http: HttpClient, private cartService: CartService) {
    // Nota: 'toast' e 'addItem' são problemáticos. Veja a análise.
  }

  // 4. Substituição do useEffect (Ciclo de Vida)
  ngOnInit(): void {
    const base = API_BASE_URL;
    this.http.get<Accessory[]>(`${base}/accessories`)
      .subscribe({ // 'subscribe' é o equivalente ao '.then()/.catch()/.finally()' do React
        next: (data) => {
          this.items = Array.isArray(data) ? data : [];
        },
        error: (err) => {
          this.error = err.message;
          console.warn('Erro ao carregar acessórios:', err.message);
          this.items = [];
        },
        complete: () => {
          this.loading = false;
        }
      });
  }

  // 5. Substitutos dos Event Handlers
  handlePageChange(pageNumber: number | string): void {
    // A lógica de '...' pode enviar uma string
    if (typeof pageNumber === 'string') {
      return; // Não faz nada se clicar em '...'
    }
    
    this.currentPage = pageNumber;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  handleAddToCart(item: Accessory): void {
    const rawImage = (item.images && item.images[0]) || null;
    const image = this.resolveImage(rawImage);
    const cartItem: CartItem = {
      id: item.id,
      title: (item.title || item.name) ?? 'Item sem nome',
      price: item.price,
      image,
      type: 'accessory'
    };
    this.cartService.addItem(cartItem as any, 1);
    alert('Adicionado ao carrinho');
  }

  public resolveImage(img: string | null | undefined): string | null {
    if (!img) return null;
    if (img.startsWith('data:image')) return img;
    if (img.startsWith('/images-home/')) return `assets${img}`;
    return img;
  }

  // 7. Lógica de UI (getPageNumbers)
  // Esta lógica é complexa e idealmente sairia do componente,
  // mas esta é a tradução literal.
  getPageNumbers(): (number | string)[] {
    const pageNumbers: (number | string)[] = [];
    const maxVisiblePages = 5;

    if (this.totalPages <= maxVisiblePages) {
      for (let i = 1; i <= this.totalPages; i++) {
        pageNumbers.push(i);
      }
    } else {
      if (this.currentPage <= 3) {
        for (let i = 1; i <= 4; i++) pageNumbers.push(i);
        pageNumbers.push('...');
        pageNumbers.push(this.totalPages);
      } else if (this.currentPage >= this.totalPages - 2) {
        pageNumbers.push(1);
        pageNumbers.push('...');
        for (let i = this.totalPages - 3; i <= this.totalPages; i++) {
          pageNumbers.push(i);
        }
      } else {
        pageNumbers.push(1);
        pageNumbers.push('...');
        for (let i = this.currentPage - 1; i <= this.currentPage + 1; i++) {
          pageNumbers.push(i);
        }
        pageNumbers.push('...');
        pageNumbers.push(this.totalPages);
      }
    }
    return pageNumbers;
  }

  trackById(index: number, item: Accessory): number {
    return item.id;
  }
}