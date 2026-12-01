import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { API_BASE_URL } from '../../../../utils/config';

@Component({
  selector: 'admin-orders-index',
  standalone: true,
  imports: [CommonModule, HttpClientModule],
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
    this.http.get<any[]>(`${API_BASE_URL}/orders`).subscribe({
      next: (data) => {
        this.items = Array.isArray(data) ? data : [];
        this.loading = false;
      },
      error: (err) => {
        this.items = [];
        this.error = `Erro: ${typeof err?.error === 'string' ? err.error : (err?.message || 'Falha ao carregar pedidos.')}`;
        this.loading = false;
      }
    });
  }

  priceBRL(value: any): string {
    const n = Number(value || 0);
    return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  statusClass(status: string): string {
    const s = (status || '').toLowerCase();
    if (s.includes('pago') || s.includes('concl')) return 'admin-badge is-success';
    if (s.includes('pend')) return 'admin-badge is-warning';
    if (s.includes('cancel') || s.includes('erro')) return 'admin-badge is-danger';
    return 'admin-badge is-info';
  }
}
