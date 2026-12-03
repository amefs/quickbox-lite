// SPDX-License-Identifier: GPL-3.0-or-later
//
// Widget update ordering regressions (FE-01 / FE-02).
//
// These tests drive the dashboard served by the mock server and deliver payloads
// through the real socket "message" handler, so the assertions cover the actual
// replacement path.

import { test, expect, type Page, resetMockProfile } from "./support/helpers";

test.beforeEach(async ({ page }) => {
    await resetMockProfile(page);
});

interface TableState {
    search: string;
    sort: string | null;
    page: number;
    length: number;
    rowCount: number;
    visibleRows: string[];
}

interface ServiceStatusRequestFixture {
    key: "SERVICE_STATUS_ALL";
    url: string;
    requestId: string;
}

interface ServiceControlRequestFixture {
    key: "SERVICE_CONTROL";
    url: string;
    requestId: string;
}

interface NetworkRequestFixture {
    key: "NETWORK";
    url: string;
    requestId: string;
}

interface PrefetchControl {
    bodyReady: boolean;
    releaseBody: () => void;
    consumed: Promise<void>;
}

async function isPackageTableReady(page: Page): Promise<boolean> {
    return page.evaluate(() => {
        const win = window as unknown as { quickboxPackageManagementIsland?: { onMessage?: unknown } };
        return typeof win.quickboxPackageManagementIsland?.onMessage === "function" &&
            document.querySelector("#pmc_widget #dataTable1-search") !== null &&
            document.querySelector("#pmc_widget [aria-busy='false'] .ant-table-tbody") !== null;
    });
}

async function readPackageTableState(page: Page): Promise<TableState | null> {
    return page.evaluate(() => {
        const search = document.querySelector<HTMLInputElement>("#dataTable1-search");
        const pageSize = document.querySelector<HTMLSelectElement>("#quickbox-pmc-page-size");
        const body = document.querySelector("#pmc_widget .ant-table-tbody");
        if (!search || !pageSize || !body) {
            return null;
        }
        const nodes = Array.from(body.querySelectorAll<HTMLTableRowElement>("tr[data-row-key]"));
        const currentPage = document.querySelector('#dataTable1_paginate a[aria-current="page"]');
        return {
            search: search.value,
            sort: document.querySelector("#pmc_widget .ant-table-thead th[aria-sort]")?.getAttribute("aria-sort") ?? null,
            page: Number.parseInt(currentPage?.textContent ?? "1", 10) - 1,
            length: Number.parseInt(pageSize.value, 10),
            rowCount: nodes.length,
            visibleRows: nodes.map((node) => (node.textContent ?? "").trim()),
        };
    });
}

async function setPackageTableState(page: Page, search: string, order: [number, "asc" | "desc"]): Promise<void> {
    await page.locator("#dataTable1-search").fill(search);
    const sortHeader = page.locator("#pmc_widget .ant-table-thead th").nth(order[0]);
    const desiredSort = order[1] === "desc" ? "descending" : "ascending";
    if (await sortHeader.getAttribute("aria-sort") !== desiredSort) {
        await sortHeader.click();
    }
    await expect(sortHeader).toHaveAttribute("aria-sort", desiredSort);
}

async function goToSecondPage(page: Page): Promise<boolean> {
    const pageTwo = page.locator('#dataTable1_paginate a[aria-label="Page 2"]');
    if (await pageTwo.count() === 0) {
        return false;
    }
    await pageTwo.click();
    await expect(pageTwo).toHaveAttribute("aria-current", "page");
    return true;
}

async function publishPackageData(page: Page, rowLimit?: number): Promise<boolean> {
    return page.evaluate((limit) => {
        const win = window as unknown as {
            quickboxRuntime?: { packageManagement?: { data?: { rows: unknown[] } } };
            quickboxPackageManagementIsland?: { onMessage: (value: unknown) => boolean };
        };
        const data = win.quickboxRuntime?.packageManagement?.data;
        const bridge = win.quickboxPackageManagementIsland;
        if (!data || !bridge) {
            return false;
        }
        return bridge.onMessage(limit === undefined ? data : { ...data, rows: data.rows.slice(0, limit) });
    }, rowLimit);
}

async function deliverSocketMessage(page: Page, payload: unknown): Promise<number> {
    return page.evaluate((data) => {
        const socket = (window as unknown as { socket?: SocketLike }).socket;
        if (!socket || typeof socket.listeners !== "function") {
            return 0;
        }
        const listeners = socket.listeners("message") as ((message: unknown) => void)[];
        for (const listener of listeners) {
            listener(data);
        }
        return listeners.length;
    }, payload);
}

