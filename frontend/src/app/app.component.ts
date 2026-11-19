import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, } from '@angular/router';
import { AuthService } from './auth.service';
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [RouterOutlet, RouterLink, RouterLinkActive],
    templateUrl: './app.component.html',
})
export class AppComponent {
    readonly auth = inject(AuthService);
    private readonly router = inject(Router);
    logout(): void {
        this.auth.logout();
        this.router.navigate(['/']);
    }
}
