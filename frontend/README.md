# Basis frontend

An Angular starter for the Django online testing system. It includes an editorial-style landing page, sign-in, and an account page. Teachers can view the account directory; students see their own account.

Each Angular component keeps its TypeScript logic in a `.component.ts` file, its template in a matching `.component.html` file, and page-specific styles in a matching `.component.css` file. Shared design tokens, navigation, and base styles live in `src/styles.css`.

Students are sent to the published tests after sign-in or registration. They can take a test, where answers autosave to Django and the browser, resume an unfinished attempt after reload, and automatically submit when its server-based time limit expires. Unanswered questions count as zero. Teachers are sent to their classroom, where they can publish multiple-choice tests with answer options.

## Run locally

Install the Python dependencies from the repository root, then start Django:

```powershell
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

In a second terminal:

```powershell
cd frontend
npm install
npm start
```

Open `http://localhost:4200`. The Angular dev server proxies `/api` to Django at `http://127.0.0.1:8000`, so local development does not need a separate CORS setup. Set up a Django user with `role="teacher"` or `role="student"` in the admin to sign in.

Registration offers student and teacher roles. Teacher registration uses the demo invitation code `123`. You can override it before starting Django if needed:

```powershell
$env:TEACHER_REGISTRATION_CODE = "123"
python manage.py runserver
```

Student registration does not need the code. The level check is assembled from published multiple-choice tests: publish at least two beginner questions, two intermediate questions, and one advanced question. The student answers five questions and the server saves their estimated level to their account. Four or five correct answers including the advanced question gives Advanced; three or more including an intermediate question gives Intermediate; other results give Beginner.

## API routes used

- `POST /api/auth/login/` checks credentials and returns the public account profile.
- `POST /api/auth/register/` creates a student account, or a teacher account when invitation code `123` (or the configured override) is supplied.
- `POST /api/auth/password-reset/` requests a one-time reset link; in demo mode Django prints the email in its terminal.
- `POST /api/auth/password-reset/confirm/` validates the link token and sets the new password.
- `POST /api/auth/password-change/` changes the password for the authenticated user after checking the current password.
- `GET /api/achievements/` returns the student's achievement progress, unlocked badges, and XP total.
- `GET` and `POST /api/level-assessment/` provide the five-question placement check and save the resulting level.
- `GET /api/accounts/me/` returns the signed-in user's profile.
- `GET /api/accounts/` returns the account directory to signed-in teachers.
- `GET /api/tests/`, `GET /api/my-attempts/` and the attempt endpoints power the student test list and test taking flow.
- Teacher test creation sends the test and its questions/options together to `POST /api/tests/`; Django saves the complete published test atomically.

After sign-in, the browser keeps credentials in session storage for the current tab and sends Django HTTP Basic authentication on protected requests. Use HTTPS outside local development.
