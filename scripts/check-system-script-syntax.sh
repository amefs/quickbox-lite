#!/usr/bin/env bash
# Check syntax for all tracked shell scripts in the repository.
set -euo pipefail

repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "${repo_root}"

checked=0
while IFS= read -r -d '' path; do
	[[ -f "${path}" ]] || continue
	if [[ "${path}" == *.sh ]]; then
		bash -n "${path}"
		checked=$((checked + 1))
		continue
	fi
	first_line=''
	IFS= read -r first_line < "${path}" || true
	if [[ "${first_line}" =~ ^#![[:space:]]*(/usr/bin/env[[:space:]]+(ba)?sh|/(usr/)?bin/(ba)?sh)([[:space:]]|$) ]]; then
		bash -n "${path}"
		checked=$((checked + 1))
	fi
done < <(git ls-files -z)

if [[ "${checked}" -eq 0 ]]; then
	echo 'No tracked shell scripts found.' >&2
	exit 1
fi

printf 'Syntax checks passed for %s scripts\n' "${checked}"
