import { defineConfig } from "@playwright/test";

const externalBaseURL = process.env.E2E_BASE_URL?.replace(/\/+$/, "");
if (externalBaseURL && !process.env.WS_BASE_URL) {
    process.env.WS_BASE_URL = `${externalBaseURL}/ws`;
}

export default defineConfig({
    testDir: "./tests",
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: 0,
    workers: externalBaseURL ? 1 : (process.env.CI ? 3 : 2),
    reporter: [["html", { open: "never" }], ["list"]],
    timeout: 30_000,
    use: {
        baseURL: externalBaseURL,
        trace: "on-first-retry",
        // Specs already attach named full-page screenshots through snap(); an
        // unconditional per-test screenshot duplicated every attachment pair.
        screenshot: "only-on-failure",
        // No auth in test Docker setup
        httpCredentials: undefined,
    },
    projects: [
        {
            name: "chromium",
            use: {
                browserName: "chromium",
                viewport: { width: 1280, height: 800 },
            },
        },
    ],
});
