#!/bin/bash
#
# Migrate the legacy per-user FlexGet nginx location (`/<user>.flexget/`) to
# `/flexget/`.
#
# Fix-After: 010-nginx-app-include.sh
# Managed-Paths: /etc/nginx/apps/<username>.flexget.conf
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

_qb_fix_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
# shellcheck source=packages/system/update/qbUpdateFixLib
# shellcheck disable=SC1090,SC1091
source "${_qb_fix_dir}/../qbUpdateFixLib"

[[ -f /root/.admin.info ]] || exit 0
username=$(cut -d: -f1 </root/.admin.info)
[[ -n "${username}" ]] || exit 0

conf="/etc/nginx/apps/${username}.flexget.conf"
[[ -f "${conf}" ]] || exit 0

if ! grep -Fq 'location /flexget' "${conf}" && grep -Fq "location /${username}.flexget/" "${conf}"; then
	qb_fix_apply_nginx "${conf}" "FlexGet reverse proxy updated" \
		sed -i "s#location /${username}.flexget/#location /flexget/#g" || exit 1
fi
