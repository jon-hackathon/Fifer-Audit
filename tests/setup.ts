// tests/setup.ts
// Global test setup — runs before each test file

import "@testing-library/jest-dom";

// Ensure the upload dir exists for tests
import fs from "fs";
const testUploadDir = "/tmp/fifer-test-uploads";
if (!fs.existsSync(testUploadDir)) {
  fs.mkdirSync(testUploadDir, { recursive: true });
}
process.env.UPLOAD_DIR = testUploadDir;
process.env.NODE_ENV = "test";
