# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: course-player.spec.ts >> Course player >> clicking a lesson shows lesson content
- Location: e2e\course-player.spec.ts:96:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/login
Call log:
  - navigating to "http://localhost:5173/login", waiting until "load"

```

# Test source

```ts
  1   | import { test, expect } from "@playwright/test";
  2   | import type { UserView } from "@al/shared";
  3   | 
  4   | const studentUser: UserView = {
  5   |   id: "student-1",
  6   |   email: "student@example.com",
  7   |   role: "STUDENT",
  8   |   displayName: "Test Student",
  9   |   avatar: null,
  10  |   twoFactorEnabled: false,
  11  |   createdAt: new Date().toISOString(),
  12  | };
  13  | 
  14  | test.describe("Course player", () => {
  15  |   test.beforeEach(async ({ page }) => {
  16  |     // Set authenticated student in sessionStorage
> 17  |     await page.goto("/login");
      |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/login
  18  |     await page.evaluate((u) => {
  19  |       sessionStorage.setItem("currentUser", JSON.stringify(u));
  20  |     }, studentUser);
  21  | 
  22  |     // Mock modules endpoint
  23  |     page.route("**/api/v1/courses/course-1/modules", (route) => {
  24  |       route.fulfill({
  25  |         status: 200,
  26  |         contentType: "application/json",
  27  |         body: JSON.stringify([
  28  |           {
  29  |             id: "module-1",
  30  |             courseId: "course-1",
  31  |             title: "Introduction Module",
  32  |             order: 1,
  33  |             contentUrl: null,
  34  |             videoUrl: null,
  35  |             createdAt: new Date().toISOString(),
  36  |             updatedAt: new Date().toISOString(),
  37  |           },
  38  |         ]),
  39  |       });
  40  |     });
  41  | 
  42  |     // Mock lessons endpoint for the module
  43  |     page.route("**/api/v1/modules/module-1/lessons", (route) => {
  44  |       route.fulfill({
  45  |         status: 200,
  46  |         contentType: "application/json",
  47  |         body: JSON.stringify([
  48  |           {
  49  |             id: "lesson-1",
  50  |             moduleId: "module-1",
  51  |             title: "Welcome Lesson",
  52  |             order: 1,
  53  |             content: null,
  54  |             durationSeconds: null,
  55  |             createdAt: new Date().toISOString(),
  56  |             updatedAt: new Date().toISOString(),
  57  |           },
  58  |         ]),
  59  |       });
  60  |     });
  61  | 
  62  |     // Mock lesson detail — no video
  63  |     page.route("**/api/v1/lessons/lesson-1", (route) => {
  64  |       route.fulfill({
  65  |         status: 200,
  66  |         contentType: "application/json",
  67  |         body: JSON.stringify({
  68  |           id: "lesson-1",
  69  |           moduleId: "module-1",
  70  |           title: "Welcome Lesson",
  71  |           order: 1,
  72  |           content: null,
  73  |           durationSeconds: null,
  74  |           createdAt: new Date().toISOString(),
  75  |           updatedAt: new Date().toISOString(),
  76  |         }),
  77  |       });
  78  |     });
  79  | 
  80  |     // Mock video endpoint — no video
  81  |     page.route("**/api/v1/lessons/lesson-1/video", (route) => {
  82  |       route.fulfill({
  83  |         status: 404,
  84  |         contentType: "application/json",
  85  |         body: JSON.stringify({ message: "No video" }),
  86  |       });
  87  |     });
  88  |   });
  89  | 
  90  |   test("sidebar renders with module name", async ({ page }) => {
  91  |     await page.goto("/courses/course-1");
  92  |     // Expand the module by clicking its button
  93  |     await expect(page.getByRole("button", { name: /introduction module/i })).toBeVisible();
  94  |   });
  95  | 
  96  |   test("clicking a lesson shows lesson content", async ({ page }) => {
  97  |     await page.goto("/courses/course-1");
  98  |     // Click the module to expand
  99  |     await page.getByRole("button", { name: /introduction module/i }).click();
  100 |     // Click the lesson
  101 |     await page.getByRole("button", { name: /welcome lesson/i }).click();
  102 |     // Should show lesson heading
  103 |     await expect(page.getByRole("heading", { name: /welcome lesson/i })).toBeVisible();
  104 |   });
  105 | });
  106 | 
```