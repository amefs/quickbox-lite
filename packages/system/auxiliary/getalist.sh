#!/usr/bin/env bash
#
#           AList Installer Script
#
#   GitHub: https://github.com/AlistGo/alist
#   Requires: bash, curl, tar, jq (optional), uname
#
#   Downloads the release archive that matches the host architecture and
#   installs the alist binary to /usr/local/bin. The data directory and service
#   are configured by installpackage-alist.
#
# SPDX-License-Identifier: GPL-3.0-or-later
#
################################################################################

set -euo pipefail

INSTALL_PATH="/usr/local/bin"
APP_NAME="alist"

function _die() {
	echo "AList install failed: $*" >&2
	exit 1
}

case "$(uname -m)" in
x86_64 | amd64)
	ALIST_ARCH="amd64"
	;;
aarch64 | arm64)
	ALIST_ARCH="arm64"
	;;
i386 | i486 | i586 | i686)
	ALIST_ARCH="386"
	;;
armv7l | armv7*)
	ALIST_ARCH="arm-7"
	;;
armv6l | armv6*)
	ALIST_ARCH="arm-6"
	;;
armv5* | arm)
	ALIST_ARCH="arm-5"
	;;
mips64)
	ALIST_ARCH="mips64"
	;;
mips64el)
	ALIST_ARCH="mips64le"
	;;
mips)
	ALIST_ARCH="mips"
	;;
mipsel)
	ALIST_ARCH="mipsle"
	;;
ppc64le)
	ALIST_ARCH="ppc64le"
	;;
riscv64)
	ALIST_ARCH="riscv64"
	;;
s390x)
	ALIST_ARCH="s390x"
	;;
*)
	_die "unsupported architecture: $(uname -m)"
	;;
esac

command -v curl >/dev/null 2>&1 || _die "curl is required"
command -v tar >/dev/null 2>&1 || _die "tar is required"

release_url="https://api.github.com/repos/AlistGo/alist/releases/latest"
if command -v jq >/dev/null 2>&1; then
	latest_tag=$(curl -fsSL --connect-timeout 15 --max-time 60 "${release_url}" | jq -r '.tag_name // empty')
else
	latest_tag=$(curl -fsSL --connect-timeout 15 --max-time 60 "${release_url}" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1)
fi
[[ -n ${latest_tag} ]] || _die "could not determine the latest release"

asset="${APP_NAME}-linux-${ALIST_ARCH}.tar.gz"
download_url="https://github.com/AlistGo/alist/releases/download/${latest_tag}/${asset}"

tmpdir=$(mktemp -d)
trap 'rm -rf "${tmpdir}"' EXIT

echo "Downloading ${asset} (${latest_tag})..."
curl -fL --connect-timeout 15 --max-time 300 --retry 3 --retry-delay 2 -o "${tmpdir}/${asset}" "${download_url}" ||
	_die "could not download ${download_url}"

tar -xzf "${tmpdir}/${asset}" -C "${tmpdir}" "${APP_NAME}" ||
	_die "could not extract ${asset}"
chmod 0755 "${tmpdir}/${APP_NAME}" ||
	_die "could not mark ${APP_NAME} executable"
"${tmpdir}/${APP_NAME}" version >/dev/null 2>&1 ||
	_die "the downloaded binary does not run on this host"
install -m 0755 "${tmpdir}/${APP_NAME}" "${INSTALL_PATH}/${APP_NAME}" ||
	_die "could not install ${INSTALL_PATH}/${APP_NAME}"

echo "Installed AList ${latest_tag} for linux/${ALIST_ARCH}."
