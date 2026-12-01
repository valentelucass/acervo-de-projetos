import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { API_BASE_URL } from '../../../../utils/config';

@Component({
  selector: 'admin-users-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, HttpClientModule],
  templateUrl: './edit.html',
  styleUrls: ['./edit.css'],
})
export class Edit implements OnInit {
  id: string = '';
  firstName = '';
  lastName = '';
  companyName = '';
  email = '';
  password = '';
  role = 'user';

  constructor(private route: ActivatedRoute, private http: HttpClient, private router: Router) {}

  ngOnInit(): void {
    this.id = String(this.route.snapshot.paramMap.get('id') || '');
    if (!this.id) return;
    this.http.get<any>(`${API_BASE_URL}/users/${this.id}`).subscribe({
      next: (u) => {
        this.firstName = u?.firstName || '';
        this.lastName = u?.lastName || '';
        this.companyName = u?.companyName || '';
        this.email = u?.email || '';
        this.password = u?.password || '';
        this.role = u?.role || 'user';
      },
      error: () => {
        alert('Usuário não encontrado.');
      }
    });
  }

  save(): void {
    const body = {
      id: this.id,
      firstName: this.firstName,
      lastName: this.lastName,
      companyName: this.companyName,
      email: this.email,
      password: this.password,
      role: this.role
    };
    this.http.put(`${API_BASE_URL}/users/${this.id}`, body).subscribe({
      next: () => {
        alert('Usuário atualizado.');
        this.router.navigate(['/admin/users']);
      },
      error: () => {
        alert('Falha ao salvar.');
      }
    });
  }

  cancel(): void {
    this.router.navigate(['/admin/users']);
  }
}
