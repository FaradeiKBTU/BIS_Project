import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from './auth.service';
@Component({
    selector: 'app-register',
    standalone: true,
    imports: [ReactiveFormsModule, RouterLink],
    templateUrl: './register.component.html',
    styleUrl: './register.component.css',
})
export class RegisterComponent {
    private readonly formBuilder = inject(FormBuilder);
    private readonly router = inject(Router);
    private readonly auth = inject(AuthService);
    readonly form = this.formBuilder.nonNullable.group({
        first_name: ['', Validators.required],
        last_name: ['', Validators.required],
        username: ['', [Validators.required, Validators.minLength(3)]],
        email: ['', [Validators.required, Validators.email]],
        password: ['', [Validators.required, Validators.minLength(8)]],
        confirmPassword: ['', Validators.required],
        role: ['student' as 'student' | 'teacher'],
        teacher_code: [''],
    });
    error = '';
    loading = false;
    submit(): void {
        if (this.form.invalid || this.loading)
            return;
        const { confirmPassword, ...account } = this.form.getRawValue();
        if (account.password !== confirmPassword) {
            this.error = 'The passwords do not match.';
            return;
        }
        this.loading = true;
        this.error = '';
        this.auth.register(account).subscribe({
            next: (created) => {
                this.auth.login(account.username, account.password).subscribe({
                    next: () => this.router.navigate([created.role === 'teacher' ? '/teacher/tests' : '/tests']),
                    error: () => {
                        this.loading = false;
                        this.error = 'Your account was created. Please sign in to continue.';
                        this.router.navigate(['/login']);
                    },
                });
            },
            error: (response) => {
                this.loading = false;
                this.error = this.describeError(response.error);
            },
        });
    }
    private describeError(errors: any): string {
        if (errors?.username)
            return 'That username is already taken or is not valid.';
        if (errors?.email)
            return 'That email is already in use or is not valid.';
        if (errors?.password)
            return 'Please choose a password with at least 8 characters.';
        if (errors?.teacher_code)
            return 'Teacher registration requires a valid invitation code.';
        if (errors?.role)
            return 'Choose whether you are registering as a student or a teacher.';
        return errors?.detail || 'We could not create your account. Please check your details and try again.';
    }
}
