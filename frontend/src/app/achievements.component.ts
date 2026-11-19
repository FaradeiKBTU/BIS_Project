import { Component, inject, OnInit } from '@angular/core';
import { AchievementSummary, AuthService } from './auth.service';

@Component({
  selector: 'app-achievements',
  standalone: true,
  templateUrl: './achievements.component.html',
  styleUrl: './achievements.component.css',
})
export class AchievementsComponent implements OnInit {
  private readonly auth = inject(AuthService);

  summary: AchievementSummary | null = null;
  loading = true;
  error = '';

  ngOnInit(): void {
    this.auth.achievements().subscribe({
      next: (summary) => {
        this.summary = summary;
        this.loading = false;
      },
      error: () => {
        this.error = 'We could not load your achievements. Please try again.';
        this.loading = false;
      },
    });
  }

  progressPercent(progress: number, target: number): number {
    return Math.min(100, Math.round((progress / target) * 100));
  }

  formatDate(value: string | null): string {
    if (!value) return '';
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(value));
  }
}