async function captureServiceStatusRequests(
    page: Page,
    options?: { dropOtherRequests?: boolean },
): Promise<void> {
    await page.evaluate((dropOtherRequests) => {
        const win = window as unknown as {
            socket: { send: (payload: unknown) => unknown };
            __serviceStatusRequests: ServiceStatusRequestFixture[];
        };
        const socket = win.socket;
        const send = socket.send.bind(socket);
        win.__serviceStatusRequests = [];
        socket.send = (payload: unknown) => {
            const request = payload as { key?: string };
            if (request.key === "SERVICE_STATUS_ALL") {
                win.__serviceStatusRequests.push(payload as ServiceStatusRequestFixture);
                return socket;
            }
            if (dropOtherRequests) {
                return socket;
            }
            return send(payload);
        };
    }, options?.dropOtherRequests ?? false);
}

async function disableEnginePingTimeout(page: Page): Promise<void> {
    await page.evaluate(() => {
        const engine = (window as unknown as {
            socket?: {
                io?: {
                    engine?: {
                        _pingTimeoutTimer?: ReturnType<typeof setTimeout>;
                        clearTimeoutFn?: (timer: ReturnType<typeof setTimeout> | undefined) => void;
                        _resetPingTimeout?: () => void;
                    };
                };
            };
        }).socket?.io?.engine;
        if (engine) {
            engine.clearTimeoutFn?.(engine._pingTimeoutTimer);
            engine._resetPingTimeout = () => {};
        }
    });
}

async function readServiceStatusRequest(page: Page, index: number): Promise<ServiceStatusRequestFixture> {
    return page.evaluate((requestIndex) => {
        return (window as unknown as { __serviceStatusRequests: ServiceStatusRequestFixture[] }).__serviceStatusRequests[requestIndex];
    }, index);
}

async function captureServiceControlRequests(page: Page): Promise<void> {
    await page.evaluate(() => {
        const win = window as unknown as {
            socket: { send: (payload: unknown) => unknown };
            __serviceControlRequests: ServiceControlRequestFixture[];
        };
        const socket = win.socket;
        const send = socket.send.bind(socket);
        win.__serviceControlRequests = [];
        socket.send = (payload: unknown) => {
            const request = payload as { key?: string };
            if (request.key === "SERVICE_CONTROL") {
                win.__serviceControlRequests.push(payload as ServiceControlRequestFixture);
                return socket;
            }
            return send(payload);
        };
    });
}

async function readServiceControlRequest(page: Page, index: number): Promise<ServiceControlRequestFixture> {
    return page.evaluate((requestIndex) => {
        return (window as unknown as { __serviceControlRequests: ServiceControlRequestFixture[] }).__serviceControlRequests[requestIndex];
    }, index);
}

async function captureNetworkRequests(page: Page): Promise<void> {
    await page.evaluate(() => {
        const win = window as unknown as {
            socket: { send: (payload: unknown) => unknown };
            __networkRequests: NetworkRequestFixture[];
        };
        const socket = win.socket;
        const send = socket.send.bind(socket);
        win.__networkRequests = [];
        socket.send = (payload: unknown) => {
            const request = payload as { key?: string };
            if (request.key === "NETWORK") {
                win.__networkRequests.push(payload as NetworkRequestFixture);
                return socket;
            }
            return send(payload);
        };
    });
}

function makeServiceStatusResponse(
    request: ServiceStatusRequestFixture,
    status: "error" | "success",
): Record<string, unknown> {
    if (status === "error") {
        return { ...request, type: "reply", success: false, message: "fixture failure", response: "" };
    }
    return {
        ...request,
        type: "reply",
        success: true,
        message: "",
        response: {
            states: { rtorrent: { value: false, observedAt: Date.now(), stale: false } },
            health: "ok",
            retryAfterMs: 0,
        },
    };
}

async function openDashboard(page: Page, wsBaseUrl: string): Promise<void> {
    const separator = wsBaseUrl.includes("?") ? "&" : "?";
    await page.goto(`${wsBaseUrl}${separator}pushMode=poll`);
    await expect.poll(async () => isPackageTableReady(page), { timeout: 60000 }).toBe(true);
}

/** The server-rendered badge is unconfirmed; the first successful reply writes
 * data-observed-at and gives stale marking a "last confirmed" time to keep. */
async function waitForConfirmedServiceStatus(page: Page): Promise<void> {
    await expect.poll(
        () => page.locator("#appstat_rtorrent span[data-observed-at]").count(),
        { timeout: 15000 },
    ).toBeGreaterThan(0);
}

