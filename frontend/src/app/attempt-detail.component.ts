import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AttemptDetail, AuthService, Question, SavedAnswer } from './auth.service';

@Component({
    selector: 'app-attempt-detail',
    standalone: true,
    imports: [DatePipe, RouterLink],
    templateUrl: './attempt-detail.component.html',
    styleUrl: './learning-records.css',
})
export class AttemptDetailComponent implements OnInit {
    private readonly auth = inject(AuthService);
    private readonly attemptId = Number(inject(ActivatedRoute).snapshot.paramMap.get('attemptId'));
    readonly teacher = this.auth.user?.role === 'teacher';
    attempt: AttemptDetail | null = null;
    loading = true;
    saving = false;
    error = '';

    ngOnInit(): void {
        this.auth.attemptDetail(this.attemptId).pipe(finalize(() => this.loading = false)).subscribe({
            next: (attempt) => this.attempt = attempt,
            error: (response) => this.error = response.error?.detail || 'The attempt could not be loaded.',
        });
    }

    answerText(question: Question, answer?: SavedAnswer): string {
        if (!answer) return 'Unanswered';
        return question.question_type === 'text'
            ? answer.answer_text?.trim() || 'Unanswered'
            : question.options.find((option) => option.option_id === answer.selected_option)?.option_text || 'Unanswered';
    }

    grade(answer: SavedAnswer, correct: boolean): void {
        if (this.saving) return;
        this.saving = true;
        this.error = '';
        this.auth.gradeAnswer(this.attemptId, answer.student_answer_id, correct)
            .pipe(finalize(() => this.saving = false)).subscribe({
                next: (attempt) => this.attempt = attempt,
                error: (response) => this.error = response.error?.detail || 'The grade could not be saved.',
            });
    }
}
