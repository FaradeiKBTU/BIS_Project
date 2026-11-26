import { Component, inject } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
@Component({
    selector: 'app-create-test',
    standalone: true,
    imports: [ReactiveFormsModule, RouterLink],
    templateUrl: './create-test.component.html',
    styleUrl: './create-test.component.css',
})
export class CreateTestComponent {
    private readonly formBuilder = inject(FormBuilder);
    private readonly auth = inject(AuthService);
    private readonly router = inject(Router);
    readonly form = this.formBuilder.nonNullable.group({
        title: ['', Validators.required],
        description: [''],
        difficulty: ['intermediate' as 'beginner' | 'intermediate' | 'advanced'],
        time_limit_minutes: [
            30,
            [Validators.required, Validators.min(1), Validators.max(300)],
        ],
        questions: this.formBuilder.array([this.createQuestionGroup()]),
    });
    saving = false;
    error = '';
    aiTopic = '';
    aiCount = 5;
    aiLoading = false;
    aiError = '';
    get questions(): FormArray {
        return this.form.controls.questions;
    }
    optionControls(questionIndex: number): FormArray {
        return this.questions.at(questionIndex).get('options') as FormArray;
    }
    correctIndex(questionIndex: number): number {
        return Number(this.questions.at(questionIndex).get('correct')?.value ?? 0);
    }
    setCorrect(questionIndex: number, optionIndex: number): void {
        this.questions.at(questionIndex).get('correct')?.setValue(optionIndex);
    }
    generateWithAi(): void {
        if (this.aiLoading) return;
        if (this.aiTopic.trim().length < 3) {
            this.aiError = 'Enter a topic first, e.g. "Present Perfect tense".';
            return;
        }
        this.aiLoading = true;
        this.aiError = '';
        this.auth.aiGenerateQuestions(this.aiTopic.trim(), this.form.controls.difficulty.value, this.aiCount).subscribe({
            next: ({ questions }) => {
                // Replace the empty starter question, otherwise append.
                const onlyEmptyStarter = this.questions.length === 1 && !this.questions.at(0).get('text')?.value;
                if (onlyEmptyStarter) this.questions.clear();
                for (const generated of questions) {
                    const group = this.createQuestionGroup();
                    group.patchValue({
                        text: generated.text,
                        correct: generated.correct,
                        options: generated.options.map((text) => ({ text })),
                    });
                    this.questions.push(group);
                }
                if (!this.form.controls.title.value) this.form.controls.title.setValue(this.aiTopic.trim());
                this.aiLoading = false;
            },
            error: (response) => {
                this.aiError = response.error?.detail || 'AI generation failed. Please try again.';
                this.aiLoading = false;
            },
        });
    }
    addQuestion(): void {
        this.questions.push(this.createQuestionGroup());
    }
    removeQuestion(index: number): void {
        this.questions.removeAt(index);
    }
    submit(): void {
        if (this.form.invalid || this.saving) {
            this.form.markAllAsTouched();
            return;
        }
        this.saving = true;
        this.error = '';
        const formValue = this.form.getRawValue();
        const payload = {
            title: formValue.title,
            description: formValue.description,
            difficulty: formValue.difficulty,
            time_limit_minutes: Number(formValue.time_limit_minutes),
            status: 'published' as const,
            questions: formValue.questions.map((question) => ({
                question_text: question.text,
                points: 1,
                options: question.options.map((option, index) => ({
                    option_text: option.text,
                    is_correct: index === question.correct,
                })),
            })),
        };
        this.auth.createTest(payload).subscribe({
            next: () => {
                this.saving = false;
                this.router.navigate(['/teacher/tests']);
            },
            error: (response) => {
                this.saving = false;
                this.error = this.describeError(response.error);
            },
        });
    }
    private createQuestionGroup() {
        return this.formBuilder.nonNullable.group({
            text: ['', Validators.required],
            correct: [0],
            options: this.formBuilder.array([
                this.createOptionGroup(),
                this.createOptionGroup(),
                this.createOptionGroup(),
                this.createOptionGroup(),
            ]),
        });
    }
    private createOptionGroup() {
        return this.formBuilder.nonNullable.group({
            text: ['', Validators.required],
        });
    }
    private describeError(errors: any): string {
        if (errors?.questions) {
            return 'Check your questions: each needs text, at least two answer options, and exactly one correct answer.';
        }
        if (errors?.title) {
            return 'Please enter a valid test title.';
        }
        if (errors?.time_limit_minutes) {
            return 'The time limit must be at least one minute.';
        }
        return errors?.detail || 'The test could not be saved. Please check your connection and try again.';
    }
}
