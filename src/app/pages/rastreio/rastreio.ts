// Caminho: src/app/pages/rastreio/rastreio.ts

import { Component } from '@angular/core';

// 1. Importação dos componentes Header/Footer
import { HeaderComponent } from '../../components/header/header';
import { FooterComponent } from '../../components/footer/footer';

@Component({
  selector: 'app-rastreio',
  standalone: true,
  imports: [
    HeaderComponent,
    FooterComponent
    // 2. Não é necessário 'CommonModule' pois o template é estático
  ],
  templateUrl: './rastreio.html',
  styleUrls: ['./rastreio.css'] // Assumindo este nome
})
export class RastreioComponent {
  // 3. Nenhuma lógica é necessária na classe
  constructor() { }
}