import { test, expect } from "@playwright/test";

// Mock a valid live session and join token so the spec does not need a real Jitsi/backend.
function mockLiveSession(page: import("@playwright/test").Page, sessionId: string, role: "TUTOR" | "STUDENT") {
  page.route("**/api/v1/auth/me", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ id: "user-1", email: "test@example.com", role }),
    })
  );
  page.route(`**/api/v1/live/sessions/${sessionId}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: sessionId,
        classArmId: "arm-1",
        roomId: "room-test-123",
        startedAt: new Date().toISOString(),
        endedAt: null,
        armName: "Arm A",
        attendanceCount: 2,
      }),
    })
  );
  page.route(`**/api/v1/live/sessions/${sessionId}/token`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ token: "mock-jwt-token", roomId: "room-test-123", provider: "jitsi" }),
    })
  );
  page.route(`**/api/v1/live/sessions/${sessionId}/attendance`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        attendance: [
          { id: "att-1", userId: "user-1", joinedAt: new Date().toISOString() },
          { id: "att-2", userId: "user-2", joinedAt: new Date().toISOString() },
        ],
      }),
    })
  );
}

test.describe("LiveClassPage", () => {
  const SESSION_ID = "session-abc-123";

  test("renders session info and attendance list for a student", async ({ page }) => {
    mockLiveSession(page, SESSION_ID, "STUDENT");

    // Set the auth user in sessionStorage before navigating
    await page.goto("/login");
    await page.evaluate(() => {
      sessionStorage.setItem(
        "currentUser",
        JSON.stringify({ id: "user-1", email: "test@example.com", role: "STUDENT" })
      );
    });

    await page.goto(`/live/${SESSION_ID}`);

    // Session heading / room info should appear
    await expect(page.getByText(/room-test-123/i)).toBeVisible({ timeout: 10000 });

    // Attendance count
    await expect(page.getByText(/2/)).toBeVisible();
  });

  test("shows end-session button for TUTOR role", async ({ page }) => {
    mockLiveSession(page, SESSION_ID, "TUTOR");

    await page.goto("/login");
    await page.evaluate(() => {
      sessionStorage.setItem(
        "currentUser",
        JSON.stringify({ id: "user-1", email: "tutor@example.com", role: "TUTOR" })
      );
    });

    await page.goto(`/live/${SESSION_ID}`);
    await expect(page.getByRole("button", { name: /end session/i })).toBeVisible({ timeout: 10000 });
  });

  test("does NOT show end-session button for STUDENT role", async ({ page }) => {
    mockLiveSession(page, SESSION_ID, "STUDENT");

    await page.goto("/login");
    await page.evaluate(() => {
      sessionStorage.setItem(
        "currentUser",
        JSON.stringify({ id: "user-1", email: "student@example.com", role: "STUDENT" })
      );
    });

    await page.goto(`/live/${SESSION_ID}`);
    // Wait for page to load by confirming something else is visible
    await expect(page.getByText(/room-test-123/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("button", { name: /end session/i })).not.toBeVisible();
  });

  test("Jitsi iframe container is present", async ({ page }) => {
    mockLiveSession(page, SESSION_ID, "STUDENT");

    await page.goto("/login");
    await page.evaluate(() => {
      sessionStorage.setItem(
        "currentUser",
        JSON.stringify({ id: "user-1", email: "student@example.com", role: "STUDENT" })
      );
    });

    await page.goto(`/live/${SESSION_ID}`);
    // The Jitsi mount target div should be in the DOM
    await expect(page.locator("#jitsi-container")).toBeVisible({ timeout: 10000 });
  });
});
