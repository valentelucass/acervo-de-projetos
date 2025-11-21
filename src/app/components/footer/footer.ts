// Caminho: src/app/components/footer/footer.ts

import { Component } from '@angular/core';

@Component({
  selector: 'app-footer',
  standalone: true,
  imports: [], // Nenhuma diretiva do Angular é usada no template
  templateUrl: './footer.html',
  styleUrls: ['./footer.css'] // Assumindo este nome
})
export class FooterComponent {
  // O componente é puramente presentacional, 
  // então nenhuma lógica é necessária na classe.
  constructor() { }
}