# Update Fixes

Ordered, idempotent host-migration scripts executed by `_applyUpdateFixes` in
`packages/system/update/qbUpdateService`.

Each `*.sh` script in this directory runs in lexicographical order inside an
isolated subshell wrapped by `_qbRunHelper`. Non-zero exit codes abort the
update and trigger configuration rollback.

## Numbering Bands (`NNN-<slug>.sh`)

Use a unique 3-digit zero-padded prefix and kebab-case slug. The hundreds digit
encodes the execution layer so lexicographical sort order matches dependency
order; increment by `10` within each band to leave room for insertions.

| Band | Layer | Scope |
| --- | --- | --- |
| `000-099` | Global / base configuration | Changes that affect global validation (e.g. `/etc/nginx/sites-enabled/default`, `snippets/ssl-params.conf`, base directories) |
| `100-199` | Application / service configs | Per-app nginx snippets (`/etc/nginx/apps/*.conf`) and service unit migrations that rely on `000-099` being valid |
| `200-299` | Host state and metadata | Non-service host migrations (e.g. `/install/domain.info`, `/etc/profile`, legacy motd cleanup) |
| `900-999` | Post-fix cleanup (reserved) | Final checks or cleanup after all earlier migrations |

## Required Headers

Every fix script must declare:

```bash
# Fix-After: <space-separated fix filenames | none>
# Managed-Paths: <space-separated host paths | none>
# SPDX-License-Identifier: GPL-3.0-or-later
```

- `Fix-After:` makes ordering dependencies explicit. Every listed file must
  exist in this directory and sort strictly before the declaring script.
- `Managed-Paths:` lists the host configuration files modified by the script
  (use `<username>` for per-admin paths). Every static path must also be
  registered in `_managedUpdatePaths()` in `packages/system/qbUpdate` so failed
  updates can restore it.

## Authoring Rules

- Scripts must be safe to run on every update: check host state first and exit
  `0` silently when already migrated or not applicable.
- For nginx configuration edits, source `../qbUpdateFixLib` and use
  `qb_fix_apply_nginx` for backup, `nginx -t && nginx -s reload`, and rollback.
- Non-critical side effects (such as creating optional directories or installing
  optional helper packages) should warn on `stderr` and exit `0` rather than
  aborting the update.

Contract compliance is enforced by `tests/lint/test_update_fixes_contract.py`
and `scripts/check-system-script-syntax.sh`.
