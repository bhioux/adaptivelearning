import { test, expect } from "@playwright/test";
import type { UserView } from "@al/shared";

function makeUser(role: UserView["role"]): UserView {
  return {
    id: `user-${role.toLowerCase()}`,
    email: `${role.toLowerCase()}@example.com`,
    role,
    displayName: `Test ${role}`,
    avatar: null,
    twoFactorEnabled: false,
    createdAt: new Date().toISOString(),
  };
}

async function setAuthUser(page: import("@playwright/test").Page, user: UserView) {
  await page.evaluate((u) => {
    sessionStorage.setItem("currentUser", JSON.stringify(u));
  }, user);
}

function mockEmptyApis(page: import("@playwright/test").Page) {
  page.route("**/api/v1/classes", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  page.route("**/api/v1/progress", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  );
  page.route("**/api/v1/feed", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  page.route("**/api/v1/submissions/pending", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  page.route("**/api/v1/billing/tutor-stats/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  );
  page.route("**/api/v1/parents/students", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  page.route("**/api/v1/users", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  page.route("**/api/v1/audit/logs", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
  page.route("**/api/v1/billing/work-logs", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: "[]" })
  );
}

test.describe("Role dashboards", () => {
  test("student dashboard renders for STUDENT role", async ({ page }) => {
    await mockEmptyApis(page);
    await page.goto("/login");
    await setAuthUser(page, makeUser("STUDENT"));
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /student dashboard/i })).toBeVisible();
  });

  test("tutor dashboard renders for TUTOR role", async ({ page }) => {
    await mockEmptyApis(page);
    await page.goto("/login");
    await setAuthUser(page, makeUser("TUTOR"));
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /tutor dashboard/i })).toBeVisible();
  });

  test("parent dashboard renders for PARENT role", async ({ page }) => {
    await mockEmptyApis(page);
    await page.goto("/login");
    await setAuthUser(page, makeUser("PARENT"));
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /parent dashboard/i })).toBeVisible();
  });

  test("admin dashboard renders for ADMIN role", async ({ page }) => {
    await mockEmptyApis(page);
    await page.goto("/login");
    await setAuthUser(page, makeUser("ADMIN"));
    await page.goto("/dashboard");
    await expect(page.getByRole("heading", { name: /admin dashboard/i })).toBeVisible();
  });
});
