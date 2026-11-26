import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router, CanActivateFn } from '@angular/router';
import { Observable, tap } from 'rxjs';
export interface Account {
    user_id: number;
    username: string;
    email: string;
    first_name: string;
    last_name: string;
    role: 'student' | 'teacher';
    proficiency_level: 'unknown' | 'beginner' | 'intermediate' | 'advanced';
}
export interface AnswerOption {
    option_id: number;
    question: number;
    option_text: string;
}
export interface Question {
    question_id: number;
    test: number;
    question_text: string;
    question_type: 'multiple_choice' | 'text';
    points: number;
    options: AnswerOption[];
}
export interface TestItem {
    test_id: number;
    title: string;
    description: string;
    created_by: Account;
    time_limit_minutes: number;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    status: 'draft' | 'published';
    questions: Question[];
}
export interface Attempt {
    attempt_id: number;
    test: number;
    test_title: string;
    started_at: string;
    score: string;
    status: 'in_progress' | 'submitted';
}
export interface SavedAnswer {
    student_answer_id: number;
    attempt: number;
    question: number;
    selected_option: number | null;
    answer_text: string | null;
}
export interface Achievement {
    code: string;
    title: string;
    description: string;
    icon: string;
    xp_reward: number;
    progress: number;
    target: number;
    unlocked: boolean;
    unlocked_at: string | null;
}
export interface AchievementSummary {
    xp_total: number;
    unlocked_count: number;
    total_count: number;
    achievements: Achievement[];
}
export interface LevelAssessmentQuestion {
    question_id: number;
    question_text: string;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    options: Array<{ option_id: number; option_text: string }>;
}
export interface LevelAssessment {
    attempt_id: number;
    questions: LevelAssessmentQuestion[];
}
const credentialsKey = 'bis.credentials';
@Injectable({ providedIn: 'root' })
export class AuthService {
    private http = inject(HttpClient);
    get credentials(): string | null { return sessionStorage.getItem(credentialsKey); }
    get isLoggedIn(): boolean { return !!this.credentials; }
    get user(): Account | null { const raw = sessionStorage.getItem('bis.user'); return raw ? JSON.parse(raw) as Account : null; }
    headers(): HttpHeaders { return new HttpHeaders({ Authorization: `Basic ${this.credentials}` }); }
    login(username: string, password: string): Observable<Account> {
        return this.http.post<Account>('/api/auth/login/', { username, password }).pipe(tap(user => {
            sessionStorage.setItem(credentialsKey, btoa(`${username}:${password}`));
            sessionStorage.setItem('bis.user', JSON.stringify(user));
        }));
    }
  requestPasswordReset(email: string): Observable<{ detail: string }> {
    return this.http.post<{ detail: string }>('/api/auth/password-reset/', { email });
  }
  confirmPasswordReset(data: { uid: string; token: string; new_password: string; confirm_password: string }): Observable<{ detail: string }> {
    return this.http.post<{ detail: string }>('/api/auth/password-reset/confirm/', data);
  }
  changePassword(data: { current_password: string; new_password: string; confirm_password: string }): Observable<{ detail: string }> {
    return this.http.post<{ detail: string }>('/api/auth/password-change/', data, { headers: this.headers() });
  }
    register(data: {
        username: string;
        email: string;
        first_name: string;
        last_name: string;
        password: string;
        role: 'student' | 'teacher';
        teacher_code?: string;
    }): Observable<Account> {
        return this.http.post<Account>('/api/auth/register/', data);
    }
    logout(): void { sessionStorage.removeItem(credentialsKey); sessionStorage.removeItem('bis.user'); }
    accounts(): Observable<Account[]> { return this.http.get<Account[]>('/api/accounts/', { headers: this.headers() }); }
    currentAccount(): Observable<Account> { return this.http.get<Account>('/api/accounts/me/', { headers: this.headers() }).pipe(tap(user => sessionStorage.setItem('bis.user', JSON.stringify(user)))); }
    achievements(): Observable<AchievementSummary> { return this.http.get<AchievementSummary>('/api/achievements/', { headers: this.headers() }); }
    levelAssessment(): Observable<LevelAssessment> { return this.http.get<LevelAssessment>('/api/level-assessment/', { headers: this.headers() }); }
    submitLevelAssessment(attemptId: number, answers: Array<{ question_id: number; option_id: number }>): Observable<{ score: number; total: number; level: 'beginner' | 'intermediate' | 'advanced'; level_label: string }> {
        return this.http.post<{ score: number; total: number; level: 'beginner' | 'intermediate' | 'advanced'; level_label: string }>('/api/level-assessment/', { attempt_id: attemptId, answers }, { headers: this.headers() });
    }
    aiGenerateQuestions(topic: string, difficulty: string, count: number): Observable<{ questions: { text: string; options: string[]; correct: number }[] }> {
        return this.http.post<{ questions: { text: string; options: string[]; correct: number }[] }>('/api/ai/generate-questions/', { topic, difficulty, count }, { headers: this.headers() });
    }
    aiTeacherAdvice(testId: number): Observable<{ advice: string }> {
        return this.http.get<{ advice: string }>(`/api/tests/${testId}/advice/`, { headers: this.headers() });
    }
    tests(): Observable<TestItem[]> { return this.http.get<TestItem[]>('/api/tests/', { headers: this.headers() }); }
    test(id: number): Observable<TestItem> { return this.http.get<TestItem>(`/api/tests/${id}/`, { headers: this.headers() }); }
    myAttempts(): Observable<Attempt[]> { return this.http.get<Attempt[]>('/api/my-attempts/', { headers: this.headers() }); }
    startAttempt(testId: number): Observable<Attempt> { return this.http.post<Attempt>(`/api/tests/${testId}/start/`, {}, { headers: this.headers() }); }
    answers(attemptId: number): Observable<SavedAnswer[]> { return this.http.get<SavedAnswer[]>(`/api/attempts/${attemptId}/answers/`, { headers: this.headers() }); }
    saveAnswer(attemptId: number, questionId: number, optionId: number | null, answerText: string | null): Observable<SavedAnswer> {
        const body: Record<string, unknown> = { question: questionId };
        if (optionId !== null)
            body['selected_option'] = optionId;
        if (answerText !== null)
            body['answer_text'] = answerText;
        return this.http.post<SavedAnswer>(`/api/attempts/${attemptId}/answers/`, body, { headers: this.headers() });
    }
    updateAnswer(attemptId: number, answerId: number, optionId: number | null, answerText: string | null): Observable<SavedAnswer> {
        const body: Record<string, unknown> = {};
        if (optionId !== null)
            body['selected_option'] = optionId;
        if (answerText !== null)
            body['answer_text'] = answerText;
        return this.http.patch<SavedAnswer>(`/api/attempts/${attemptId}/answers/${answerId}/`, body, { headers: this.headers() });
    }
    submitAttempt(attemptId: number): Observable<Attempt> { return this.http.post<Attempt>(`/api/attempts/${attemptId}/submit/`, {}, { headers: this.headers() }); }
    createTest(body: {
        title: string;
        description: string;
        difficulty: 'beginner' | 'intermediate' | 'advanced';
        time_limit_minutes: number;
        status: 'published';
        questions: Array<{
            question_text: string;
            points: number;
            options: Array<{
                option_text: string;
                is_correct: boolean;
            }>;
        }>;
    }): Observable<TestItem> {
        return this.http.post<TestItem>('/api/tests/', body, { headers: this.headers() });
    }
    publishTest(testId: number): Observable<TestItem> {
        return this.http.patch<TestItem>(`/api/tests/${testId}/`, { status: 'published' }, { headers: this.headers() });
    }
    createQuestion(testId: number, questionText: string, points: number): Observable<Question> {
        return this.http.post<Question>(`/api/tests/${testId}/questions/`, { test: testId, question_text: questionText, question_type: 'multiple_choice', points }, { headers: this.headers() });
    }
    createOption(questionId: number, optionText: string, isCorrect: boolean): Observable<AnswerOption> {
        return this.http.post<AnswerOption>(`/api/questions/${questionId}/options/`, { question: questionId, option_text: optionText, is_correct: isCorrect }, { headers: this.headers() });
    }
}
export const authGuard: CanActivateFn = () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    return auth.isLoggedIn ? true : router.createUrlTree(['/login']);
};
export const roleGuard = (role: Account['role']): CanActivateFn => () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    if (!auth.isLoggedIn)
        return router.createUrlTree(['/login']);
    return auth.user?.role === role ? true : router.createUrlTree([auth.user?.role === 'teacher' ? '/teacher/tests' : '/tests']);
};
