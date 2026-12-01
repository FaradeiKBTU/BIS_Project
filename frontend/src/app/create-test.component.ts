import { Component, inject, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService, GeneratedQuestion, Question, StudyMaterial, TestInput, TestItem } from './auth.service';

@Component({
    selector: 'app-create-test',
    standalone: true,
    imports: [ReactiveFormsModule, RouterLink],
    templateUrl: './create-test.component.html',
    styleUrl: './create-test.component.css',
})
export class CreateTestComponent implements OnInit {
    private readonly builder = inject(FormBuilder).nonNullable;
    readonly auth = inject(AuthService);
    private readonly router = inject(Router);
    private readonly route = inject(ActivatedRoute);
    readonly testId = Number(this.route.snapshot.paramMap.get('testId'));
    readonly form = this.builder.group({
        title: ['', [Validators.required, Validators.maxLength(150)]],
        description: [''],
        difficulty: this.builder.control<TestItem['difficulty']>('intermediate'),
        status: this.builder.control<TestItem['status']>('published'),
        time_limit_minutes: [30, [Validators.required, Validators.min(1), Validators.max(300)]],
        max_attempts: [1, [Validators.required, Validators.min(1), Validators.max(20)]],
        questions: this.builder.array([this.createQuestion()]),
    });
    readonly questions = this.form.controls.questions;
    loading = !!this.testId;
    loadFailed = false;
    saving = false;
    error = '';
    aiTopic = '';
    aiCount = 5;
    aiOpenCount = 0;
    aiLoading = false;
    aiError = '';
    materials: StudyMaterial[] = [];
    aiMaterialId = 0;

    private aiCountsValid(): boolean {
        const mc = Number(this.aiCount) || 0;
        const open = Number(this.aiOpenCount) || 0;
        if (mc < 0 || open < 0 || mc > 10 || open > 5 || mc + open < 1) {
            this.aiError = 'Choose 1-10 multiple-choice and 0-5 open questions (at least one in total).';
            return false;
        }
        return true;
    }

    generateWithAi(): void {
        if (this.loading || this.saving || this.aiLoading) return;
        const topic = this.aiTopic.trim();
        if (topic.length < 3) {
            this.aiError = 'Enter a topic of at least 3 characters.';
            return;
        }
        if (!this.aiCountsValid()) return;
        this.aiLoading = true;
        this.aiError = '';
        this.auth.aiGenerateQuestions(topic, this.form.controls.difficulty.value, Number(this.aiCount) || 0, Number(this.aiOpenCount) || 0).subscribe({
            next: ({ questions }) => this.applyGenerated(questions, topic),
            error: (response) => this.failAi(response),
        });
    }

    generateFromMaterial(): void {
        if (this.loading || this.saving || this.aiLoading) return;
        if (!this.aiMaterialId) {
            this.aiError = 'Choose an uploaded material first.';
            return;
        }
        if (!this.aiCountsValid()) return;
        this.aiLoading = true;
        this.aiError = '';
        this.auth.aiGenerateFromMaterial(this.aiMaterialId, this.form.controls.difficulty.value, Number(this.aiCount) || 0, Number(this.aiOpenCount) || 0).subscribe({
            next: ({ questions, material }) => this.applyGenerated(questions, material),
            error: (response) => this.failAi(response),
        });
    }

    private failAi(response: { error?: { detail?: string } }): void {
        this.aiError = response.error?.detail || 'AI generation failed. Please try again.';
        this.aiLoading = false;
    }

    private applyGenerated(questions: GeneratedQuestion[], titleFallback: string): void {
        const starter = this.questions.at(0);
        const emptyStarter = this.questions.length === 1
            && starter.controls.question_type.value === 'multiple_choice'
            && !starter.controls.text.value.trim()
            && starter.controls.options.controls.every((option) => !option.value.trim());
        if (emptyStarter && questions.length) this.questions.clear();
        for (const generated of questions) {
            const group = this.createQuestion();
            group.controls.text.setValue(generated.text);
            if (generated.question_type === 'text') {
                group.controls.question_type.setValue('text');
                group.controls.options.disable();
            } else {
                group.controls.correct.setValue(generated.correct);
                group.controls.options.clear();
                for (const option of generated.options) {
                    group.controls.options.push(this.createOption(option));
                }
            }
            this.questions.push(group);
        }
        if (!this.form.controls.title.value) this.form.controls.title.setValue(titleFallback.slice(0, 150));
        this.aiLoading = false;
    }

