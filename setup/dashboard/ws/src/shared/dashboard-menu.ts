// SPDX-License-Identifier: GPL-3.0-or-later

import type { DashboardChromeMenuEntry } from "./bootstrap-contract";
import type { ServiceRow } from "./service-control-contract";

export function filterEnabledDashboardMenuEntries(
    menuEntries: DashboardChromeMenuEntry[],
    serviceRows: ServiceRow[],
): DashboardChromeMenuEntry[] {
    const enabledServiceIds = new Set(serviceRows.filter((row) => row.enabledAtBoot).map((row) => row.id));
    return menuEntries.filter((entry) => !entry.serviceId || enabledServiceIds.has(entry.serviceId));
}
