import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './change-password.component.html',
  styleUrls: ['./login.component.css', './password-flow.component.css'],
})
export class ChangePasswordComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly auth = inject(AuthService);

  readonly form = this.formBuilder.nonNullable.group({
    current_password: ['', Validators.required],
    new_password: ['', [Validators.required, Validators.minLength(8)]],
    confirm_password: ['', Validators.required],
  });

  loading = false;
  complete = false;
  error = '';

  submit(): void {
    if (this.form.invalid || this.loading) return;
    const { new_password, confirm_password } = this.form.getRawValue();
    if (new_password !== confirm_password) {
      this.error = 'The new passwords do not match.';
      return;
    }

    this.loading = true;
    this.error = '';
    this.auth.changePassword(this.form.getRawValue()).subscribe({
      next: () => {
        this.auth.logout();
        this.loading = false;
        this.complete = true;
      },
      error: (response) => {
        this.loading = false;
        this.error = this.fieldError(response.error, 'current_password')
          || this.fieldError(response.error, 'new_password')
          || this.fieldError(response.error, 'confirm_password')
          || response.error?.detail
          || 'The password could not be changed. Please try again.';
      },
    });
  }

  private fieldError(errors: any, field: string): string | undefined {
    const message = errors?.[field];
    return Array.isArray(message) ? message[0] : message;
  }
}
