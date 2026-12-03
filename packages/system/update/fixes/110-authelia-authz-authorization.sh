#!/bin/bash
#
# Ensure the internal Authelia authz subrequest drops the caller's
# Authorization header, so application tokens are not parsed as Basic
# credentials by Authelia.
#
# Fix-After: 010-nginx-app-include.sh
# Managed-Paths: /etc/nginx/apps/authelia-auth.conf
# SPDX-License-Identifier: GPL-3.0-or-later

set -uo pipefail

conf=/etc/nginx/apps/authelia-auth.conf
[[ -f "${conf}" ]] || exit 0
grep -Eq '^[[:space:]]*location[[:space:]]+=[[:space:]]+/authelia/authz[[:space:]]*\{' "${conf}" || exit 0
if grep -Eq '^[[:space:]]*proxy_set_header[[:space:]]+Authorization[[:space:]]+"";' "${conf}"; then
  exit 0
fi

backup=$(mktemp) || exit 1
cp -p "${conf}" "${backup}" || { rm -f "${backup}"; exit 1; }
python3 - "${conf}" <<'PYEOF' || { cp -p "${backup}" "${conf}"; rm -f "${backup}"; exit 1; }
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
text = path.read_text()
if 'proxy_set_header Authorization "";' not in text:
    updated = text.replace(
        '  proxy_set_header Connection "";\n',
        '  proxy_set_header Connection "";\n  proxy_set_header Authorization "";\n',
        1,
    )
    if updated == text:
        updated, count = re.subn(
            r'^([ \t]*)(location[ \t]+=[ \t]+/authelia/authz[ \t]*\{[ \t]*\n)',
            r'\1\2\1  proxy_set_header Authorization "";\n',
            text,
            count=1,
            flags=re.MULTILINE,
        )
        if count == 0:
            sys.exit(1)
    path.write_text(updated)
PYEOF

if ! nginx -t >/dev/null 2>&1 || ! nginx -s reload >/dev/null 2>&1; then
  cp -p "${backup}" "${conf}" || exit 1
  rm -f "${backup}"
  nginx -t >/dev/null 2>&1 && nginx -s reload >/dev/null 2>&1 || exit 1
  exit 1
fi
rm -f "${backup}"
echo "Authelia authz Authorization header cleared"
