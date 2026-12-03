// SPDX-License-Identifier: GPL-3.0-or-later

import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { registerDataIslands } from "../src/runtime/data-slots";
import { registerSystemResponseIsland, systemResponseActions } from "../src/runtime/system-response-client";
import { registerServiceControlIsland } from "../src/runtime/service-control-client";
import {
    scheduleVisibilityInterval,
    switchDashboardBranch,
    updateRuntimeLocale,
} from "../src/runtime/dashboard-runtime-client";

interface DashboardBootstrapPayload {
    networkInterfaces: readonly string[];
    networkInterfacesLoaded: boolean;
    packageManagement: {
        data: {
            rows: readonly unknown[];
            installLockExists: boolean;
        };
    };
    runningTask: unknown;
    systemSummary: {
        uptime: unknown;
    };
    serviceTheme: string;
    serviceRows: readonly unknown[];
    serviceKeys: readonly string[];
}

afterEach(() => {
    // @ts-expect-error cleaning stubs
    delete globalThis.window;
    // @ts-expect-error cleaning stubs
    delete globalThis.document;
    // @ts-expect-error cleaning stubs
    delete globalThis.localStorage;
});

test("data-slots: registerDataIslands and dataIslandBridges snapshot updates & state transitions", () => {
    const mockWin: Record<string, unknown> = {};
    globalThis.window = mockWin as unknown as Window & typeof globalThis;

    const bootstrap: DashboardBootstrapPayload = {
        networkInterfaces: ["eth0"],
        networkInterfacesLoaded: true,
        packageManagement: {
            data: {
                rows: [
                    { id: "nginx", package: "nginx", name: "Nginx", version: "1.0", installed: true, description: "Web server" },
                ],
                installLockExists: false,
            },
        },
        runningTask: null,
        systemSummary: {
            uptime: { days: 1, hours: 2, minutes: 3, seconds: 4 },
        },
        serviceTheme: "defaulted",
        serviceRows: [],
        serviceKeys: [],
    };

    registerDataIslands(bootstrap as unknown as Parameters<typeof registerDataIslands>[0]);

    assert.ok(mockWin.quickboxBandwidthIsland);
    assert.ok(mockWin.quickboxCpuStatusIsland);
    assert.ok(mockWin.quickboxDiskDataIsland);
    assert.ok(mockWin.quickboxMemoryStatsIsland);
    assert.ok(mockWin.quickboxNetworkIsland);
    assert.ok(mockWin.quickboxPackageManagementIsland);
    assert.ok(mockWin.quickboxRunningTaskIsland);
    assert.ok(mockWin.quickboxSystemSummaryIsland);

    // Test bridge message handlers
    const netBridge = mockWin.quickboxNetworkIsland as { onInterfaces: (val: unknown) => boolean; onMessage: (val: unknown) => boolean };
    assert.equal(netBridge.onInterfaces(["eth0"]), true);

    const pkgBridge = mockWin.quickboxPackageManagementIsland as { onMessage: (val: unknown) => boolean };
    assert.equal(pkgBridge.onMessage({ rows: [], installLockExists: false }), true);
});

test("system-response-client: registerSystemResponseIsland and systemResponseActions", () => {
    const mockWin: Record<string, unknown> = {};
    globalThis.window = mockWin as unknown as Window & typeof globalThis;

    registerSystemResponseIsland();
    assert.ok(mockWin.quickboxSystemResponseIsland);

    systemResponseActions.open();
    assert.equal(systemResponseActions.isOpen(), true);

    systemResponseActions.onMessage("hello log output");
    const cursor = systemResponseActions.getOutputCursor();
    assert.ok(cursor);

    systemResponseActions.showAlert("Test alert message");
    systemResponseActions.closeAlert();

    systemResponseActions.close();
    assert.equal(systemResponseActions.isOpen(), false);
});

test("service-control-client: registerServiceControlIsland", () => {
    const mockWin: Record<string, unknown> = {};
    globalThis.window = mockWin as unknown as Window & typeof globalThis;

    const bootstrap = {
        serviceRows: [],
        serviceKeys: [],
        serviceTheme: "defaulted",
    } as unknown as DashboardBootstrapPayload;

    registerServiceControlIsland(bootstrap as unknown as Parameters<typeof registerServiceControlIsland>[0]);
    assert.ok(mockWin.quickboxServiceIsland);

    const bridge = mockWin.quickboxServiceIsland as {
        onConnected: (delay: number) => void;
        onDisconnected: () => boolean;
        onLocaleChanged: (locale: string) => void;
    };
    assert.ok(bridge);
    bridge.onConnected(100);
    assert.equal(bridge.onDisconnected(), false);
    bridge.onLocaleChanged("en");
});

test("dashboard-runtime-client: scheduleVisibilityInterval, branch, locale", () => {
    const listeners = new Map<string, () => void>();
    const mockDoc = {
        documentElement: { lang: "" },
        hidden: false,
        addEventListener: (event: string, listener: () => void) => { listeners.set(event, listener); },
        removeEventListener: (event: string) => { listeners.delete(event); },
    };
    const mockWin = {
        location: { protocol: "http:" },
    };
    globalThis.document = mockDoc as unknown as Document;
    globalThis.window = mockWin as unknown as Window & typeof globalThis;

    let calls = 0;
    const cleanup = scheduleVisibilityInterval(60_000, 120_000, () => { calls += 1; });
    listeners.get("visibilitychange")?.();
    assert.equal(calls, 1);
    cleanup();
    assert.equal(listeners.size, 0);

    switchDashboardBranch("");
    updateRuntimeLocale("en");
});
