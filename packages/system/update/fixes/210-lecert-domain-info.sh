#!/bin/bash
#
# Backfill `/install/domain.info` from the active nginx default vhost for older
# Let's Encrypt installations that have `.lecert.lock` without `domain.info`.
#
# Fix-After: none
# Managed-Paths: none
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

[[ -f /install/.lecert.lock && ! -f /install/domain.info && -f /etc/nginx/sites-enabled/default ]] || exit 0

domain=$(awk '$1 == "server_name" { gsub(/;/, "", $2); print $2; exit }' /etc/nginx/sites-enabled/default)
if [[ -n "${domain}" && "${domain}" != "_" ]]; then
	printf '%s\n' "${domain}" >/install/domain.info || exit 1
	echo "Recovered /install/domain.info (${domain})"
fi
