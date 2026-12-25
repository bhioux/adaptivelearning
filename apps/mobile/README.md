# Adaptive Learning — Flutter Mobile App

## Prerequisites

- Flutter >= 3.24 (includes Dart >= 3.5)
- A running backend at an accessible URL (default: `http://10.0.2.2:8000` for Android emulator)

## Regenerate Platform Folders

This repo does not commit generated platform folders. To regenerate locally:

```bash
cd apps/mobile
flutter create . --project-name adaptive_learning
```

This creates `android/`, `ios/`, `web/`, etc. from the existing `pubspec.yaml` and `lib/`.

## Run the App

```bash
cd apps/mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8000
```

Substitute `http://10.0.2.2:8000` with your backend's LAN IP when running on a real device.

## Auth Contract

Bearer token authentication:
- `POST /api/v1/auth/login` returns `{ accessToken, refreshToken, tfaRequired, sessionId? }`
- Tokens stored in `shared_preferences`
- Every API call sets `Authorization: Bearer <accessToken>`
- On 401: automatically refresh via `POST /auth/refresh` with body `{ refreshToken }`, then retry once
- On refresh failure: tokens cleared, user redirected to login

## Endpoints Consumed

| Screen | Method | Endpoint |
|---|---|---|
| Auth | POST | /api/v1/auth/login |
| Auth | POST | /api/v1/auth/verify-2fa |
| Auth | POST | /auth/refresh |
| StudentHome | GET | /api/v1/courses |
| StudentHome | GET | /api/v1/progress |
| StudentHome | GET | /api/v1/feed |
| TutorHome | GET | /api/v1/classes?tutorId={id} |
| TutorHome | GET | /api/v1/submissions/pending |
| TutorHome | GET | /api/v1/billing/tutor-stats/{id} |
| ParentHome | GET | /api/v1/parents/students |
| AdminHome | GET | /api/v1/users |
| AdminHome | GET | /api/v1/tutor/applications?status=pending |
| AdminHome | GET | /api/v1/news?status=pending |
| CourseList | GET | /api/v1/courses |
| CoursePlayer | POST | /proctoring/sessions |
| CoursePlayer | POST | /adaptive/next |
| CoursePlayer | POST | /api/v1/progress |
| CoursePlayer | POST | /api/v1/progress/complete |
| CoursePlayer | GET | /api/v1/certificates/{courseId}/{userId} |
| LiveScreen | GET | /api/v1/live/sessions/{id} |
| LiveScreen | GET | /api/v1/live/sessions/{id}/attendance |
| LiveScreen | GET | /api/v1/live/sessions/{id}/messages |
| LiveScreen | POST | /api/v1/live/sessions/{id}/messages |
| LiveScreen | POST | /live/sessions/{id}/attendance |
| FeedScreen | GET | /api/v1/feed |
| FeedScreen | GET | /api/v1/feed/prefs |
| FeedScreen | PUT | /api/v1/feed/prefs |
