import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { API_BASE_URL } from '../../../../utils/config';

@Component({
  selector: 'admin-accessories-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],
  templateUrl: './edit.html',
  styleUrls: ['./edit.css'],
})
export class Edit implements OnInit {
  id: string = '';
  title = '';
  price: any = '';
  quantity: any = '';
  stockStatus = '';
  category = 'Pulseira';
  description = '';
  sku = '';
  slug = '';

  constructor(private route: ActivatedRoute, private http: HttpClient, private router: Router) {}

  ngOnInit(): void {
    this.id = String(this.route.snapshot.paramMap.get('id') || '');
    if (!this.id) return;
    this.http.get<any>(`${API_BASE_URL}/accessories/${this.id}`).subscribe({
      next: (data) => {
        this.title = data?.title || '';
        this.price = data?.price ?? '';
        this.quantity = data?.quantity ?? '';
        this.stockStatus = data?.stockStatus || '';
        this.category = data?.category || 'Pulseira';
        this.description = data?.description || '';
        this.sku = data?.sku || '';
        this.slug = data?.slug || '';
      },
      error: () => {
        alert('Acessório não encontrado.');
      }
    });
  }

  save(): void {
    const body = {
      id: this.id,
      title: this.title,
      price: Number(this.price),
      quantity: Number(this.quantity),
      stockStatus: this.stockStatus,
      category: this.category,
      description: this.description,
      sku: this.sku,
      slug: this.slug
    };
    this.http.put(`${API_BASE_URL}/accessories/${this.id}`, body).subscribe({
      next: () => {
        alert('Acessório atualizado.');
        this.router.navigate(['/admin/accessories']);
      },
      error: () => {
        alert('Falha ao salvar.');
      }
    });
  }

  cancel(): void {
    this.router.navigate(['/admin/accessories']);
  }
}
