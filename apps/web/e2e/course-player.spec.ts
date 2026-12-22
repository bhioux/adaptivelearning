import { test, expect } from "@playwright/test";
import type { UserView } from "@al/shared";

const studentUser: UserView = {
  id: "student-1",
  email: "student@example.com",
  role: "STUDENT",
  displayName: "Test Student",
  avatar: null,
  twoFactorEnabled: false,
  createdAt: new Date().toISOString(),
};

test.describe("Course player", () => {
  test.beforeEach(async ({ page }) => {
    // Set authenticated student in sessionStorage
    await page.goto("/login");
    await page.evaluate((u) => {
      sessionStorage.setItem("currentUser", JSON.stringify(u));
    }, studentUser);

    // Mock modules endpoint
    page.route("**/api/v1/courses/course-1/modules", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "module-1",
            courseId: "course-1",
            title: "Introduction Module",
            order: 1,
            contentUrl: null,
            videoUrl: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]),
      });
    });

    // Mock lessons endpoint for the module
    page.route("**/api/v1/modules/module-1/lessons", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          {
            id: "lesson-1",
            moduleId: "module-1",
            title: "Welcome Lesson",
            order: 1,
            content: null,
            durationSeconds: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]),
      });
    });

    // Mock lesson detail — no video
    page.route("**/api/v1/lessons/lesson-1", (route) => {
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          id: "lesson-1",
          moduleId: "module-1",
          title: "Welcome Lesson",
          order: 1,
          content: null,
          durationSeconds: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      });
    });

    // Mock video endpoint — no video
    page.route("**/api/v1/lessons/lesson-1/video", (route) => {
      route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ message: "No video" }),
      });
    });
  });

  test("sidebar renders with module name", async ({ page }) => {
    await page.goto("/courses/course-1");
    // Expand the module by clicking its button
    await expect(page.getByRole("button", { name: /introduction module/i })).toBeVisible();
  });

  test("clicking a lesson shows lesson content", async ({ page }) => {
    await page.goto("/courses/course-1");
    // Click the module to expand
    await page.getByRole("button", { name: /introduction module/i }).click();
    // Click the lesson
    await page.getByRole("button", { name: /welcome lesson/i }).click();
    // Should show lesson heading
    await expect(page.getByRole("heading", { name: /welcome lesson/i })).toBeVisible();
  });
});
