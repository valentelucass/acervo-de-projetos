import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { API_BASE_URL } from '../../../../utils/config';

@Component({
  selector: 'admin-accessories-index',
  standalone: true,
  imports: [CommonModule, RouterLink, HttpClientModule],
  templateUrl: './index.html',
  styleUrls: ['./index.css'],
})
export class Index implements OnInit {
  items: any[] = [];
  loading = false;
  error = '';

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.loading = true;
    this.http.get<any[]>(`${API_BASE_URL}/accessories`).subscribe({
      next: (data) => {
        this.items = Array.isArray(data) ? data : [];
        this.loading = false;
      },
      error: () => {
        this.error = 'Falha ao carregar acessórios.';
        this.loading = false;
      }
    });
  }

  remove(id: string): void {
    this.http.delete(`${API_BASE_URL}/accessories/${id}`).subscribe({
      next: () => {
        this.items = this.items.filter(i => String(i.id) !== String(id));
      },
      error: () => {
        alert('Não foi possível remover o item.');
      }
    });
  }

  thumb(item: any): string {
    const url = Array.isArray(item?.images) && item.images.length ? item.images[0] : (item?.image || '');
    if (typeof url === 'string' && url.startsWith('/images-home/')) {
      return `assets${url}`;
    }
    if (typeof url === 'string' && url.trim().length > 0) {
      return url;
    }
    return 'assets/images-home/image1.png';
  }

  priceBRL(value: any): string {
    const n = Number(value || 0);
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  statusClass(status: string): string {
    if ((status || '').toLowerCase().includes('estoque')) return 'admin-badge is-success';
    if ((status || '').toLowerCase().includes('indispon')) return 'admin-badge is-warning';
    if ((status || '').toLowerCase().includes('erro')) return 'admin-badge is-danger';
    return 'admin-badge is-info';
  }
}
