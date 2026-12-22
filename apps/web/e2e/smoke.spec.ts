import { expect, test } from "@playwright/test";

const PASSWORD = "adaptivelearning-dev-pass";

async function login(page: import("@playwright/test").Page, email: string) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.getByRole("heading", { name: "Hello Samira" }).waitFor({ timeout: 20000 });
}

test.describe("adaptive learning web app", () => {
  test("admin reaches all admin screens", async ({ page }) => {
    await login(page, "admin@adaptivelearning.com");
    for (const [path, heading] of [
      ["/", "My courses"],
      ["/admin", "Admin console"],
      ["/authoring", "Authoring"],
      ["/grading", "Grading queue"],
      ["/live", "Live classroom"],
      ["/feed", "Social feed"],
      ["/inbox", "Inbox"],
      ["/onboarding", "Tutor onboarding"],
    ] as const) {
      await page.goto(`/#${path}`);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible({ timeout: 15000 });
    }
  });

  test("tutor reaches grading", async ({ page }) => {
    await login(page, "tutor@adaptivelearning.com");
    await page.goto("/#/grading");
    await expect(page.getByRole("heading", { name: "Grading queue" })).toBeVisible();
  });

  test("student reaches dashboard and feed", async ({ page }) => {
    await login(page, "student@adaptivelearning.com");
    await expect(page.getByRole("heading", { name: "Hello Samira" })).toBeVisible();
    await page.goto("/#/feed");
    await expect(page.getByRole("heading", { name: "Social feed" })).toBeVisible();
  });

  test("parent reaches parent portal", async ({ page }) => {
    await login(page, "parent@adaptivelearning.com");
    await page.goto("/#/parent");
    await expect(page.getByRole("heading", { name: "Parent portal" })).toBeVisible();
  });

  test("course player opens a lesson", async ({ page }) => {
    await login(page, "student@adaptivelearning.com");
    const courses = await page.evaluate(async () => {
      const token = localStorage.getItem("al-token");
      const res = await fetch("/api/v1/courses", { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json();
      return data.courses as { id: string; title: string }[];
    });
    expect(courses.length).toBeGreaterThan(0);
    await page.goto(`/#/courses/${courses[0].id}`);
    await expect(page.locator(".lesson-item").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("heading", { name: courses[0].title })).toBeVisible();
  });
});