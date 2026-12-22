# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: dashboard.spec.ts >> Role dashboards >> student dashboard renders for STUDENT role
- Location: e2e\dashboard.spec.ts:53:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/login
Call log:
  - navigating to "http://localhost:5173/login", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | import type { UserView } from "@al/shared";
  3  | 
  4  | function makeUser(role: UserView["role"]): UserView {
  5  |   return {
  6  |     id: `user-${role.toLowerCase()}`,
  7  |     email: `${role.toLowerCase()}@example.com`,
  8  |     role,
  9  |     displayName: `Test ${role}`,
  10 |     avatar: null,
  11 |     twoFactorEnabled: false,
  12 |     createdAt: new Date().toISOString(),
  13 |   };
  14 | }
  15 | 
  16 | async function setAuthUser(page: import("@playwright/test").Page, user: UserView) {
  17 |   await page.evaluate((u) => {
  18 |     sessionStorage.setItem("currentUser", JSON.stringify(u));
  19 |   }, user);
  20 | }
  21 | 
  22 | function mockEmptyApis(page: import("@playwright/test").Page) {
  23 |   page.route("**/api/v1/classes", (r) =>
  24 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  25 |   );
  26 |   page.route("**/api/v1/progress", (r) =>
  27 |     r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  28 |   );
  29 |   page.route("**/api/v1/feed", (r) =>
  30 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  31 |   );
  32 |   page.route("**/api/v1/submissions/pending", (r) =>
  33 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  34 |   );
  35 |   page.route("**/api/v1/billing/tutor-stats/**", (r) =>
  36 |     r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  37 |   );
  38 |   page.route("**/api/v1/parents/students", (r) =>
  39 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  40 |   );
  41 |   page.route("**/api/v1/users", (r) =>
  42 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  43 |   );
  44 |   page.route("**/api/v1/audit/logs", (r) =>
  45 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  46 |   );
  47 |   page.route("**/api/v1/billing/work-logs", (r) =>
  48 |     r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  49 |   );
  50 | }
  51 | 
  52 | test.describe("Role dashboards", () => {
  53 |   test("student dashboard renders for STUDENT role", async ({ page }) => {
  54 |     await mockEmptyApis(page);
> 55 |     await page.goto("/login");
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/login
  56 |     await setAuthUser(page, makeUser("STUDENT"));
  57 |     await page.goto("/dashboard");
  58 |     await expect(page.getByRole("heading", { name: /student dashboard/i })).toBeVisible();
  59 |   });
  60 | 
  61 |   test("tutor dashboard renders for TUTOR role", async ({ page }) => {
  62 |     await mockEmptyApis(page);
  63 |     await page.goto("/login");
  64 |     await setAuthUser(page, makeUser("TUTOR"));
  65 |     await page.goto("/dashboard");
  66 |     await expect(page.getByRole("heading", { name: /tutor dashboard/i })).toBeVisible();
  67 |   });
  68 | 
  69 |   test("parent dashboard renders for PARENT role", async ({ page }) => {
  70 |     await mockEmptyApis(page);
  71 |     await page.goto("/login");
  72 |     await setAuthUser(page, makeUser("PARENT"));
  73 |     await page.goto("/dashboard");
  74 |     await expect(page.getByRole("heading", { name: /parent dashboard/i })).toBeVisible();
  75 |   });
  76 | 
  77 |   test("admin dashboard renders for ADMIN role", async ({ page }) => {
  78 |     await mockEmptyApis(page);
  79 |     await page.goto("/login");
  80 |     await setAuthUser(page, makeUser("ADMIN"));
  81 |     await page.goto("/dashboard");
  82 |     await expect(page.getByRole("heading", { name: /admin dashboard/i })).toBeVisible();
  83 |   });
  84 | });
  85 | 
```