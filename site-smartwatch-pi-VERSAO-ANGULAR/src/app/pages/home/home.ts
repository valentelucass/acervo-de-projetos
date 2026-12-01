// Caminho: src/app/pages/home/home.ts

import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

// Definição da interface (Boas práticas)
interface Product {
  id: number;
  name: string;
  price: string;
  imgSrc: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './home.html',
  styleUrls: ['./home.css']
})
export class Home {

  // 5. Os dados agora são uma propriedade da classe
  products: Product[] = [
    { id: 1, name: 'Watch 10 slm - 44mm', price: 'R$549,00', imgSrc: 'assets/images-home/image3.png' },
    { id: 2, name: 'Watch 10 slm - 47mm', price: 'R$459,00', imgSrc: 'assets/images-home/image4.png' },
    { id: 3, name: 'Watch 10 slm - 45mm', price: 'R$499,00', imgSrc: 'assets/images-home/image5.png' },
    { id: 4, name: 'Watch 9 slm - 41mm', price: 'R$359,00', imgSrc: 'assets/images-home/image1.png' }
  ];

  constructor() { }

  // ngOnInit() {
  //   // Ciclo de vida: ideal para buscar dados de um serviço
  // }
}
