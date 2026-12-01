import { Routes } from '@angular/router';
import { Home } from './pages/home/home';
import { LoginPageComponent } from './pages/login/login';
import { CadastroComponent } from './pages/cadastro/cadastro';
import { SmartWatchComponent } from './pages/smartwatch/smartwatch';
import { SobreNosComponent } from './pages/sobrenos/sobrenos';
import { AcessoriosComponent } from './pages/acessorios/acessorios';
import { CheckoutComponent } from './pages/checkout/checkout';
import { CartComponent } from './pages/carrinho-geral/carrinho-geral';
import { RastreioComponent } from './pages/rastreio/rastreio';
import { AddProdutoComponent } from './pages/add-produto/add-produto';
import { Layout as AdminLayout } from './pages/admin/layout/layout';
import { Index as AdminAccessoriesIndex } from './pages/admin/accessories/index/index';
import { Edit as AdminAccessoriesEdit } from './pages/admin/accessories/edit/edit';
import { Index as AdminProductsIndex } from './pages/admin/products/index/index';
import { Edit as AdminProductsEdit } from './pages/admin/products/edit/edit';
import { Index as AdminUsersIndex } from './pages/admin/users/index/index';
import { Edit as AdminUsersEdit } from './pages/admin/users/edit/edit';
import { Index as AdminOrdersIndex } from './pages/admin/orders/index/index';
import { adminGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'login', component: LoginPageComponent },
  { path: 'cadastro', component: CadastroComponent },
  { path: 'smartwatch', component: SmartWatchComponent },
  { path: 'sobrenos', component: SobreNosComponent },
  { path: 'acessorios', component: AcessoriosComponent },
  { path: 'checkout', component: CheckoutComponent },
  { path: 'carrinho', component: CartComponent },
  { path: 'carrinho-geral', component: CartComponent },
  { path: 'rastreio', component: RastreioComponent },
  { path: 'add-produto', component: AddProdutoComponent },
  {
    path: 'admin',
    component: AdminLayout,
    canActivate: [adminGuard],
    children: [
      { path: 'accessories', component: AdminAccessoriesIndex },
      { path: 'accessories/edit/:id', component: AdminAccessoriesEdit },
      { path: 'products', component: AdminProductsIndex },
      { path: 'products/edit/:id', component: AdminProductsEdit },
      { path: 'users', component: AdminUsersIndex },
      { path: 'users/edit/:id', component: AdminUsersEdit },
      { path: 'orders', component: AdminOrdersIndex },
      { path: '', pathMatch: 'full', redirectTo: 'products' }
    ]
  }
];