test.describe("service status recovery", () => {
    test.setTimeout(45000);

    test("backs off across periodic polls and lets reconnect trigger an immediate request", async ({ page, wsBaseUrl }) => {
        await page.clock.install({ time: new Date("2026-03-24T14:30:00Z") });
        await openDashboard(page, wsBaseUrl);
        await waitForConfirmedServiceStatus(page);
        await page.clock.pauseAt(await page.evaluate(() => Date.now()));
        await captureServiceStatusRequests(page);

        await page.clock.fastForward(5_000);
        await expect.poll(() => page.evaluate(() => (window as unknown as { __serviceStatusRequests: unknown[] }).__serviceStatusRequests.length)).toBe(1);
        const firstRequest = await readServiceStatusRequest(page, 0);
        await deliverSocketMessage(page, makeServiceStatusResponse(firstRequest, "error"));
        // A failed status request cools down for five seconds before retry.
        await page.clock.fastForward(4_500);
        expect(await page.evaluate(() => (window as unknown as { __serviceStatusRequests: unknown[] }).__serviceStatusRequests.length)).toBe(1);
        await page.clock.fastForward(1_300);
        await expect.poll(() => page.evaluate(() => (window as unknown as { __serviceStatusRequests: unknown[] }).__serviceStatusRequests.length)).toBe(2);

        const retryRequest = await readServiceStatusRequest(page, 1);
        await deliverSocketMessage(page, makeServiceStatusResponse(retryRequest, "error"));
        await expect(page.locator("#appstat_rtorrent .badge-service-stale").first()).toBeVisible();
        await page.evaluate(() => {
            const socket = (window as unknown as { socket: { listeners: (event: string) => unknown[] } }).socket;
            for (const listener of socket.listeners("connect")) {
                if (typeof listener === "function") (listener as () => void)();
            }
        });
        await page.clock.fastForward(500);
        await expect.poll(() => page.evaluate(() => (window as unknown as { __serviceStatusRequests: unknown[] }).__serviceStatusRequests.length)).toBe(3);
        await deliverSocketMessage(page, makeServiceStatusResponse(await readServiceStatusRequest(page, 2), "success"));
        await expect(page.locator("#appstat_rtorrent .badge-service-stale")).toHaveCount(0);
    });

    test("marks badges stale on transport failure, rejects late replies and accepts recovery", async ({ page, wsBaseUrl }) => {
        await page.clock.install({ time: new Date("2026-03-24T14:30:00Z") });
        await openDashboard(page, wsBaseUrl);
        await waitForConfirmedServiceStatus(page);
        await page.clock.pauseAt(await page.evaluate(() => Date.now()));
        await captureServiceStatusRequests(page);

        await page.clock.fastForward(5_000);
        await expect.poll(() => page.evaluate(() => (window as unknown as { __serviceStatusRequests: unknown[] }).__serviceStatusRequests.length)).toBe(1);
        const failedRequest = await readServiceStatusRequest(page, 0);
        await deliverSocketMessage(page, makeServiceStatusResponse(failedRequest, "error"));
        await expect(page.locator("#appstat_rtorrent .badge-service-stale").first()).toBeVisible();
        await expect(page.locator("#appstat_rtorrent span[title]")).toHaveAttribute("title", /last confirmed/i);

        await deliverSocketMessage(page, makeServiceStatusResponse(failedRequest, "success"));
        await expect(page.locator("#appstat_rtorrent .badge-service-stale").first()).toBeVisible();

        await page.clock.fastForward(5_800);
        await expect.poll(() => page.evaluate(() => (window as unknown as { __serviceStatusRequests: unknown[] }).__serviceStatusRequests.length)).toBe(2);
        await deliverSocketMessage(page, makeServiceStatusResponse(await readServiceStatusRequest(page, 1), "success"));
        await expect(page.locator("#appstat_rtorrent .badge-service-disabled-dot")).toBeVisible();
        await expect(page.locator("#appstat_rtorrent .badge-service-stale")).toHaveCount(0);
    });

    test("keeps retrying aggregate status after repeated errors", async ({ page, wsBaseUrl }) => {
        await page.clock.install({ time: new Date("2026-03-24T14:30:00Z") });
        await openDashboard(page, wsBaseUrl);
        await expect.poll(() => page.evaluate(() => Boolean((window as unknown as { socket?: { connected?: boolean } }).socket?.connected))).toBe(true);
        await page.clock.pauseAt(await page.evaluate(() => Date.now()));
        await disableEnginePingTimeout(page);
        await captureServiceStatusRequests(page, { dropOtherRequests: true });
        await page.evaluate(() => (window as any).quickboxServiceIsland.onConnected(0));
        await page.clock.fastForward(1);
        await expect.poll(() => page.evaluate(() => (window as any).__serviceStatusRequests.length)).toBe(1);

        for (let index = 0; index < 33; index += 1) {
            const request = await readServiceStatusRequest(page, index);
            await deliverSocketMessage(page, makeServiceStatusResponse(request, "error"));
            await page.clock.fastForward(31_000);
            await expect.poll(() => page.evaluate(() => (window as any).__serviceStatusRequests.length)).toBe(index + 2);
        }
    });

    test("keeps five second polling when only one collector is degraded", async ({ page, wsBaseUrl }) => {
        await page.clock.install({ time: new Date("2026-03-24T14:30:00Z") });
        await openDashboard(page, wsBaseUrl);
        await waitForConfirmedServiceStatus(page);
        await captureServiceStatusRequests(page);
        await page.evaluate(() => (window as any).quickboxServiceIsland.onConnected(0));
        await expect.poll(() => page.evaluate(() => (window as any).__serviceStatusRequests.length)).toBe(1);
        const request = await readServiceStatusRequest(page, 0);
        await deliverSocketMessage(page, {
            ...request,
            type: "reply",
            success: true,
            message: "",
            response: {
                states: { rtorrent: { value: false, observedAt: Date.now(), stale: false } },
                health: "degraded",
                retryAfterMs: 120_000,
            },
        });

        const requestsAfterDegradedReply = await page.evaluate(() => (window as any).__serviceStatusRequests.length);
        await page.clock.fastForward(5_001);
        await expect.poll(() => page.evaluate(() => (window as any).__serviceStatusRequests.length)).toBeGreaterThan(requestsAfterDegradedReply);
    });

    test("reconnect restarts dashboard widget polls stopped by repeated errors", async ({ page, wsBaseUrl }) => {
        await page.clock.install({ time: new Date("2026-03-24T14:30:00Z") });
        await openDashboard(page, wsBaseUrl);
        await expect.poll(() => page.evaluate(() => Boolean((window as unknown as { socket?: { connected?: boolean } }).socket?.connected))).toBe(true);
        await captureNetworkRequests(page);
        await page.evaluate(() => {
            (window as unknown as { __networkRequests: NetworkRequestFixture[] }).__networkRequests = [];
            const socket = (window as unknown as { socket: { listeners: (event: string) => unknown[] } }).socket;
            for (const listener of socket.listeners("connect")) {
                if (typeof listener === "function") (listener as () => void)();
            }
        });
        await expect.poll(() => page.evaluate(() => (window as unknown as { __networkRequests: NetworkRequestFixture[] }).__networkRequests.length)).toBe(1);

        for (let index = 0; index < 32; index += 1) {
            const request = await page.evaluate((requestIndex) => (window as unknown as { __networkRequests: NetworkRequestFixture[] }).__networkRequests[requestIndex], index);
            await deliverSocketMessage(page, { ...request, type: "reply", success: false, message: "fixture failure", response: "" });
            await page.clock.fastForward(1_000);
            await expect.poll(() => page.evaluate(() => (window as unknown as { __networkRequests: NetworkRequestFixture[] }).__networkRequests.length)).toBe(index + 2);
        }

        const stoppedRequest = await page.evaluate(() => (window as unknown as { __networkRequests: NetworkRequestFixture[] }).__networkRequests[32]);
        await deliverSocketMessage(page, { ...stoppedRequest, type: "reply", success: false, message: "fixture failure", response: "" });
        await page.evaluate(() => {
            const socket = (window as unknown as { socket: { listeners: (event: string) => unknown[] } }).socket;
            for (const listener of socket.listeners("connect")) {
                if (typeof listener === "function") (listener as () => void)();
            }
        });
        await expect.poll(() => page.evaluate(() => (window as unknown as { __networkRequests: NetworkRequestFixture[] }).__networkRequests.length)).toBe(34);
    });
});

