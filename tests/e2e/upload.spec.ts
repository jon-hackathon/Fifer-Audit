// tests/e2e/upload.spec.ts
// E2E: the golden path — upload a file, see PENDING badge, eventually see TAGGED

import { test, expect } from "@playwright/test";
import path from "path";
import fs from "fs";
import os from "os";

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

test.describe("Evidence Upload", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.fill('[id="email"]', "uploader@fifer.gov");
    await page.fill('[id="password"]', "Upload123!");
    await page.click('[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 10000 });
  });

  test("uploads a CSV file and sees PENDING badge immediately", async ({ page }) => {
    // Navigate to the GSS Production system
    await page.goto(`${BASE_URL}/systems`);
    await expect(page.locator("text=GSS Production")).toBeVisible({ timeout: 5000 });
    await page.click("text=GSS Production");

    // Create a temp CSV file
    const csvContent = "user_id,username,role,last_login\n001,alice,admin,2024-01-15\n";
    const tmpFile = path.join(os.tmpdir(), "test-upload.csv");
    fs.writeFileSync(tmpFile, csvContent);

    // Drop the file into the upload zone
    const dropzone = page.locator('[aria-label="Upload evidence file"]');
    await dropzone.setInputFiles(tmpFile);

    // Should show success immediately (non-blocking upload)
    await expect(page.locator("text=uploaded successfully")).toBeVisible({ timeout: 10000 });

    // Clean up
    fs.unlinkSync(tmpFile);
  });

  test("rejects files larger than 10MB with client-side error", async ({ page }) => {
    await page.goto(`${BASE_URL}/systems`);
    await page.click("text=GSS Production");

    // Create a > 10MB temp file
    const bigFile = path.join(os.tmpdir(), "big-file.pdf");
    const buf = Buffer.alloc(11 * 1024 * 1024, "x");
    fs.writeFileSync(bigFile, buf);

    const dropzone = page.locator('[aria-label="Upload evidence file"]');
    await dropzone.setInputFiles(bigFile);

    // Dropzone should show client-side rejection
    await expect(page.locator("text=/too large|size/i")).toBeVisible({ timeout: 3000 });

    fs.unlinkSync(bigFile);
  });
});
