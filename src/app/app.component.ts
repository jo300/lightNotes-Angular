import { Component, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly ready = this.auth.ready;

  constructor() {
    // Once the initial auth state is known, keep the user on the right page:
    // signed out visitors go to /login, signed-in visitors are kept off it.
    effect(() => {
      if (!this.auth.ready()) return;
      const signedIn = !!this.auth.user();
      const onLogin = this.router.url.startsWith('/login');
      if (!signedIn && !onLogin) this.router.navigateByUrl('/login');
      if (signedIn && onLogin) this.router.navigateByUrl('/notes');
    });
  }
}
