# SPDX-License-Identifier: GPL-3.0-or-later

"""Validate language files and service templates under setup/lang and setup/templates."""

import configparser
from pathlib import Path
import re
import subprocess


ROOT = Path(__file__).resolve().parents[2]
LANG_DIR = ROOT / "setup/lang"
TEMPLATES_DIR = ROOT / "setup/templates"


def test_lang_files_bash_syntax():
    lang_files = sorted(LANG_DIR.glob("*.lang"))
    assert lang_files, "expected at least one language file"
    for path in lang_files:
        result = subprocess.run(["bash", "-n", str(path)], capture_output=True, text=True)
        assert result.returncode == 0, f"{path.name} failed bash -n syntax check:\n{result.stderr}"


def test_lang_keys_parity_and_uniqueness():
    lang_files = sorted(LANG_DIR.glob("*.lang"))
    assert lang_files, "expected at least one language file"

    parsed_langs: dict[str, set[str]] = {}
    for path in lang_files:
        text = path.read_text(encoding="utf-8")
        keys = re.findall(r"^([a-zA-Z0-9_]+)=", text, re.M)

        seen: set[str] = set()
        duplicates: set[str] = set()
        for k in keys:
            if k in seen:
                duplicates.add(k)
            seen.add(k)

        assert not duplicates, f"{path.name} contains duplicate keys: {sorted(duplicates)}"
        parsed_langs[path.name] = seen

    # Check key parity between en.lang and zh-cn.lang if both exist
    if "en.lang" in parsed_langs and "zh-cn.lang" in parsed_langs:
        en_keys = parsed_langs["en.lang"]
        zh_keys = parsed_langs["zh-cn.lang"]
        en_only = en_keys - zh_keys
        zh_only = zh_keys - en_keys
        assert not en_only, f"Keys present in en.lang but missing in zh-cn.lang: {sorted(en_only)}"
        assert not zh_only, f"Keys present in zh-cn.lang but missing in en.lang: {sorted(zh_only)}"


def test_nginx_templates_braces_and_syntax():
    nginx_dir = TEMPLATES_DIR / "nginx"
    assert nginx_dir.is_dir(), "setup/templates/nginx directory must exist"

    nginx_files = [p for p in nginx_dir.rglob("*") if p.is_file()]
    assert nginx_files, "expected nginx templates"

    for path in nginx_files:
        content = path.read_text(encoding="utf-8", errors="ignore")
        assert content.strip(), f"{path.relative_to(ROOT)} is empty"

        # Strip comments starting with #
        cleaned = re.sub(r"#.*$", "", content, flags=re.MULTILINE)
        opens = cleaned.count("{")
        closes = cleaned.count("}")
        assert opens == closes, (
            f"{path.relative_to(ROOT)} has unbalanced braces: {opens} opening '{{' vs {closes} closing '}}'"
        )


def test_systemd_templates_valid_ini():
    systemd_dir = TEMPLATES_DIR / "systemd"
    assert systemd_dir.is_dir(), "setup/templates/systemd directory must exist"

    service_templates = sorted(systemd_dir.glob("*.service.template"))
    assert service_templates, "expected systemd service templates"

    for path in service_templates:
        content = path.read_text(encoding="utf-8", errors="ignore")
        assert content.strip(), f"{path.relative_to(ROOT)} is empty"

        parser = configparser.ConfigParser(strict=False)
        try:
            parser.read_string(content)
        except Exception as e:
            raise AssertionError(f"{path.relative_to(ROOT)} is not valid INI/systemd format: {e}") from e

        sections = parser.sections()
        assert "Service" in sections, f"{path.relative_to(ROOT)} missing [Service] section"
        assert parser.has_option("Service", "ExecStart"), f"{path.relative_to(ROOT)} missing ExecStart= in [Service]"
