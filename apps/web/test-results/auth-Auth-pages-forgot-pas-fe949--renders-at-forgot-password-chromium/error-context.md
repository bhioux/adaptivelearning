# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> Auth pages >> forgot password page renders at /forgot-password
- Location: e2e\auth.spec.ts:48:3

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/forgot-password
Call log:
  - navigating to "http://localhost:5173/forgot-password", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | 
  3  | test.describe("Auth pages", () => {
  4  |   test("login page renders at /login", async ({ page }) => {
  5  |     await page.goto("/login");
  6  |     await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
  7  |     await expect(page.getByLabel(/email/i)).toBeVisible();
  8  |     await expect(page.getByLabel(/password/i)).toBeVisible();
  9  |   });
  10 | 
  11 |   test("invalid credentials show error message", async ({ page }) => {
  12 |     await page.route("**/api/v1/auth/login", (route) => {
  13 |       route.fulfill({
  14 |         status: 401,
  15 |         contentType: "application/json",
  16 |         body: JSON.stringify({ message: "Invalid credentials" }),
  17 |       });
  18 |     });
  19 | 
  20 |     await page.goto("/login");
  21 |     await page.getByLabel(/email/i).fill("bad@example.com");
  22 |     await page.getByLabel(/password/i).fill("wrongpassword");
  23 |     await page.getByRole("button", { name: /sign in/i }).click();
  24 |     await expect(page.getByText(/invalid credentials/i)).toBeVisible();
  25 |   });
  26 | 
  27 |   test("2FA redirect — mock login returns tfaRequired", async ({ page }) => {
  28 |     await page.route("**/api/v1/auth/login", (route) => {
  29 |       route.fulfill({
  30 |         status: 200,
  31 |         contentType: "application/json",
  32 |         body: JSON.stringify({
  33 |           tfaRequired: true,
  34 |           sessionId: "test-session",
  35 |           userId: "user-1",
  36 |           message: "2FA required",
  37 |         }),
  38 |       });
  39 |     });
  40 | 
  41 |     await page.goto("/login");
  42 |     await page.getByLabel(/email/i).fill("user@example.com");
  43 |     await page.getByLabel(/password/i).fill("password123");
  44 |     await page.getByRole("button", { name: /sign in/i }).click();
  45 |     await expect(page).toHaveURL(/\/verify-2fa/);
  46 |   });
  47 | 
  48 |   test("forgot password page renders at /forgot-password", async ({ page }) => {
> 49 |     await page.goto("/forgot-password");
     |                ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:5173/forgot-password
  50 |     await expect(page.getByRole("heading", { name: /forgot your password/i })).toBeVisible();
  51 |     await expect(page.getByLabel(/email/i)).toBeVisible();
  52 |   });
  53 | 
  54 |   test("unauthenticated access to /dashboard redirects to /login", async ({ page }) => {
  55 |     // Clear sessionStorage to ensure no stored user
  56 |     await page.evaluate(() => sessionStorage.clear());
  57 |     await page.goto("/dashboard");
  58 |     await expect(page).toHaveURL(/\/login/);
  59 |   });
  60 | });
  61 | 
```