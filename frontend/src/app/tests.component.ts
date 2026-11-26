import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, Attempt, TestItem } from './auth.service';
@Component({
    selector: 'app-tests',
    standalone: true,
    imports: [RouterLink],
    templateUrl: './tests.component.html',
    styleUrl: './tests.component.css',
})
export class TestsComponent implements OnInit {
    private readonly auth = inject(AuthService);
    readonly isTeacher = this.auth.user?.role === 'teacher';
    tests: TestItem[] = [];
    attempts: Attempt[] = [];
    attemptsLoaded = false;
    proficiencyLevel = this.auth.user?.proficiency_level ?? 'unknown';
    loading = true;
    error = '';
    advice: Record<number, string> = {};
    adviceLoading: Record<number, boolean> = {};
    ngOnInit(): void {
        if (!this.isTeacher) {
            this.auth.currentAccount().subscribe({
                next: (account) => this.proficiencyLevel = account.proficiency_level,
                error: () => { },
            });
        }
        this.auth.tests().subscribe({
            next: (tests) => {
                this.tests = tests;
                this.loading = false;
                if (!this.isTeacher) {
                    this.auth.myAttempts().subscribe({
                        next: (attempts) => {
                            this.attempts = attempts;
                            this.attemptsLoaded = true;
                        },
                        error: () => { this.error = 'Your attempts could not be loaded. Refresh to try again.'; },
                    });
                }
            },
            error: (response) => {
                this.error =
                    response.error?.detail ||
                        'We could not load the tests. Please refresh and try again.';
                this.loading = false;
            },
        });
    }
    getAdvice(testId: number): void {
        if (this.adviceLoading[testId]) return;
        this.adviceLoading[testId] = true;
        this.auth.aiTeacherAdvice(testId).subscribe({
            next: (res) => { this.advice[testId] = res.advice; this.adviceLoading[testId] = false; },
            error: (response) => {
                this.advice[testId] = response.error?.detail || 'Could not get advice right now.';
                this.adviceLoading[testId] = false;
            },
        });
    }

    attemptsUsed(testId: number): number {
        return this.attempts.filter((attempt) => attempt.test === testId && attempt.status === 'submitted').length;
    }

    canResume(testId: number): boolean {
        return this.attempts.some((attempt) => attempt.test === testId && attempt.status === 'in_progress');
    }

    get proficiencyLabel(): string {
        return ({ unknown: 'Not assessed', beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const)[this.proficiencyLevel];
    }
}
