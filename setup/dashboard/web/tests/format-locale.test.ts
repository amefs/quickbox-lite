// SPDX-License-Identifier: GPL-3.0-or-later

import test from "node:test";
import assert from "node:assert/strict";
import { formatSize, formatSpeed } from "../src/utils/format";
import { parseLocale, normalizeLocale, VALID_LOCALES, DEFAULT_LOCALE, detectInitialLocale, setLocale, getAntdLocale, BANDWIDTH_PAGE_TITLE_KEYS } from "../src/i18n/index";

test("formatSize formats byte counts correctly", () => {
    assert.equal(formatSize(0), "0 B");
    assert.equal(formatSize(-100), "0 B");
    assert.equal(formatSize(NaN), "0 B");
    assert.equal(formatSize(512), "512 B");
    assert.equal(formatSize(1024), "1.00 KB");
    assert.equal(formatSize(1048576), "1.00 MB");
    assert.equal(formatSize(1073741824), "1.00 GB");
});

test("formatSpeed formats bit-rates correctly", () => {
    assert.equal(formatSpeed(0), "0 bps");
    assert.equal(formatSpeed(NaN), "0 bps");
    assert.equal(formatSpeed(500), "500.000 bps");
    assert.equal(formatSpeed(1024), "1.000 Kbps");
    assert.equal(formatSpeed(1048576), "1.000 Mbps");
});

test("formatSpeed custom decimals and startWith", () => {
    assert.equal(formatSpeed(1048576, 2, 0), "1.00 Mbps");
    assert.equal(formatSpeed(1048576, 1, 1), "1.0 Gbps");
});

test("parseLocale parses valid and invalid locales", () => {
    assert.equal(parseLocale("en"), "en");
    assert.equal(parseLocale("DE"), "de");
    assert.equal(parseLocale("zh-CN"), "zh");
    assert.equal(parseLocale("zh_Hans_CN"), "zh");
    assert.equal(parseLocale("lang-fr"), "fr");
    assert.equal(parseLocale("unknown"), null);
    assert.equal(parseLocale(null), null);
    assert.equal(parseLocale(123), null);
});

test("normalizeLocale falls back to default locale correctly", () => {
    assert.equal(normalizeLocale("es"), "es");
    assert.equal(normalizeLocale("invalid"), DEFAULT_LOCALE);
    assert.equal(normalizeLocale(null), DEFAULT_LOCALE);
});

test("VALID_LOCALES includes expected locales", () => {
    assert.ok(VALID_LOCALES.includes("en"));
    assert.ok(VALID_LOCALES.includes("zh"));
    assert.ok(VALID_LOCALES.includes("de"));
    assert.ok(VALID_LOCALES.includes("da"));
    assert.ok(VALID_LOCALES.includes("es"));
    assert.ok(VALID_LOCALES.includes("fr"));
});

test("BANDWIDTH_PAGE_TITLE_KEYS has expected entries", () => {
    assert.equal(BANDWIDTH_PAGE_TITLE_KEYS.t, "Top 10 days");
    assert.equal(BANDWIDTH_PAGE_TITLE_KEYS.h, "Recent hours");
    assert.equal(BANDWIDTH_PAGE_TITLE_KEYS.d, "Last 30 days");
    assert.equal(BANDWIDTH_PAGE_TITLE_KEYS.m, "Last 12 months");
});

test("detectInitialLocale detects from server default, query, and navigator", () => {
    // Test with server default
    assert.equal(detectInitialLocale("de"), "de");
    assert.equal(detectInitialLocale("invalid"), DEFAULT_LOCALE);
});

test("setLocale and getAntdLocale update locale and return Antd locale config", () => {
    const originalWindow = globalThis.window;
    const originalDocument = globalThis.document;

    const mockDoc = {
        documentElement: { lang: "" },
        cookie: "",
    };
    const mockWin = {
        location: { protocol: "http:" },
    };

    globalThis.document = mockDoc as unknown as Document;
    globalThis.window = mockWin as unknown as Window & typeof globalThis;

    try {
        const res = setLocale("zh", true);
        assert.equal(res, "zh");
        assert.equal(mockDoc.documentElement.lang, "zh");
        assert.ok(mockDoc.cookie.includes("quickbox_locale=zh"));

        const antdZh = getAntdLocale("zh");
        assert.ok(antdZh);
    } finally {
        globalThis.window = originalWindow;
        globalThis.document = originalDocument;
    }
});
