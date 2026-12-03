// SPDX-License-Identifier: GPL-3.0-or-later

import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import {
    getAntdThemeConfig,
    getSelectedDashboardTheme,
    getDashboardThemeSnapshot,
    applyFrontendTheme,
    selectFrontendTheme,
} from "../src/runtime/theme-store";

afterEach(() => {
    // Clean globalThis window/document/localStorage stubs
    // @ts-expect-error cleaning stubs
    delete globalThis.window;
    // @ts-expect-error cleaning stubs
    delete globalThis.document;
    // @ts-expect-error cleaning stubs
    delete globalThis.localStorage;
});

test("getAntdThemeConfig returns expected configuration for smoked vs defaulted & overrides", () => {
    const smokedConfig = getAntdThemeConfig("smoked", { borderRadius: 6 });
    assert.ok(smokedConfig.token);
    assert.equal(smokedConfig.token.borderRadius, 6);
    assert.equal(smokedConfig.token.colorPrimary, "#2574ab");

    const defaultedConfig = getAntdThemeConfig("defaulted");
    assert.ok(defaultedConfig.token);
    assert.equal(defaultedConfig.token.borderRadius, 3);
    assert.equal(defaultedConfig.token.colorPrimary, "#337ab7");
});

test("getSelectedDashboardTheme, getDashboardThemeSnapshot, applyFrontendTheme, selectFrontendTheme", () => {
    const mockStorage = new Map<string, string>();
    const mockDoc = {
        body: {
            getAttribute: (name: string) => (name === "data-theme" ? mockDoc.body._theme : null),
            setAttribute: (name: string, val: string) => {
                if (name === "data-theme") { mockDoc.body._theme = val; }
            },
            _theme: "defaulted",
        },
        cookie: "",
    };
    const mockWin = {
        location: { protocol: "http:" },
    };

    globalThis.document = mockDoc as unknown as Document;
    globalThis.window = mockWin as unknown as Window & typeof globalThis;
    globalThis.localStorage = {
        getItem: (key: string) => mockStorage.get(key) ?? null,
        setItem: (key: string, val: string) => { mockStorage.set(key, val); },
        removeItem: (key: string) => { mockStorage.delete(key); },
        clear: () => { mockStorage.clear(); },
        key: () => null,
        length: 0,
    };

    assert.equal(getSelectedDashboardTheme(), undefined);
    assert.equal(getDashboardThemeSnapshot(), "defaulted");

    applyFrontendTheme("smoked");
    assert.equal(getDashboardThemeSnapshot(), "smoked");
    assert.equal(mockDoc.body.getAttribute("data-theme"), "smoked");

    selectFrontendTheme("defaulted");
    assert.equal(getSelectedDashboardTheme(), "defaulted");
    assert.equal(getDashboardThemeSnapshot(), "defaulted");
    assert.ok(mockDoc.cookie.includes("quickbox_theme=defaulted"));
    assert.equal(mockStorage.get("quickbox:theme"), "defaulted");
});
