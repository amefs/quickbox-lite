#!/bin/bash
#
# Repair nginx templates deployed by earlier installs: unescape the HTTP->HTTPS
# redirect variables, disable unavailable local OCSP stapling defaults, and
# ensure the ACME challenge directory exists.
#
# Fix-After: 010-nginx-app-include.sh
# Managed-Paths: /etc/nginx/sites-enabled/default /etc/nginx/snippets/ssl-params.conf
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

_qb_fix_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
# shellcheck source=packages/system/update/qbUpdateFixLib
# shellcheck disable=SC1090,SC1091
source "${_qb_fix_dir}/../qbUpdateFixLib"

if [[ -f /etc/nginx/sites-enabled/default && ! -d /srv/.well-known/acme-challenge ]]; then
	if mkdir -p /srv/.well-known/acme-challenge; then
		chown -R root:www-data /srv/.well-known 2>/dev/null || true
		echo "Created /srv/.well-known/acme-challenge"
	else
		echo "Warning: failed to create /srv/.well-known/acme-challenge" >&2
	fi
fi

default_conf=/etc/nginx/sites-enabled/default
if [[ -f "${default_conf}" ]] && grep -Fq 'https://\$host\$request_uri' "${default_conf}"; then
	qb_fix_apply_nginx "${default_conf}" "Nginx redirect variables fixed" \
		sed -i 's#https://\\$host\\$request_uri#https://$host$request_uri#g' || exit 1
fi

ssl_params=/etc/nginx/snippets/ssl-params.conf
if [[ -f "${ssl_params}" ]] \
	&& grep -Eq '^[[:space:]]*ssl_stapling[[:space:]]+on;' "${ssl_params}" \
	&& grep -Eq '^[[:space:]]*resolver[[:space:]]+127\.0\.0\.1([[:space:]]|;)' "${ssl_params}"; then
	qb_fix_apply_nginx "${ssl_params}" "Nginx ssl-params.conf OCSP stapling disabled" \
		sed -i -E 's/^([[:space:]]*)(ssl_stapling(_verify)?|resolver(_timeout)?)[[:space:]]/\1#\2 /' || exit 1
fi
