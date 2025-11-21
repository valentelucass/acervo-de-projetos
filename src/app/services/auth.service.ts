import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { API_BASE_URL, isAdminEmail } from '../utils/config';

export interface User {
  id: string | number;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  email: string;
  password: string;
  role?: string;
}

export interface NewUser {
  firstName?: string;
  lastName?: string;
  companyName?: string;
  email: string;
  password: string;
  role?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private storageKey = 'usuarioLogado';
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser$ = this.currentUserSubject.asObservable();
  public isAdmin$ = this.currentUser$.pipe(map((u) => !!u && isAdminEmail(u.email)));

  constructor(private http: HttpClient) {
    try {
      const raw = localStorage.getItem(this.storageKey);
      const parsed = raw ? JSON.parse(raw) : null;
      this.currentUserSubject.next(parsed);
    } catch {
      this.currentUserSubject.next(null);
    }
  }

  login(email: string, password: string): Observable<User> {
    const url = `${API_BASE_URL}/users?email=${encodeURIComponent(email)}&password=${encodeURIComponent(password)}`;
    return this.http.get<User[]>(url).pipe(
      map((users) => {
        if (Array.isArray(users) && users.length > 0) return users[0];
        throw new Error('E-mail ou senha inválidos.');
      }),
      tap((user) => {
        localStorage.setItem(this.storageKey, JSON.stringify(user));
        this.currentUserSubject.next(user);
      })
    );
  }

  register(newUser: NewUser): Observable<User> {
    const url = `${API_BASE_URL}/users`;
    const body = { ...newUser, role: newUser.role || 'user' };
    return this.http.post<User>(url, body).pipe(
      tap((user) => {
        localStorage.setItem(this.storageKey, JSON.stringify(user));
        this.currentUserSubject.next(user);
      })
    );
  }

  logout(): void {
    localStorage.removeItem(this.storageKey);
    this.currentUserSubject.next(null);
  }

  getCurrentUser(): User | null {
    return this.currentUserSubject.getValue();
  }
}