import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, LevelAssessment, LevelAssessmentQuestion } from './auth.service';

@Component({
    selector: 'app-level-assessment',
    standalone: true,
    imports: [RouterLink],
    templateUrl: './level-assessment.component.html',
    styleUrl: './level-assessment.component.css',
})
export class LevelAssessmentComponent implements OnInit {
    private readonly auth = inject(AuthService);
    assessment: LevelAssessment | null = null;
    selected: Record<number, number> = {};
    result: { score: number; total: number; level: string; level_label: string } | null = null;
    loading = true;
    saving = false;
    error = '';

    ngOnInit(): void {
        this.auth.levelAssessment().subscribe({
            next: (assessment) => {
                this.assessment = assessment;
                this.loading = false;
            },
            error: (response) => {
                this.error = response.error?.detail || 'The level check could not be loaded.';
                this.loading = false;
            },
        });
    }

    choose(questionId: number, optionId: number): void {
        this.selected[questionId] = optionId;
    }

    difficultyLabel(question: LevelAssessmentQuestion): string {
        return ({ beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const)[question.difficulty];
    }

    submit(): void {
        if (!this.assessment || this.saving || this.result) return;
        const missing = this.assessment.questions.find((question) => !this.selected[question.question_id]);
        if (missing) {
            this.error = 'Choose an answer for each of the five questions.';
            document.getElementById(`level-question-${missing.question_id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        this.saving = true;
        this.error = '';
        const answers = this.assessment.questions.map((question) => ({
            question_id: question.question_id,
            option_id: this.selected[question.question_id],
        }));
        this.auth.submitLevelAssessment(this.assessment.attempt_id, answers).subscribe({
            next: (result) => {
                this.result = result;
                this.saving = false;
                this.auth.currentAccount().subscribe({ error: () => { } });
            },
            error: (response) => {
                this.error = response.error?.detail || 'Your answers could not be submitted.';
                this.saving = false;
            },
        });
    }
}
