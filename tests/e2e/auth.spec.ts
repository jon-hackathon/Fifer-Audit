// tests/e2e/auth.spec.ts
// E2E: login / logout flows

import { test, expect } from "@playwright/test";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

test.describe("Authentication", () => {
  test("redirects unauthenticated user to login", async ({ page }) => {
    await page.goto(`${BASE_URL}/dashboard`);
    await expect(page).toHaveURL(/\/login/);
  });

  test("shows error for invalid credentials", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('[id="email"]', "wrong@fifer.gov");
    await page.fill('[id="password"]', "WrongPassword123!");
    await page.click('[type="submit"]');

    await expect(page.locator('[role="alert"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[role="alert"]')).toContainText(/invalid/i);
  });

  test("logs in successfully with valid credentials", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('[id="email"]', "reviewer@fifer.gov");
    await page.fill('[id="password"]', "Review123!");
    await page.click('[type="submit"]');

    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
    await expect(page.locator("text=Evidence Dashboard")).toBeVisible();
  });

  test("signs out and redirects to login", async ({ page }) => {
    // Sign in first
    await page.goto(`${BASE_URL}/login`);
    await page.fill('[id="email"]', "reviewer@fifer.gov");
    await page.fill('[id="password"]', "Review123!");
    await page.click('[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });

    // Find and click user menu
    await page.click('[aria-label="User menu"]');
    await page.click("text=Sign out");

    await expect(page).toHaveURL(/\/login/, { timeout: 5000 });
  });

  test("UPLOADER cannot access /admin/users", async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('[id="email"]', "uploader@fifer.gov");
    await page.fill('[id="password"]', "Upload123!");
    await page.click('[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });

    // Direct navigation to admin should redirect
    await page.goto(`${BASE_URL}/admin/users`);
    await expect(page).not.toHaveURL(/\/admin\/users/);
  });
});
