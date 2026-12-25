import { test, expect } from "@playwright/test";
import type { UserView } from "@al/shared";

function makeUser(role: UserView["role"]): UserView {
  return {
    id: "user-1",
    email: `${role.toLowerCase()}@example.com`,
    role,
    displayName: `Test ${role}`,
    avatar: null,
    twoFactorEnabled: false,
    createdAt: new Date().toISOString(),
  };
}

async function setupAuth(page: import("@playwright/test").Page, user: UserView) {
  // Navigate to the app to get a document, write sessionStorage, then the next
  // page.goto() will mount React with the user already in sessionStorage.
  await page.goto("/");
  await page.evaluate((u) => {
    sessionStorage.setItem("currentUser", JSON.stringify(u));
  }, user);
}

function mockLiveApis(page: import("@playwright/test").Page, sessionId: string) {
  page.route("**/api/v1/notifications**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ notifications: [], unread: 0 }),
    }),
  );

  page.route(`**/api/v1/live/sessions/${sessionId}/token`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        token: "mock-jwt-token",
        roomId: "room-test-123",
        provider: "jitsi",
        sessionId,
        url: null,
        expiresAt: new Date(Date.now() + 120_000).toISOString(),
      }),
    }),
  );

  page.route(`**/api/v1/live/sessions/${sessionId}/attendance`, (route) => {
    if (route.request().method() === "POST") {
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ sessionId, userId: "user-1" }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        attendance: [
          { id: "att-1", userId: "user-1", joinedAt: new Date().toISOString() },
          { id: "att-2", userId: "user-2", joinedAt: new Date().toISOString() },
        ],
      }),
    });
  });

  page.route(`**/api/v1/live/sessions/${sessionId}/messages`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ messages: [] }),
    }),
  );
}

test.describe("LiveClassPage", () => {
  const SESSION_ID = "session-abc-123";

  test("renders the Live Class heading", async ({ page }) => {
    mockLiveApis(page, SESSION_ID);
    await setupAuth(page, makeUser("STUDENT"));
    await page.goto(`/live/${SESSION_ID}`);
    // Verify the page renders at all — the h1 is always present
    await expect(page.getByRole("heading", { name: /live class/i })).toBeVisible({ timeout: 10000 });
  });

  test("renders room ID in session info banner after token loads", async ({ page }) => {
    mockLiveApis(page, SESSION_ID);
    await setupAuth(page, makeUser("STUDENT"));
    await page.goto(`/live/${SESSION_ID}`);

    await expect(page.getByTestId("room-id")).toHaveText("room-test-123", { timeout: 10000 });
  });

  test("shows end-session button for TUTOR role", async ({ page }) => {
    mockLiveApis(page, SESSION_ID);
    await setupAuth(page, makeUser("TUTOR"));
    await page.goto(`/live/${SESSION_ID}`);

    await expect(page.getByTestId("room-id")).toHaveText("room-test-123", { timeout: 10000 });
    await expect(page.getByRole("button", { name: /end session/i })).toBeVisible();
  });

  test("does NOT show end-session button for STUDENT role", async ({ page }) => {
    mockLiveApis(page, SESSION_ID);
    await setupAuth(page, makeUser("STUDENT"));
    await page.goto(`/live/${SESSION_ID}`);

    await expect(page.getByTestId("room-id")).toHaveText("room-test-123", { timeout: 10000 });
    await expect(page.getByRole("button", { name: /end session/i })).not.toBeVisible();
  });

  test("Jitsi iframe container is present in DOM", async ({ page }) => {
    mockLiveApis(page, SESSION_ID);
    await setupAuth(page, makeUser("STUDENT"));
    await page.goto(`/live/${SESSION_ID}`);

    await expect(page.getByTestId("session-info")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#jitsi-container")).toBeVisible();
  });
});