    ngOnInit(): void {
        // Opened from the Materials page: preselect that material.
        this.aiMaterialId = Number(this.route.snapshot.queryParamMap.get('material')) || 0;
        this.auth.materials().subscribe({ next: (materials) => this.materials = materials, error: () => { } });
        if (!this.testId) return;
        this.auth.test(this.testId).subscribe({
            next: (test) => {
                this.form.patchValue({
                    title: test.title,
                    description: test.description,
                    difficulty: test.difficulty,
                    time_limit_minutes: test.time_limit_minutes,
                    max_attempts: test.max_attempts,
                    status: test.status,
                });
                this.questions.clear();
                for (const question of test.questions) this.questions.push(this.createQuestion(question));
                if (!this.questions.length) this.addQuestion();
                this.loading = false;
            },
            error: () => {
                this.loading = false;
                this.loadFailed = true;
                this.error = 'The test could not be loaded.';
            },
        });
    }

    addQuestion(): void {
        this.questions.push(this.createQuestion());
    }

    removeQuestion(index: number): void {
        if (this.questions.length > 1) this.questions.removeAt(index);
    }

    setQuestionType(index: number): void {
        const question = this.questions.at(index);
        if (question.controls.question_type.value === 'text') {
            question.controls.options.disable();
        } else {
            question.controls.options.enable();
        }
    }

    addOption(index: number): void {
        this.questions.at(index).controls.options.push(this.createOption());
    }

    removeOption(index: number, optionIndex: number): void {
        const { options, correct } = this.questions.at(index).controls;
        if (options.length <= 2) return;
        options.removeAt(optionIndex);
        if (correct.value === optionIndex) correct.setValue(0);
        if (correct.value > optionIndex) correct.setValue(correct.value - 1);
    }

    submit(): void {
        if (this.loading || this.loadFailed || this.saving) return;
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            this.error = 'Fill in the test settings, questions, and answer options.';
            return;
        }
        const values = this.form.getRawValue();
        const payload: TestInput = {
            ...values,
            questions: values.questions.map((question) => ({
                question_text: question.text,
                question_type: question.question_type,
                points: question.points,
                options: question.question_type === 'text' ? [] : question.options.map((option, index) => ({
                    option_text: option,
                    is_correct: index === question.correct,
                })),
            })),
        };
        this.saving = true;
        this.error = '';
        const request = this.testId ? this.auth.editTest(this.testId, payload) : this.auth.createTest(payload);
        request.subscribe({
            next: () => this.router.navigate(['/teacher/tests']),
            error: (response) => {
                this.saving = false;
                const errors = response.error;
                this.error = errors?.detail || (errors?.questions
                    ? 'Check the questions and mark one correct option for each multiple-choice question.'
                    : 'The test could not be saved. Check the test settings and try again.');
            },
        });
    }

    private createQuestion(question?: Question) {
        const options = this.builder.array(
            question?.options.length
                ? question.options.map((option) => this.createOption(option.option_text))
                : [this.createOption(), this.createOption()],
        );
        while (options.length < 2) options.push(this.createOption());
        if (question?.question_type === 'text') options.disable();
        return this.builder.group({
            text: [question?.question_text ?? '', Validators.required],
            question_type: this.builder.control<Question['question_type']>(question?.question_type ?? 'multiple_choice'),
            points: [question?.points ?? 1, [Validators.required, Validators.min(0), Validators.max(9999)]],
            correct: Math.max(0, question?.options.findIndex((option) => option.is_correct) ?? 0),
            options,
        });
    }

    private createOption(text = '') {
        return this.builder.control(text, [Validators.required, Validators.maxLength(500)]);
    }
}
