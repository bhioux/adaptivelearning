# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: smoke.spec.ts >> adaptive learning web app >> student reaches dashboard and feed
- Location: e2e\smoke.spec.ts:37:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/
Call log:
  - navigating to "http://localhost:5173/", waiting until "load"

```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | const PASSWORD = "adaptivelearning-dev-pass";
  4  | 
  5  | async function login(page: import("@playwright/test").Page, email: string) {
> 6  |   await page.goto("/");
     |              ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/
  7  |   await page.getByLabel("Email").fill(email);
  8  |   await page.getByLabel("Password").fill(PASSWORD);
  9  |   await page.getByRole("button", { name: /sign in/i }).click();
  10 |   await page.getByRole("heading", { name: "Hello Samira" }).waitFor({ timeout: 20000 });
  11 | }
  12 | 
  13 | test.describe("adaptive learning web app", () => {
  14 |   test("admin reaches all admin screens", async ({ page }) => {
  15 |     await login(page, "admin@adaptivelearning.com");
  16 |     for (const [path, heading] of [
  17 |       ["/", "My courses"],
  18 |       ["/admin", "Admin console"],
  19 |       ["/authoring", "Authoring"],
  20 |       ["/grading", "Grading queue"],
  21 |       ["/live", "Live classroom"],
  22 |       ["/feed", "Social feed"],
  23 |       ["/inbox", "Inbox"],
  24 |       ["/onboarding", "Tutor onboarding"],
  25 |     ] as const) {
  26 |       await page.goto(`/#${path}`);
  27 |       await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 15000 });
  28 |     }
  29 |   });
  30 | 
  31 |   test("tutor reaches grading", async ({ page }) => {
  32 |     await login(page, "tutor@adaptivelearning.com");
  33 |     await page.goto("/#/grading");
  34 |     await expect(page.getByRole("heading", { name: "Grading queue" })).toBeVisible();
  35 |   });
  36 | 
  37 |   test("student reaches dashboard and feed", async ({ page }) => {
  38 |     await login(page, "student@adaptivelearning.com");
  39 |     await expect(page.getByRole("heading", { name: "Hello Samira" })).toBeVisible();
  40 |     await page.goto("/#/feed");
  41 |     await expect(page.getByRole("heading", { name: "Social feed" })).toBeVisible();
  42 |   });
  43 | 
  44 |   test("parent reaches parent portal", async ({ page }) => {
  45 |     await login(page, "parent@adaptivelearning.com");
  46 |     await page.goto("/#/parent");
  47 |     await expect(page.getByRole("heading", { name: "Parent portal" })).toBeVisible();
  48 |   });
  49 | 
  50 |   test("course player opens a lesson", async ({ page }) => {
  51 |     await login(page, "student@adaptivelearning.com");
  52 |     const courses = await page.evaluate(async () => {
  53 |       const token = localStorage.getItem("al-token");
  54 |       const res = await fetch("/api/v1/courses", { headers: { Authorization: `Bearer ${token}` } });
  55 |       const data = await res.json();
  56 |       return data.courses as { id: string; title: string }[];
  57 |     });
  58 |     expect(courses.length).toBeGreaterThan(0);
  59 |     await page.goto(`/#/courses/${courses[0].id}`);
  60 |     await expect(page.locator(".lesson-item").first()).toBeVisible({ timeout: 15000 });
  61 |     await expect(page.getByRole("heading", { name: courses[0].title })).toBeVisible();
  62 |   });
  63 | });
```