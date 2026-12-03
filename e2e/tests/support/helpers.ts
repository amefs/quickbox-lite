// SPDX-License-Identifier: GPL-3.0-or-later
//
// Shared helpers and worker-scoped mock server fixture for the Playwright specs.
//
// Playwright only collects `*.spec.ts` files, so importing from here does not
// register tests. When `E2E_BASE_URL` is unset, each worker runs an isolated
// `mock-server.js` instance on its own port so spec files can run in parallel
// without colliding over `/test/profile` state.

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test as base, expect, type Page, type TestInfo } from "@playwright/test";

export { expect, type Page, type TestInfo };

interface MockServerTarget {
    baseURL: string;
    wsBaseUrl: string;
}

interface TestFixtures {
    wsBaseUrl: string;
}

interface WorkerFixtures {
    mockServer: MockServerTarget;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
    mockServer: [async ({}, use, workerInfo) => {
        const externalBaseURL = process.env.E2E_BASE_URL?.replace(/\/+$/, "");
        if (externalBaseURL) {
            const wsBaseUrl = (process.env.WS_BASE_URL || `${externalBaseURL}/ws`).replace(/\/+$/, "");
            process.env.WS_BASE_URL = wsBaseUrl;
            await use({ baseURL: externalBaseURL, wsBaseUrl });
            return;
        }

        const basePort = Number(process.env.TEST_WS_PORT || "8575");
        const port = basePort + workerInfo.workerIndex;
        const host = process.env.TEST_WS_HOST || "127.0.0.1";
        const e2eRoot = path.resolve(__dirname, "../..");
        const mockServerScript = path.join(e2eRoot, "scripts", "mock-server.js");
        const readyDir = fs.mkdtempSync(path.join(os.tmpdir(), "quickbox-e2e-ready-"));
        const readyFile = path.join(readyDir, "ready");
        const outputChunks: string[] = [];

        const child = spawn(process.execPath, [mockServerScript], {
            cwd: e2eRoot,
            env: {
                ...process.env,
                TEST_WS_HOST: host,
                TEST_WS_PORT: String(port),
                TEST_SERVER_READY_FILE: readyFile,
            },
            stdio: ["ignore", "pipe", "pipe"],
        });

        const appendOutput = (chunk: Buffer | string) => {
            outputChunks.push(chunk.toString());
            if (outputChunks.length > 40) {
                outputChunks.shift();
            }
        };
        child.stdout?.on("data", appendOutput);
        child.stderr?.on("data", appendOutput);

        const state: {
            spawnError?: Error;
            exitInfo?: { code: number | null; signal: NodeJS.Signals | null };
        } = {};
        child.once("error", (error) => {
            state.spawnError = error;
        });
        child.once("exit", (code, signal) => {
            state.exitInfo = { code, signal };
        });

        try {
            const deadline = Date.now() + 60_000;
            while (!fs.existsSync(readyFile)) {
                if (state.spawnError) {
                    throw new Error(`Failed to start mock server on port ${port}: ${state.spawnError.message}`);
                }
                if (state.exitInfo) {
                    throw new Error(
                        `Mock server on port ${port} exited before becoming ready (code=${state.exitInfo.code}, signal=${state.exitInfo.signal}):\n${outputChunks.join("")}`,
                    );
                }
                if (Date.now() >= deadline) {
                    throw new Error(`Timed out waiting for mock server on port ${port}:\n${outputChunks.join("")}`);
                }
                await new Promise((resolve) => setTimeout(resolve, 25));
            }

            const connectHost = host === "0.0.0.0" ? "127.0.0.1" : host;
            const workerUrl = `http://${connectHost}:${port}`;
            process.env.WS_BASE_URL = workerUrl;
            await use({ baseURL: workerUrl, wsBaseUrl: workerUrl });
        } finally {
            if (child.exitCode === null && child.signalCode === null) {
                await new Promise<void>((resolve) => {
                    const killTimer = setTimeout(() => {
                        if (child.exitCode === null && child.signalCode === null) {
                            child.kill("SIGKILL");
                        }
                        resolve();
                    }, 5_000);
                    child.once("exit", () => {
                        clearTimeout(killTimer);
                        resolve();
                    });
                    child.kill("SIGTERM");
                });
            }
            fs.rmSync(readyDir, { recursive: true, force: true });
        }
    }, { scope: "worker", auto: true }],
    baseURL: async ({ mockServer }, use) => {
        await use(mockServer.baseURL);
    },
    wsBaseUrl: async ({ mockServer }, use) => {
        await use(mockServer.wsBaseUrl);
    },
});

export function getWsBaseUrl(): string {
    return (
        process.env.WS_BASE_URL ||
        `http://127.0.0.1:${process.env.TEST_WS_PORT || "8575"}`
    ).replace(/\/+$/, "");
}

/** Profile the mock server starts with; also the state every test starts from. */
export const DEFAULT_MOCK_PROFILE = "partial-running";

export async function setMockProfile(page: Page, profile: string): Promise<void> {
    const response = await page.request.post(`${getWsBaseUrl()}/test/profile`, {
        data: { profile },
    });
    expect(response.ok(), `could not switch the mock profile to "${profile}"`).toBeTruthy();
}

/**
 * Return the shared mock server to its default profile. Every spec runs
 * `resetMockProfile` in `beforeEach`, so a test never depends on the profile a
 * previously executed file left behind.
 */
export async function resetMockProfile(page: Page): Promise<void> {
    await setMockProfile(page, DEFAULT_MOCK_PROFILE);
}

/** Attach a named full-page screenshot to the HTML report. */
export async function snap(page: Page, testInfo: TestInfo, name: string): Promise<void> {
    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach(name, {
        body: screenshot,
        contentType: "image/png",
    });
}

/** Assert that keyboard focus currently sits inside `selector`. */
export async function expectFocusInside(page: Page, selector: string): Promise<void> {
    await expect.poll(() => page.evaluate((sel) => {
        const container = document.querySelector(sel);
        return Boolean(container && document.activeElement && container.contains(document.activeElement));
    }, selector), { timeout: 5_000 }).toBe(true);
}

/** Text rendered in the debug console's shadow root. */
export async function getRenderedWidgetText(page: Page): Promise<string> {
    return page.locator("#result-rendered").evaluate((el) => {
        const host = el as HTMLElement;
        return host.shadowRoot?.textContent ?? host.textContent ?? "";
    });
}

/** Resolves once the dashboard socket exists and is connected. */
export async function waitForSocket(page: Page): Promise<void> {
    await expect.poll(() => page.evaluate(() => {
        return Boolean((window as unknown as { socket?: { connected?: boolean } }).socket?.connected);
    }), { timeout: 15_000 }).toBe(true);
}