test.describe("service action confirmation", () => {
    test.setTimeout(45000);

    test("keeps the confirmed switch value until the action result arrives", async ({ page, wsBaseUrl }) => {
        await openDashboard(page, wsBaseUrl);
        await captureServiceControlRequests(page);
        await page.evaluate(() => (window as any).quickboxServiceIsland.onConnected(0));
        await expect.poll(() => page.evaluate(() => (window as any).__serviceControlRequests.length)).toBeGreaterThan(0);
        const request = await readServiceControlRequest(page, 0);

        await page.evaluate(() => {
            const state = { actions: [] as Array<Record<string, unknown>> };
            (window as any).__serviceActionRequests = state.actions;
            const socket = (window as any).socket;
            const emit = socket.emit.bind(socket);
            socket.emit = (event: string, payload: unknown) => {
                if (event === "service-action") {
                    state.actions.push(payload as Record<string, unknown>);
                    return socket;
                }
                return emit(event, payload);
            };
        });

        const toggle = page.locator("#appstat_rtorrent").locator("xpath=ancestor::tr").locator(".ant-switch");
        await expect(toggle).toHaveAttribute("aria-checked", "true");
        await toggle.click();
        await expect(toggle).toBeDisabled();
        await expect(toggle).toHaveClass(/ant-switch-loading/);
        const spinnerOffset = await toggle.evaluate((el) => {
            const handle = el.querySelector(".ant-switch-handle")?.getBoundingClientRect();
            const svg = el.querySelector(".ant-switch-loading-icon svg")?.getBoundingClientRect();
            if (!handle || !svg) {return null;}
            return {
                dx: Math.abs((handle.left + handle.width / 2) - (svg.left + svg.width / 2)),
                dy: Math.abs((handle.top + handle.height / 2) - (svg.top + svg.height / 2)),
                handleWidth: handle.width,
                svgWidth: svg.width,
            };
        });
        expect(spinnerOffset).not.toBeNull();
        expect(spinnerOffset!.dx).toBeLessThan(1.5);
        expect(spinnerOffset!.dy).toBeLessThan(1.5);
        await expect.poll(() => page.evaluate(() => (window as any).__serviceActionRequests.length)).toBe(1);
        const action = await page.evaluate(() => (window as any).__serviceActionRequests[0] as Record<string, unknown>);

        const changedControlRows = await page.evaluate(() => {
            const rows = (window as any).quickboxRuntime.serviceRows.map((row: { id: string; enabledAtBoot: boolean }) =>
                row.id === "rtorrent" ? { ...row, enabledAtBoot: false } : row,
            );
            return rows;
        });
        await deliverSocketMessage(page, {
            ...request,
            type: "reply",
            success: true,
            message: "",
            response: { rows: changedControlRows },
        });
        await expect(toggle).toHaveAttribute("aria-checked", "true");

        await page.evaluate((payload) => {
            const bridge = (window as any).quickboxServiceIsland;
            const base = { ...payload, success: true, message: "Service action completed", completedOperations: [], stdout: "", stderr: "" };
            bridge.onActionResult({ ...base, phase: "action-complete" });
            bridge.onActionResult({
                ...base,
                phase: "status-confirmed",
                enabled: false,
                statusData: {
                    states: { rtorrent: { value: false, observedAt: Date.now(), stale: false } },
                    health: "ok",
                    retryAfterMs: 0,
                },
            });
        }, action);
        await expect(toggle).toHaveAttribute("aria-checked", "false");
        await expect(toggle).toBeEnabled();
    });
});

