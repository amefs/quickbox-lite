"""Verify ordering, dependency, and backup-path contracts for update fixes."""

import os
from pathlib import Path
import re

from tests.support import REPO, bash_function

FIXES_DIR = REPO / "packages/system/update/fixes"
FILENAME_RE = re.compile(r"^([0-9]{3})-[a-z0-9-]+\.sh$")
VALID_BANDS = (range(0, 300), range(900, 1000))


def _header_value(text: str, key: str) -> str | None:
    match = re.search(rf"^# {re.escape(key)}:\s*(.+?)\s*$", text, re.M)
    return match.group(1) if match else None


def _fix_scripts() -> list[Path]:
    return sorted(FIXES_DIR.glob("*.sh"))


def test_fix_filenames_and_unique_prefixes():
    scripts = _fix_scripts()
    assert scripts, "expected at least one update fix script"
    seen_prefixes: dict[str, str] = {}
    for path in scripts:
        match = FILENAME_RE.match(path.name)
        assert match is not None, f"{path.name} must match NNN-<kebab-slug>.sh"
        prefix = match.group(1)
        band_num = int(prefix)
        assert any(band_num in band for band in VALID_BANDS), (
            f"{path.name} prefix {prefix} is outside defined bands (000-299, 900-999)"
        )
        assert prefix not in seen_prefixes, (
            f"duplicate fix prefix {prefix}: {seen_prefixes[prefix]} and {path.name}"
        )
        seen_prefixes[prefix] = path.name
        assert os.access(path, os.X_OK), f"{path.name} must be executable"


def test_fix_headers_dependencies_and_managed_paths():
    scripts = _fix_scripts()
    by_name = {path.name: path for path in scripts}
    managed_fn = bash_function((REPO / "packages/system/qbUpdate").read_text(), "_managedUpdatePaths")

    for path in scripts:
        text = path.read_text()
        assert "# SPDX-License-Identifier: GPL-3.0-or-later" in text, f"{path.name} missing SPDX header"

        fix_after = _header_value(text, "Fix-After")
        assert fix_after is not None, f"{path.name} missing '# Fix-After:' header"
        if fix_after != "none":
            for dep in fix_after.split():
                assert dep in by_name, f"{path.name} references unknown Fix-After target: {dep}"
                assert dep < path.name, (
                    f"{path.name} declares Fix-After {dep}, which does not sort before it"
                )

        managed_paths = _header_value(text, "Managed-Paths")
        assert managed_paths is not None, f"{path.name} missing '# Managed-Paths:' header"
        if managed_paths != "none":
            for managed in managed_paths.split():
                expected = managed.replace("<username>", "%s")
                assert expected in managed_fn, (
                    f"{path.name} modifies {managed}, which is missing from qbUpdate:_managedUpdatePaths"
                )
