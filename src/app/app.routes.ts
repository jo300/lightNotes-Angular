import { Routes } from '@angular/router';
import { Login } from './pages/login/login';
import { Notes } from './pages/notes/notes';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'notes' },
  { path: 'login', component: Login },
  { path: 'notes', component: Notes },
  { path: '**', redirectTo: 'notes' },
];