test.describe("PMC widget state", () => {
    test.setTimeout(120000);

    test("keeps search, sort and page size across a package data refresh", async ({ page, wsBaseUrl }) => {
        await openDashboard(page, wsBaseUrl);

        await setPackageTableState(page, "deluge", [0, "desc"]);
        await expect.poll(async () => (await readPackageTableState(page))?.search).toBe("deluge");

        const before = await readPackageTableState(page);
        expect(before).not.toBeNull();
        if (before === null) {
            return;
        }
        expect(before.sort).toBe("descending");
        expect(before.rowCount).toBe(1);

        // The dashboard's correlated PMC response is applied through this bridge.
        expect(await publishPackageData(page)).toBe(true);

        const after = await readPackageTableState(page);
        expect(after).not.toBeNull();
        if (after === null) {
            return;
        }
        expect(after.search).toBe("deluge");
        expect(after.sort).toBe("descending");
        expect(after.length).toBe(before.length);
        expect(after.rowCount).toBe(1);

        // The filter must be re-applied to the fresh markup.
        expect(after.visibleRows.length).toBeGreaterThan(0);
        for (const row of after.visibleRows) {
            expect(row.toLowerCase()).toContain("deluge");
        }

        // The React island remains mounted while fresh package data is applied.
        await expect(page.locator("#pmc_widget .qb-package-management__table")).toHaveCount(1);
        await expect(page.locator("#pmc_widget .qb-package-management__toolbar")).toHaveCount(1);
    });

    test("keeps the current page when refreshed package data is unchanged", async ({ page, wsBaseUrl }) => {
        await openDashboard(page, wsBaseUrl);

        if (!(await goToSecondPage(page))) {
            test.skip(true, "the package list only has a single page");
        }
        expect((await readPackageTableState(page))?.page).toBe(1);

        expect(await publishPackageData(page)).toBe(true);
        expect(await publishPackageData(page)).toBe(true);

        expect((await readPackageTableState(page))?.page).toBe(1);
        await expect(page.locator("#pmc_widget .qb-package-management__toolbar")).toHaveCount(1);
    });

    test("clamps the current page when refreshed package data has fewer rows", async ({ page, wsBaseUrl }) => {
        await openDashboard(page, wsBaseUrl);

        if (!(await goToSecondPage(page))) {
            test.skip(true, "the package list only has a single page");
        }
        expect((await readPackageTableState(page))?.page).toBe(1);

        expect(await publishPackageData(page, 8)).toBe(true);
        await expect.poll(async () => (await readPackageTableState(page))?.page).toBe(0);
        expect((await readPackageTableState(page))?.search).toBe("");
        await expect(page.locator("#pmc_widget .qb-package-management__toolbar")).toHaveCount(1);
    });
});

