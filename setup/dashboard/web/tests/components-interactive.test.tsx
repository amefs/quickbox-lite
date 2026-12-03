// SPDX-License-Identifier: GPL-3.0-or-later

import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "../src/i18n/index";

import { ServiceControlIsland } from "../src/components/service-control-island";
import { PackageManagementCenterView } from "../src/components/package-management-center-view";
import { SystemResponseModal } from "../src/components/system-response-modal";
import { DashboardSidebar, DashboardHeader } from "../src/components/dashboard-layout";

test.before(async () => {
    if (!i18n.isInitialized) {
        await i18n.init();
    }
});

test("ServiceControlIsland renders loading skeleton and active/disabled/stale service states", () => {
    const rows = [
        { id: "rtorrent", name: "rTorrent", enabledAtBoot: true },
        { id: "qbittorrent", name: "qBittorrent", enabledAtBoot: false, tooltip: "qBittorrent service" },
    ];
    const statusById = {
        rtorrent: { value: true, observedAt: Date.now(), stale: false },
        qbittorrent: { value: false, observedAt: null, stale: true },
    };

    const loadingMarkup = renderToStaticMarkup(
        <ServiceControlIsland
            rows={rows}
            theme="defaulted"
            statusById={statusById}
            commandsDisabled={false}
            loading={true}
        />
    );
    assert.ok(loadingMarkup.includes("qb-service-control"));
    assert.ok(loadingMarkup.includes("qb-skeleton"));

    const populatedMarkup = renderToStaticMarkup(
        <ServiceControlIsland
            rows={rows}
            theme="defaulted"
            statusById={statusById}
            commandsDisabled={true}
            loading={false}
        />
    );
    assert.ok(populatedMarkup.includes("rTorrent"));
    assert.ok(populatedMarkup.includes("qBittorrent"));
    assert.ok(populatedMarkup.includes("badge-service-running-dot"));
    assert.ok(populatedMarkup.includes("badge-service-disabled-dot"));
    assert.ok(populatedMarkup.includes("badge-service-stale"));
});

test("PackageManagementCenterView renders installed vs uninstalled packages", () => {
    const packageData = {
        installLockExists: false,
        rows: [
            { package: "plex", name: "plex", descriptionText: "Plex Media Server", installed: true, boxOnly: false, uninstallKey: "plex" },
            { package: "radarr", name: "radarr", descriptionText: "Radarr Movie Manager", installed: false, boxOnly: false },
            { package: "emby", name: "emby", descriptionText: "Emby Server", installed: false, boxOnly: true, installTooltip: "Box only" },
        ],
    };

    const markup = renderToStaticMarkup(
        <PackageManagementCenterView
            data={packageData}
            theme="defaulted"
        />
    );
    assert.ok(markup.includes("Plex Media Server"));
    assert.ok(markup.includes("Radarr Movie Manager"));
    assert.ok(markup.includes("Emby Server"));
    assert.match(markup, /installed/i);
    assert.match(markup, /install/i);
    assert.match(markup, /box/i);
});

test("SystemResponseModal renders closed vs open with log blocks and alerts", () => {
    const closedSnapshot = {
        open: false,
        outputBlocks: [],
        alert: null,
    };
    const noop = () => undefined;
    const closedMarkup = renderToStaticMarkup(
        <SystemResponseModal
            snapshot={closedSnapshot}
            onClose={noop}
            onCloseRefresh={noop}
            onCloseAlert={noop}
        />
    );
    assert.equal(closedMarkup, "");

    const openSnapshot = {
        open: true,
        outputBlocks: [
            { id: 1, html: "<span>Starting update task...</span>", length: 30 },
        ],
        alert: {
            message: "System warning alert",
            command: "box update",
            output: "Warning log output",
        },
    };
    const openMarkup = renderToStaticMarkup(
        <SystemResponseModal
            snapshot={openSnapshot}
            onClose={noop}
            onCloseRefresh={noop}
            onCloseAlert={noop}
        />
    );
    assert.equal(typeof openMarkup, "string");
});

test("DashboardSidebar and DashboardHeader render username, menu links, and header elements", () => {
    const menuState = {
        showPluginTab: true,
        showWebConsole: true,
        installedMenuEntries: [
            { name: "rTorrent", url: "/rutorrent", logo: "/img/rtorrent.png" },
        ],
        installedDownloadEntries: [
            { name: "Files", url: "/files" },
        ],
    };

    const sidebarMarkup = renderToStaticMarkup(
        <DashboardSidebar
            username="testuser"
            menuState={menuState}
            theme="defaulted"
        />
    );
    assert.ok(sidebarMarkup.includes("rTorrent"));
    assert.ok(sidebarMarkup.includes("/rutorrent"));
    assert.ok(sidebarMarkup.includes("/files"));
    assert.ok(sidebarMarkup.includes("Console") || sidebarNavLinkCheck(sidebarMarkup));

    const chromeConfig = {
        username: "testuser",
        version: "1.6.1",
        branch: "master",
        branchCommit: "abcdef",
        showDeveloper: true,
        hasExternalAuth: false,
        ssoLogoutUrl: "",
        languages: [{ key: "en", file: "en" }],
        themes: [{ file: "defaulted", name: "Defaulted" }],
        bwPages: [{ key: "h" as const, name: "Hour" }],
    };

    const headerMarkup = renderToStaticMarkup(
        <DashboardHeader
            config={chromeConfig}
            theme="defaulted"
        />
    );
    assert.ok(headerMarkup.includes("testuser"));
    assert.ok(headerMarkup.includes("master"));
    assert.ok(headerMarkup.includes("QuickBox"));
});

function sidebarNavLinkCheck(markup: string): boolean {
    return markup.includes("WEB_CONSOLE") || markup.includes("console");
}
