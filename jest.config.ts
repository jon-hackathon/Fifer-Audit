import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({
  dir: "./",
});

const config: Config = {
  testEnvironment: "node",
  testMatch: [
    "<rootDir>/tests/**/*.test.{ts,tsx}",
  ],
  setupFilesAfterEnv: ["<rootDir>/tests/setup.ts"],
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  testEnvironmentOptions: {
    // jsdom for component tests
  },
  collectCoverageFrom: [
    "src/lib/**/*.ts",
    "src/app/api/**/*.ts",
    "!src/**/*.d.ts",
  ],
  coverageThreshold: {
    global: {
      lines: 50,
      functions: 50,
    },
  },
  coverageReporters: ["text", "lcov"],
};

// createJestConfig applies Next.js transforms (TypeScript, JSX, path aliases)
export default createJestConfig(config);