test.describe("prefetch ordering", () => {
    test("a late HTTP prefetch cannot overwrite WS data after changing language", async ({ page, wsBaseUrl }) => {
        await page.addInitScript(() => {
            const win = window as unknown as { prefetchControl: PrefetchControl };
            let releaseBody: () => void = () => {};
            let finish: () => void = () => {};
            const bodyGate = new Promise<void>((resolve) => { releaseBody = resolve; });
            const consumed = new Promise<void>((resolve) => { finish = resolve; });
            const control = { bodyReady: false, releaseBody, consumed };
            win.prefetchControl = control;

            const fetch = window.fetch.bind(window);
            window.fetch = async (...args: Parameters<typeof fetch>) => {
                const response = await fetch(...args);
                const input = args[0];
                const url = input instanceof Request ? input.url : String(input);
                if (!new URL(url, location.href).pathname.endsWith("/node/data/system_load")) {
                    return response;
                }

                const readJson = response.json.bind(response);
                response.json = async () => {
                    const body = await readJson();
                    control.bodyReady = true;
                    await bodyGate;

                    // This task runs after the released JSON promise and the
                    // dashboard's prefetch microtasks complete.
                    const checkpoint = new MessageChannel();
                    checkpoint.port1.onmessage = () => {
                        checkpoint.port1.close();
                        checkpoint.port2.close();
                        finish();
                    };
                    checkpoint.port2.postMessage(null);
                    return body;
                };
                return response;
            };
        });

        let releasePrefetch: () => void = () => {};
        const prefetchGate = new Promise<void>((resolve) => {
            releasePrefetch = resolve;
        });

        await page.route("**/node/data/system_load*", async (route) => {
            await prefetchGate;
            await route.fulfill({
                status: 200,
                contentType: "application/json",
                json: { loadavg: [91, 92, 93], processes: 42 },
            });
        });

        await page.goto(wsBaseUrl);
        await expect.poll(async () => page.evaluate(() => {
            return Boolean((window as unknown as { socket?: SocketLike }).socket?.connected);
        })).toBe(true);

        await expect(page.locator("#cpuload")).toHaveAttribute("data-qb-write-source", "ws");
        const wsText = await page.locator("#cpuload").innerText();
        expect(wsText).not.toContain("91.00");
        await page.locator("#noticePanel > button").click();
        await page.locator('#noticeDropdown a[href="#dashadjust"]').click();
        await page.locator('#node-language-options [data-locale="fr"]').click();
        await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe("fr");

        releasePrefetch();
        await expect.poll(() => page.evaluate(() => {
            return (window as unknown as { prefetchControl: PrefetchControl }).prefetchControl.bodyReady;
        })).toBe(true);
        expect(await page.locator("#cpuload").innerText()).toBe(wsText);
        await expect(page.locator("#cpuload")).toHaveAttribute("data-qb-write-source", "ws");

        await page.evaluate(async () => {
            const control = (window as unknown as { prefetchControl: PrefetchControl }).prefetchControl;
            control.releaseBody();
            await control.consumed;
        });

        expect(await page.locator("#cpuload").innerText()).toBe(wsText);
    });
});

interface SocketLike {
    connected: boolean;
    listeners: (event: string) => unknown[];
    on: (event: string, listener: (payload: unknown) => void) => void;
    off: (event: string, listener: (payload: unknown) => void) => void;
    emit: (event: string, payload?: unknown) => void;
}

