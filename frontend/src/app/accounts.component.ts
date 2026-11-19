import { Component, inject, OnInit } from '@angular/core';
import { AuthService, Account } from './auth.service';
@Component({
    selector: 'app-accounts',
    standalone: true,
    templateUrl: './accounts.component.html',
    styleUrl: './accounts.component.css',
})
export class AccountsComponent implements OnInit {
    private readonly auth = inject(AuthService);
    me: Account | null = null;
    accounts: Account[] = [];
    loading = true;
    error = '';
    ngOnInit(): void {
        this.auth.currentAccount().subscribe({
            next: (user) => {
                this.me = user;
                this.loading = false;
                if (user.role === 'teacher') {
                    this.auth.accounts().subscribe({
                        next: (accounts) => (this.accounts = accounts),
                        error: () => (this.error = 'The account directory could not be loaded.'),
                    });
                }
            },
            error: () => {
                this.error = 'Your session has expired. Please sign in again.';
                this.loading = false;
                this.auth.logout();
            },
        });
    }
    name(account: Account): string {
        return `${account.first_name} ${account.last_name}`.trim() || account.username;
    }
    initials(account: Account): string {
        return this.name(account)
            .split(/\s+/)
            .map((part) => part[0])
            .join('')
            .slice(0, 2)
            .toUpperCase();
    }
}
