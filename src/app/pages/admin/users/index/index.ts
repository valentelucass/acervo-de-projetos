import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { API_BASE_URL } from '../../../../utils/config';

@Component({
  selector: 'admin-users-index',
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
    this.http.get<any[]>(`${API_BASE_URL}/users`).subscribe({
      next: (data) => {
        this.items = Array.isArray(data) ? data : [];
        this.loading = false;
      },
      error: () => {
        this.error = 'Falha ao carregar usuários.';
        this.loading = false;
      }
    });
  }

  remove(id: string): void {
    this.http.delete(`${API_BASE_URL}/users/${id}`).subscribe({
      next: () => {
        this.items = this.items.filter(i => String(i.id) !== String(id));
      },
      error: () => {
        alert('Não foi possível remover o usuário.');
      }
    });
  }

  fullName(u: any): string {
    const fn = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
    return fn || u?.name || u?.fullName || 'Usuário';
  }

  initial(u: any): string {
    const n = this.fullName(u);
    return (n?.[0] || 'U').toUpperCase();
  }

  roleLabel(u: any): string {
    const r = (u?.profile || u?.role || 'user').toString().toLowerCase();
    return r === 'admin' ? 'admin' : 'user';
  }

  roleClass(u: any): string {
    const r = this.roleLabel(u);
    return r === 'admin' ? 'admin-badge is-info' : 'admin-badge is-warning';
  }
}
