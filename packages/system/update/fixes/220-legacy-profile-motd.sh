#!/bin/bash
#
# Remove the legacy QuickBox welcome block from `/etc/profile`, disable default
# motd scripts, and ensure `screenfetch` is available for `01-custom`.
#
# Fix-After: none
# Managed-Paths: /etc/profile
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

[[ -f /etc/profile ]] || exit 0
grep -Fq '/install/domain.info' /etc/profile || exit 0

sed -i '/echo " Welcome Back !"/,+6d' /etc/profile || exit 1
if [[ $(dpkg -s screenfetch 2>/dev/null | grep -cow '^Status: install ok installed$') -eq 0 ]]; then
	if ! DEBIAN_FRONTEND=noninteractive apt-get -yqq -o Dpkg::Options::="--force-confdef" -o Dpkg::Options::="--force-confold" update \
		|| ! DEBIAN_FRONTEND=noninteractive apt-get -y install screenfetch --allow-unauthenticated; then
		echo "Warning: failed to install screenfetch" >&2
	fi
fi
chmod -x /etc/update-motd.d/* 2>/dev/null || true
echo "Legacy /etc/profile welcome block migrated to motd"
