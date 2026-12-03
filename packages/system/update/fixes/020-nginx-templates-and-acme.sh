#!/bin/bash
#
# Repair nginx templates deployed by earlier installs: unescape the HTTP->HTTPS
# redirect variables, disable unavailable local OCSP stapling defaults, and
# ensure the ACME challenge directory exists.
#
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

apply_nginx_fix() {
	local target="$1"
	local label="$2"
	shift 2
	local backup output
	backup=$(mktemp) || return 1
	cp -p "${target}" "${backup}" || { rm -f "${backup}"; return 1; }
	if ! "$@" "${target}"; then
		cp -p "${backup}" "${target}" || true
		rm -f "${backup}"
		return 1
	fi
	if ! output=$(nginx -t 2>&1) || ! output=$(nginx -s reload 2>&1); then
		[[ -n "${output}" ]] && printf '%s\n' "${output}" >&2
		cp -p "${backup}" "${target}" || { rm -f "${backup}"; return 1; }
		rm -f "${backup}"
		nginx -t >/dev/null 2>&1 && nginx -s reload >/dev/null 2>&1 || true
		return 1
	fi
	rm -f "${backup}"
	echo "${label}"
}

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
	apply_nginx_fix "${default_conf}" "Nginx redirect variables fixed" \
		sed -i 's#https://\\$host\\$request_uri#https://$host$request_uri#g' || exit 1
fi

ssl_params=/etc/nginx/snippets/ssl-params.conf
if [[ -f "${ssl_params}" ]] \
	&& grep -Eq '^[[:space:]]*ssl_stapling[[:space:]]+on;' "${ssl_params}" \
	&& grep -Eq '^[[:space:]]*resolver[[:space:]]+127\.0\.0\.1([[:space:]]|;)' "${ssl_params}"; then
	apply_nginx_fix "${ssl_params}" "Nginx ssl-params.conf OCSP stapling disabled" \
		sed -i -E 's/^([[:space:]]*)(ssl_stapling(_verify)?|resolver(_timeout)?)[[:space:]]/\1#\2 /' || exit 1
fi
