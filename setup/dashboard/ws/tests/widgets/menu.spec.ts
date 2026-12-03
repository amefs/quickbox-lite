// SPDX-License-Identifier: GPL-3.0-or-later

import "mocha";
import { expect } from "chai";

import { filterEnabledDashboardMenuEntries } from "../../src/shared/dashboard-menu";
import { resolveDashboardMenuState } from "../../src/services/packages/menu";

describe("widgets/menu", () => {
    describe("resolveDashboardMenuState()", () => {
        it("should return structured menu state and plugin-tab visibility", async () => {
            const result = await resolveDashboardMenuState();

            expect(result).to.be.an("object");
            expect(result).to.have.property("installedMenuEntries").that.is.an("array");
            expect(result).to.have.property("installedDownloadEntries").that.is.an("array");
            expect(result).to.have.property("showPluginTab").that.is.a("boolean");
            expect(result).to.have.property("showWebConsole").that.is.a("boolean");
        });

        it("should return showPluginTab as false when rutorrent is not installed", async () => {
            const { showPluginTab } = await resolveDashboardMenuState();
            expect(showPluginTab).to.equal(false);
        });

        it("should resolve consistently across multiple calls", async () => {
            const [first, second] = await Promise.all([resolveDashboardMenuState(), resolveDashboardMenuState()]);
            expect(first).to.deep.equal(second);
        });
    });

    describe("filterEnabledDashboardMenuEntries()", () => {
        const syncthingEntry = { name: "Syncthing", url: "/syncthing/", serviceId: "syncthing" };
        const transmissionEntry = { name: "Transmission", url: "/transmission/", serviceId: "transmission" };
        const dashboardEntry = { name: "Dashboard", url: "/" };

        it("hides menu entries for disabled services and preserves entries without a service", () => {
            const visibleEntries = filterEnabledDashboardMenuEntries(
                [syncthingEntry, transmissionEntry, dashboardEntry],
                [
                    { id: "syncthing", name: "Syncthing", enabledAtBoot: false },
                    { id: "transmission", name: "Transmission", enabledAtBoot: true },
                ],
            );

            expect(visibleEntries).to.deep.equal([transmissionEntry, dashboardEntry]);
        });

        it("restores the menu entry when its service is re-enabled", () => {
            const visibleEntries = filterEnabledDashboardMenuEntries(
                [syncthingEntry],
                [{ id: "syncthing", name: "Syncthing", enabledAtBoot: true }],
            );

            expect(visibleEntries).to.deep.equal([syncthingEntry]);
        });

        it("hides service entries when the service state is unavailable", () => {
            expect(filterEnabledDashboardMenuEntries([syncthingEntry], [])).to.deep.equal([]);
        });
    });
});
