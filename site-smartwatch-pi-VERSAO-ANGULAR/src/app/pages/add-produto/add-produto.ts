// Caminho: src/app/pages/add-produto/add-produto.ts

import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms'; // 1. Necessário para [(ngModel)]
import { firstValueFrom } from 'rxjs'; // 2. Para usar async/await com HttpClient

// 3. Componentes e Serviços

// 5. Lógica de Negócios (Abordagem "React" - Ver Análise Crítica)
import { isAdminEmail, API_BASE_URL } from '../../utils/config';

@Component({
  selector: 'app-add-produto',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule // 1. Importa o Template-Driven Forms
  ],
  templateUrl: './add-produto.html',
  styleUrls: ['./add-produto.css']
})
export class AddProdutoComponent implements OnInit {

  // 1. Substituição dos 'useState' por propriedades de classe
  public title = '';
  public price = ''; // Mantido como string para o input
  public category = 'Smartwatch';
  public description = '';
  public sku = '';
  public quantity = ''; // Mantido como string para o input
  public slug = '';
  public stockStatus = '';
  public images: string[] = []; // Armazenará os data URLs (base64)
  public colors: string[] = [];
  public selectedColor = '#4a4a4a';

  // 2. Propriedades de Rota
  public isAdminRoute = false;
  public isAdminAccessories = false;

  // 3. Injeção de Dependência (O "jeito Angular")
  constructor(
    private router: Router,
    private http: HttpClient
  ) {
    // Lógica do 'useLocation' (executada antes do ngOnInit)
    this.isAdminRoute = this.router.url.startsWith('/admin');
    this.isAdminAccessories = this.isAdminRoute && this.router.url.includes('/admin/accessories');
    
    // Define a categoria padrão com base na rota
    this.category = this.isAdminAccessories ? 'Pulseira' : 'Smartwatch';
  }

  // 4. Lógica de Autorização (Substituição do 'useEffect' de auth)
  ngOnInit(): void {
    if (this.isAdminRoute) {
      // No React: "Admin layout já faz o gate"
      // Em Angular: Isso seria um CanActivate Guard (ver análise)
      return;
    }
    
    // Lógica de verificação (ANTI-PADRÃO: ver análise)
    try {
      const usuarioLogado = JSON.parse(localStorage.getItem('usuarioLogado') || 'null');
      if (!usuarioLogado || !isAdminEmail(usuarioLogado.email)) {
        alert('Acesso negado. Área restrita para administradores.');
        this.router.navigate(['/']);
      }
    } catch (e) {
      alert('Erro de autenticação.');
      this.router.navigate(['/']);
    }
  }

  // 5. Métodos para Estado Derivado (Substituição dos 'useEffect' de [title] e [quantity])
  // (Estes métodos são chamados pelo template)
  updateSlug(): void {
    this.slug = this.title.toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  }

  updateStockStatus(): void {
    const qty = parseInt(this.quantity, 10);
    if (!isNaN(qty)) {
      this.stockStatus = qty > 0 ? "Em estoque" : "Fora de estoque";
    } else {
      this.stockStatus = "Status inválido";
    }
  }

  // 6. Manipuladores de Imagens (Lógica JS Pura)
  handleImageUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;

    const files = Array.from(input.files);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (e: ProgressEvent<FileReader>) => {
        if (e.target?.result) {
          // Adiciona o resultado (base64) ao array
          this.images.push(e.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    });
  }

  removeImage(index: number): void {
    this.images.splice(index, 1); // .splice() é mais eficiente que .filter() para remover por índice
  }

  // 7. Manipuladores de Cores (Lógica JS Pura)
  addColor(): void {
    if (this.selectedColor && !this.colors.includes(this.selectedColor)) {
      this.colors.push(this.selectedColor);
    }
  }

  removeColor(colorToRemove: string): void {
    this.colors = this.colors.filter(color => color !== colorToRemove);
  }

  // 8. Submit do Formulário (async/await com 'firstValueFrom')
  async handleSubmit(): Promise<void> {
    // event.preventDefault() é implícito com (ngSubmit)
    
    const defaultImage = this.getRandomDefaultImage();
    const newProduct = {
      title: this.title,
      price: parseFloat(this.price),
      category: this.category,
      description: this.description,
      sku: this.sku,
      slug: this.slug,
      stockStatus: this.stockStatus,
      quantity: parseInt(this.quantity, 10),
      images: this.images.length > 0 ? this.images : [defaultImage],
      colors: this.colors,
    };

    try {
      const base = API_BASE_URL;
      const endpoint = this.isAdminAccessories ? 'accessories' : 'products';
      
      // 'firstValueFrom' converte o Observable em Promise (similar ao axios)
      await firstValueFrom(this.http.post(`${base}/${endpoint}`, newProduct));

      // Lógica de sucesso
      if (!this.isAdminRoute) alert('Produto adicionado com sucesso!');
      
      if (this.isAdminRoute) {
        const route = this.isAdminAccessories ? '/admin/accessories' : '/admin/products';
        this.router.navigate([route]);
      } else {
        this.router.navigate(['/smartwatch']);
      }

    } catch (error) {
      console.error('Erro ao conectar com o servidor:', error);
      if (!this.isAdminRoute) alert('Não foi possível conectar ao servidor.');
    }
  }

  private getRandomDefaultImage(): string {
    const candidates = [
      '/images-home/image1.png',
      '/images-home/image2.png',
      '/images-home/image3.png',
      '/images-home/image4.png',
      '/images-home/image5.png'
    ];
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx];
  }
}