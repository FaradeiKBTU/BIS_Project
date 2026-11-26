import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Attempt, AuthService } from './auth.service';

@Component({
    selector: 'app-attempts',
    standalone: true,
    imports: [DatePipe, RouterLink],
    templateUrl: './attempts.component.html',
    styleUrl: './learning-records.css',
})
export class AttemptsComponent implements OnInit {
    private readonly auth = inject(AuthService);
    readonly testId = Number(inject(ActivatedRoute).snapshot.paramMap.get('testId'));
    attempts: Attempt[] = [];
    loading = true;
    error = '';

    ngOnInit(): void {
        const request = this.testId ? this.auth.teacherAttempts(this.testId) : this.auth.myAttempts();
        request.subscribe({
            next: (attempts) => {
                this.attempts = attempts.filter((attempt) => attempt.status === 'submitted');
                this.loading = false;
            },
            error: (response) => {
                this.error = response.error?.detail || 'The attempts could not be loaded.';
                this.loading = false;
            },
        });
    }
}