test("disables dashboard commands and marks service status stale while disconnected", async ({ page, wsBaseUrl }) => {
    await page.goto(`${wsBaseUrl}?locale=en`);
    const install = page.locator("#pmc_widget").getByRole("button", { name: "Install", exact: true }).first();
    await expect(install).toBeEnabled();
    const badge = page.locator("#appstat_rtorrent [data-observed-at]");
    await expect(badge).toBeVisible();

    await page.evaluate(() => {
        const socket = (window as unknown as { socket: { disconnect: () => void } }).socket;
        socket.disconnect();
    });
    await expect(install).toBeDisabled();
    await expect(badge.locator(".badge-service-stale").first()).toBeVisible();
    const backendAlert = page.getByRole("alert").filter({ hasText: "Backend service unavailable" });
    await expect(backendAlert).toContainText("The connection to the QuickBox backend was closed");
    await install.click({ force: true });
    await expect(page.locator("#sysResponse")).toBeHidden();
    expect(await page.evaluate(() => {
        const socket = (window as unknown as { socket: { sendBuffer: { data: unknown[] }[] } }).socket;
        return socket.sendBuffer.some((packet) => packet.data[0] === "exec");
    })).toBe(false);

    await backendAlert.getByRole("button", { name: "Reconnect" }).click();
    await expect(install).toBeEnabled();
    await expect(backendAlert).toHaveCount(0);
    await expect(badge.locator(".badge-service-stale")).toHaveCount(0);
    await page.evaluate(() => {
        const socket = (window as unknown as { socket: SocketLike & { disconnect: () => void } }).socket;
        const emit = socket.emit.bind(socket);
        socket.emit = (event, payload) => {
            if (event !== "exec") {emit(event, payload);}
        };
    });
    await install.click();
    await expect(page.locator("#sysResponse")).toBeVisible();
    await page.evaluate(() => (window as unknown as { socket: { disconnect: () => void } }).socket.disconnect());
    await expect(page.getByText(/connection lost before the operation result could be confirmed/i)).toBeVisible();
});

test("reports a backend outage after startup and stops after three reconnect attempts", async ({ page, wsBaseUrl }) => {
    await page.clock.install();
    await page.goto(`${wsBaseUrl}?locale=en`);
    const search = page.locator("#dataTable1-search");
    await search.fill("emby");
    const install = page.locator('#pmc_widget tr[data-row-key="emby"]').getByRole("button", { name: "Install", exact: true });
    await expect(install).toBeEnabled();
    const documentId = await page.evaluate(() => performance.timeOrigin);

    let outage = true;
    let failedHandshakes = 0;
    await page.route("**/socket.io/**", async (route) => {
        const params = new URL(route.request().url()).searchParams;
        if (outage && params.get("transport") === "polling" && !params.has("sid")) {
            failedHandshakes += 1;
            await route.fulfill({ status: 502 });
        } else {
            await route.continue();
        }
    });
    await page.evaluate(() => {
        const win = window as unknown as {
            socket: { io: { on: (event: string, fn: () => void) => void; engine: { close: () => void } } };
            __reconnectErrors?: number;
        };
        win.__reconnectErrors = 0;
        win.socket.io.on("reconnect_error", () => {
            win.__reconnectErrors = (win.__reconnectErrors ?? 0) + 1;
        });
        win.socket.io.engine.close();
    });
    const alert = page.getByRole("alert").filter({ hasText: "Backend service unavailable" });
    await expect(alert).toContainText("Retrying (1/3)");
    await expect(install).toBeDisabled();
    for (const [attempt, maxDelayMs] of [[1, 1_600], [2, 3_100], [3, 6_100]] as const) {
        if (failedHandshakes < attempt) {
            await page.clock.fastForward(maxDelayMs);
        }
        await expect.poll(() => page.evaluate(() => (window as unknown as { __reconnectErrors: number }).__reconnectErrors)).toBeGreaterThanOrEqual(attempt);
    }
    await expect(alert).toContainText("after 3 attempts. Automatic refresh has stopped.", { timeout: 15_000 });
    await expect(alert).toContainText("502");
    expect(failedHandshakes).toBe(3);
    await page.clock.runFor(20_000);
    expect(failedHandshakes).toBe(3);

    outage = false;
    await alert.getByRole("button", { name: "Reconnect" }).click();
    await expect(alert).toHaveCount(0);
    await expect(install).toBeEnabled();
    await expect(search).toHaveValue("emby");
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentId);
});

