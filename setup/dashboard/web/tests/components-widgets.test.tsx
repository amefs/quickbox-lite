// SPDX-License-Identifier: GPL-3.0-or-later

import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import i18n from "../src/i18n/index";

import { SkeletonText } from "../src/components/placeholder";
import { formatSystemLoad, SystemLoadValue, UptimeValue } from "../src/components/system-summary-island";
import { CpuStatusValue } from "../src/components/cpu-status-island";
import { MemoryStatsRoot } from "../src/components/memory-stats-island";
import { DiskDataRoot } from "../src/components/disk-data-island";
import { NetworkInterfaceRows } from "../src/components/network-status-island";
import { RunningTaskIsland } from "../src/components/running-task-island";
import { BandwidthTablesRoot } from "../src/components/bandwidth-tables-view";

test.before(async () => {
    if (!i18n.isInitialized) {
        await i18n.init();
    }
});

test("SkeletonText renders correct width styling", () => {
    const markup = renderToStaticMarkup(<SkeletonText width="85%" />);
    assert.ok(markup.includes("width:85%"));
    assert.ok(markup.includes("qb-skeleton"));
});

test("formatSystemLoad, SystemLoadValue, and UptimeValue handle null and populated values", () => {
    const loadData = { loadavg: [0.5, 0.7, 0.9] as [number, number, number], processes: 120 };
    assert.equal(formatSystemLoad(loadData), "0.50 0.70 0.90 120");

    const loadMarkupNull = renderToStaticMarkup(<SystemLoadValue data={null} />);
    assert.ok(loadMarkupNull.includes("qb-skeleton"));

    const loadMarkupPopulated = renderToStaticMarkup(<SystemLoadValue data={loadData} />);
    assert.equal(loadMarkupPopulated, "0.50 0.70 0.90 120");

    const uptimeNull = renderToStaticMarkup(<UptimeValue parts={null} />);
    assert.ok(uptimeNull.includes("qb-skeleton"));

    const uptimePopulated = renderToStaticMarkup(<UptimeValue parts={{ days: 2, hours: 5, minutes: 30 }} />);
    assert.ok(uptimePopulated.includes("2"));
    assert.ok(uptimePopulated.includes("5"));
    assert.ok(uptimePopulated.includes("30"));
});

test("CpuStatusValue renders null vs populated CPU model and usage", () => {
    const cpuNull = renderToStaticMarkup(<CpuStatusValue data={null} />);
    assert.ok(cpuNull.includes("qb-skeleton"));

    const cpuData = { model: "Intel Xeon CPU E5-2680 v4", speedGHz: 2.4, cache: "35840 KB", count: 28 };
    const cpuPopulated = renderToStaticMarkup(<CpuStatusValue data={cpuData} />);
    assert.ok(cpuPopulated.includes("Intel Xeon CPU E5-2680 v4"));
    assert.ok(cpuPopulated.includes("2.4 GHz"));
    assert.ok(cpuPopulated.includes("35840 KB"));
    assert.ok(cpuPopulated.includes("x28"));
});

test("MemoryStatsRoot renders null vs populated RAM & swap metrics", () => {
    const memNull = renderToStaticMarkup(<MemoryStatsRoot data={null} />);
    assert.ok(memNull.includes("qb-skeleton"));

    const memData = {
        labels: {
            physical: "Physical",
            physicalUsed: "Used",
            physicalIdle: "Idle",
            cached: "Cached",
            real: "Real",
            swap: "Swap",
            used: "Used",
            totalRam: "Total RAM",
            clearCache: "Clear Cache",
        },
        physical: { percent: 45, colorClass: "progress-bar-success" as const, used: "4.50 GB", free: "5.50 GB" },
        cached: { percent: 12, colorClass: "progress-bar-success" as const, description: "Cached", buffersDescription: "Buffers", used: "1.20 GB", buffered: "256 MB" },
        real: { percent: 35, colorClass: "progress-bar-success" as const, description: "Real", freeDescription: "Free", used: "3.50 GB", free: "6.50 GB" },
        swap: { percent: 5, colorClass: "progress-bar-success" as const, totalDescription: "Total", usedDescription: "Used", freeDescription: "Free", total: "2.00 GB", used: "100 MB", free: "1.90 GB" },
        total: "10.00 GB",
    };
    const memPopulated = renderToStaticMarkup(<MemoryStatsRoot data={memData} />);
    assert.ok(memPopulated.includes("4.50 GB"));
    assert.ok(memPopulated.includes("10.00 GB"));
    assert.ok(memPopulated.includes("1.90 GB"));
});

test("DiskDataRoot renders null vs populated disk mounts & usage bars", () => {
    const diskNull = renderToStaticMarkup(<DiskDataRoot data={null} />);
    assert.ok(diskNull.includes("qb-skeleton"));

    const diskData = {
        labels: {
            mountPoint: "Mount",
            diskSpace: "Disk Space",
            free: "Free",
            used: "Used",
            size: "Size",
        },
        fileSystems: [
            { mount: "/", used: "15.00 GB", available: "35.00 GB", size: "50.00 GB", percent: 30, percentText: "30%", progressClass: "progress-bar-success" as const, diskClass: "disk-good" as const },
        ],
        torrents: [
            { key: "rtorrent", title: "rTorrent", loaded: 10 },
        ],
    };
    const diskPopulated = renderToStaticMarkup(<DiskDataRoot data={diskData} />);
    assert.ok(diskPopulated.includes("/"));
    assert.ok(diskPopulated.includes("15.00 GB"));
    assert.ok(diskPopulated.includes("50.00 GB"));
});

test("NetworkInterfaceRows renders unloaded vs loaded interface rates", () => {
    const unloaded = renderToStaticMarkup(<table><tbody><NetworkInterfaceRows interfaces={["eth0"]} loaded={false} rates={{}} /></tbody></table>);
    assert.ok(unloaded.includes("qb-skeleton"));

    const loaded = renderToStaticMarkup(<table><tbody><NetworkInterfaceRows interfaces={["eth0"]} loaded={true} rates={{ eth0: { tx: "10KB/s", rx: "50KB/s" } }} /></tbody></table>);
    assert.ok(loaded.includes("eth0"));
    assert.ok(loaded.includes("10KB/s"));
    assert.ok(loaded.includes("50KB/s"));
});

test("RunningTaskIsland renders null/idle vs active task", () => {
    const inactive = renderToStaticMarkup(<RunningTaskIsland data={null} />);
    assert.equal(inactive, "");

    const activeData = { active: true, kind: "install" as const, operation: "install" as const, title: "rTorrent", text: "Installing rTorrent" };
    const active = renderToStaticMarkup(<RunningTaskIsland data={activeData} />);
    assert.ok(active.includes("qb-running-task"));
    assert.ok(active.includes("rTorrent"));
});

test("BandwidthTablesRoot renders null vs populated vnstat table rows", () => {
    const bwNull = renderToStaticMarkup(<BandwidthTablesRoot data={null} />);
    assert.ok(bwNull.includes("qb-skeleton"));

    const bwData = {
        page: "h" as const,
        summary: [
            { label: "hour" as const, tx: 1024, rx: 2048, txAvg: 100, rxAvg: 200 },
        ],
        detail: [
            { time: Date.now(), tx: 512, rx: 1024, txAvg: 50, rxAvg: 100 },
        ],
    };
    const bwPopulated = renderToStaticMarkup(<BandwidthTablesRoot data={bwData} />);
    assert.ok(bwPopulated.includes("1.00 KB"));
    assert.ok(bwPopulated.includes("2.00 KB"));
});
