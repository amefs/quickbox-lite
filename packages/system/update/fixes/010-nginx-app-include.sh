#!/bin/bash
#
# Narrow the legacy wildcard nginx app include from `/etc/nginx/apps/*;` to
# `/etc/nginx/apps/*.conf;` so non-config files are not loaded by nginx.
#
# Fix-After: none
# Managed-Paths: /etc/nginx/sites-enabled/default
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

_qb_fix_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
# shellcheck source=packages/system/update/qbUpdateFixLib
# shellcheck disable=SC1090,SC1091
source "${_qb_fix_dir}/../qbUpdateFixLib"

default_conf=/etc/nginx/sites-enabled/default
[[ -f "${default_conf}" ]] || exit 0

if grep -Eq '^[[:space:]]*include[[:space:]]+/etc/nginx/apps/\*;' "${default_conf}"; then
	qb_fix_apply_nginx "${default_conf}" "Nginx app include pattern updated" \
		sed -i 's#^\([[:space:]]*include[[:space:]]\+\)/etc/nginx/apps/\*;#\1/etc/nginx/apps/*.conf;#' || exit 1
fi