test("retries a hanging bootstrap and reads the initial theme from the server", async ({ page, wsBaseUrl }) => {
    await page.clock.install();
    let attempts = 0;
    let finish: () => void = () => {};
    const firstRequest = new Promise<void>((resolve) => { finish = resolve; });
    let initialCookie: string | undefined;
    await page.route("**/node/bootstrap*", async (route) => {
        attempts += 1;
        if (attempts === 1) {
            initialCookie = (await route.request().allHeaders()).cookie;
            await firstRequest;
            await route.abort().catch(() => {});
            return;
        }
        const response = await route.fetch();
        const payload = await response.json() as Record<string, unknown>;
        await route.fulfill({ response, json: { ...payload, serviceTheme: "smoked" } });
    });
    try {
        await page.goto(`${wsBaseUrl}?locale=en`);
        await expect.poll(() => attempts).toBe(1);
        await expect(page.locator("body")).toHaveAttribute("data-theme", "defaulted");
        await page.clock.runFor(10_001);
        await expect(page.getByRole("alert").filter({ hasText: /timed out/i })).toBeVisible();
        expect(initialCookie ?? "").not.toContain("quickbox_theme=");
        await page.getByRole("button", { name: "Reload", exact: true }).click();
        await expect(page.locator("body")).toHaveAttribute("data-theme", "smoked");
        await expect(page.locator("#pmc_widget [aria-busy='false'] table")).toBeVisible();
        expect(attempts).toBe(2);
        expect((await page.context().cookies()).map((cookie) => cookie.name)).not.toContain("quickbox_theme");
    } finally {
        finish();
    }
});

test("uses the theme cookie before bootstrap, then applies the server theme", async ({ page, wsBaseUrl }) => {
    await page.context().addCookies([{ name: "quickbox_theme", value: "smoked", url: wsBaseUrl }]);
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route("**/node/bootstrap*", async (route) => {
        const response = await route.fetch();
        const payload = await response.json() as Record<string, unknown>;
        await gate;
        await route.fulfill({ response, json: { ...payload, serviceTheme: "defaulted" } });
    });
    try {
        await page.goto(wsBaseUrl);
        await expect(page.locator("body")).toHaveAttribute("data-theme", "smoked");
        release();
        await expect(page.locator("#pmc_widget [aria-busy='false'] table")).toBeVisible();
        await expect(page.locator("body")).toHaveAttribute("data-theme", "defaulted");
    } finally {
        release();
    }
});

test("a late bootstrap preserves the theme selected while loading", async ({ page, wsBaseUrl }) => {
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/node/bootstrap*", async (route) => {
        const response = await route.fetch();
        const payload = await response.json() as Record<string, unknown>;
        await gate;
        await route.fulfill({ response, json: { ...payload, serviceTheme: "defaulted" } });
    });
    try {
        await page.goto(wsBaseUrl);
        await page.locator("#noticePanel > button").click();
        await page.locator('#noticeDropdown a[href="#dashadjust"]').click();
        await page.locator("#node-theme-options .qb-chrome-option").filter({
            has: page.locator('img[src="/img/themes/opt_smoked.png"]'),
        }).click();
        await expect(page.locator("body")).toHaveAttribute("data-theme", "smoked");
        release();
        await expect(page.locator("#pmc_widget [aria-busy='false'] table")).toBeVisible();
        await expect(page.locator("body")).toHaveAttribute("data-theme", "smoked");
    } finally {
        release();
    }
});

test("updates network rates when interfaces join, reset and disappear", async ({ page, wsBaseUrl }) => {
    await page.route("**/socket.io/**", route => route.abort());
    await page.goto(wsBaseUrl);
    await expect.poll(() => isPackageTableReady(page)).toBe(true);
    const sendSample = (ts: number, counters: Record<string, number>) => page.evaluate(({ ts, counters }) => {
        const bridge = (window as unknown as { quickboxNetworkIsland: { onMessage: (value: unknown) => boolean } }).quickboxNetworkIsland;
        const net = Object.fromEntries(Object.entries(counters).map(([name, value]) => [name, { rx_bytes: value, tx_bytes: value }]));
        bridge.onMessage({ ts, net });
    }, { ts, counters });
    const rows = page.locator("#node-network-interface-rows tr");
    await sendSample(1, { review0: 10 });
    await sendSample(2, { review0: 110, review1: 20 });
    await sendSample(3, { review0: 1110, review1: 1020 });
    await expect(rows.filter({ hasText: "review0" }).locator("td").nth(1)).toHaveText("1000 B/s");
    await expect(rows.filter({ hasText: "review1" }).locator("td").nth(1)).toHaveText("1000 B/s");
    await sendSample(4, { review1: 5 });
    await expect(rows.filter({ hasText: "review0" })).toHaveCount(0);
    await expect(rows.filter({ hasText: "review1" }).locator("td").nth(1)).toHaveText("0 B/s");
    await sendSample(5, { review1: 105 });
    await expect(rows.filter({ hasText: "review1" }).locator("td").nth(1)).toHaveText("100 B/s");
});
