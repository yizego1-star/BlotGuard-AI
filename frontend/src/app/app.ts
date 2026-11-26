import { Component, inject, linkedSignal } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from './core/services/auth.service';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
  ],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly compactNav = toSignal(
    inject(BreakpointObserver).observe('(max-width: 950px)').pipe(map(({ matches }) => matches)),
    { requireSync: true },
  );
  readonly sidenavOpen = linkedSignal(() => !this.compactNav());

  constructor(private authService: AuthService) {}

  isLoggedIn(): boolean {
    return this.authService.isLoggedIn();
  }

  username(): string {
    return this.authService.currentUser()?.username ?? '';
  }

  toggleSidenav(): void {
    this.sidenavOpen.update((v) => !v);
  }

  closeCompactNav(): void {
    if (this.compactNav()) this.sidenavOpen.set(false);
  }

  logout(): void {
    this.authService.logout();
  }
}
