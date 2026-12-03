"""Exercise ordered update fix scripts in isolated temporary paths."""

import os
from pathlib import Path
import shutil
import subprocess

from tests.support import REPO, write_file

FIXES_DIR = REPO / "packages/system/update/fixes"
FIX_LIB = REPO / "packages/system/update/qbUpdateFixLib"


def stage_fix(tmp_path: Path, name: str, replacements: dict[str, str]) -> Path:
    update_dir = tmp_path / "update"
    fixes_dir = update_dir / "fixes"
    fixes_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy(FIX_LIB, update_dir / "qbUpdateFixLib")
    source = (FIXES_DIR / name).read_text()
    for old, new in replacements.items():
        source = source.replace(old, new)
    return write_file(fixes_dir / name, source, executable=True)


def make_env(tmp_path: Path) -> dict[str, str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir(exist_ok=True)
    return dict(os.environ, TERM="xterm", PATH=f"{bin_dir}:{os.environ['PATH']}")


def run_fix(script: Path, env: dict[str, str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["bash", str(script)], env=env, text=True, capture_output=True, timeout=30)


def test_010_nginx_app_include_and_rollback(tmp_path: Path):
    default_conf = write_file(tmp_path / "etc/nginx/sites-enabled/default", "    include /etc/nginx/apps/*;\n")
    script = stage_fix(tmp_path, "010-nginx-app-include.sh", {
        "/etc/nginx/sites-enabled/default": str(default_conf),
    })
    env = make_env(tmp_path)
    nginx_log = tmp_path / "nginx.log"
    write_file(
        tmp_path / "bin/nginx",
        f'#!/bin/sh\necho "$@" >> "{nginx_log}"\nexit 0\n',
        executable=True,
    )

    first = run_fix(script, env)
    assert first.returncode == 0, first.stderr
    assert "include /etc/nginx/apps/*.conf;" in default_conf.read_text()
    assert nginx_log.read_text().splitlines() == ["-t", "-s reload"]

    # Idempotent on second run.
    second = run_fix(script, env)
    assert second.returncode == 0, second.stderr
    assert nginx_log.read_text().splitlines() == ["-t", "-s reload"]

    # Rolls back and surfaces nginx error output on failure.
    default_conf.write_text("    include /etc/nginx/apps/*;\n")
    write_file(
        tmp_path / "bin/nginx",
        '#!/bin/sh\nif [ "$1" = "-t" ]; then echo "nginx: syntax error" >&2; exit 1; fi\nexit 0\n',
        executable=True,
    )
    failed = run_fix(script, env)
    assert failed.returncode != 0
    assert "nginx: syntax error" in failed.stderr
    assert default_conf.read_text() == "    include /etc/nginx/apps/*;\n"


def test_020_nginx_templates_and_acme(tmp_path: Path):
    default_conf = write_file(
        tmp_path / "etc/nginx/sites-enabled/default",
        "server {\n  location / {\n    return 301 https://\\$host\\$request_uri;\n  }\n}\n",
    )
    ssl_params = write_file(
        tmp_path / "etc/nginx/snippets/ssl-params.conf",
        "ssl_stapling on;\nssl_stapling_verify on;\nresolver 127.0.0.1 valid=300s;\nresolver_timeout 5s;\n",
    )
    srv = tmp_path / "srv"
    script = stage_fix(tmp_path, "020-nginx-templates-and-acme.sh", {
        "/etc/nginx/sites-enabled/default": str(default_conf),
        "/etc/nginx/snippets/ssl-params.conf": str(ssl_params),
        "/srv/.well-known": str(srv / ".well-known"),
    })
    env = make_env(tmp_path)
    write_file(tmp_path / "bin/nginx", "#!/bin/sh\nexit 0\n", executable=True)

    result = run_fix(script, env)
    assert result.returncode == 0, result.stderr
    assert (srv / ".well-known/acme-challenge").is_dir()
    assert "return 301 https://$host$request_uri;" in default_conf.read_text()
    assert ssl_params.read_text() == (
        "#ssl_stapling on;\n#ssl_stapling_verify on;\n"
        "#resolver 127.0.0.1 valid=300s;\n#resolver_timeout 5s;\n"
    )

    # Custom external resolver is preserved untouched.
    custom_ssl = "ssl_stapling on;\nresolver 1.1.1.1 valid=300s;\n"
    ssl_params.write_text(custom_ssl)
    second = run_fix(script, env)
    assert second.returncode == 0, second.stderr
    assert ssl_params.read_text() == custom_ssl

    # Failure to create ACME directory warns without aborting the fix.
    shutil.rmtree(srv / ".well-known")
    (srv / ".well-known").write_text("blocker\n")
    warned = run_fix(script, env)
    assert warned.returncode == 0
    assert "Warning: failed to create" in warned.stderr


def test_120_flexget_nginx_location(tmp_path: Path):
    admin_info = write_file(tmp_path / "root/.admin.info", "alice:secret\n")
    flexget_conf = write_file(
        tmp_path / "etc/nginx/apps/alice.flexget.conf",
        "location /alice.flexget/ {\n  proxy_pass http://127.0.0.1:6566;\n}\n",
    )
    script = stage_fix(tmp_path, "120-flexget-nginx-location.sh", {
        "/root/.admin.info": str(admin_info),
        "/etc/nginx/apps/": f"{tmp_path / 'etc/nginx/apps'}/",
    })
    env = make_env(tmp_path)
    write_file(tmp_path / "bin/nginx", "#!/bin/sh\nexit 0\n", executable=True)

    first = run_fix(script, env)
    assert first.returncode == 0, first.stderr
    assert "location /flexget/ {" in flexget_conf.read_text()

    second = run_fix(script, env)
    assert second.returncode == 0, second.stderr
    assert second.stdout == ""


def test_210_lecert_domain_info(tmp_path: Path):
    install_dir = tmp_path / "install"
    write_file(install_dir / ".lecert.lock", "")
    default_conf = write_file(
        tmp_path / "etc/nginx/sites-enabled/default",
        "server {\n    listen 80;\n    server_name box.example.com;\n}\n",
    )
    script = stage_fix(tmp_path, "210-lecert-domain-info.sh", {
        "/install/": f"{install_dir}/",
        "/etc/nginx/sites-enabled/default": str(default_conf),
    })
    env = make_env(tmp_path)

    first = run_fix(script, env)
    assert first.returncode == 0, first.stderr
    assert (install_dir / "domain.info").read_text() == "box.example.com\n"

    # Does not overwrite an existing domain.info.
    (install_dir / "domain.info").write_text("custom.example.com\n")
    second = run_fix(script, env)
    assert second.returncode == 0, second.stderr
    assert (install_dir / "domain.info").read_text() == "custom.example.com\n"


def test_220_legacy_profile_motd(tmp_path: Path):
    profile = write_file(
        tmp_path / "etc/profile",
        'export PATH=/usr/bin\n'
        'echo " Welcome Back !"\n'
        'if [[ -f /install/domain.info ]]; then\n'
        '\techo "    * Dashboard:  https://$(cat /install/domain.info)"\n'
        'else\n'
        '\techo "    * Dashboard:  https://1.2.3.4"\n'
        'fi\n'
        'echo ""\n'
        'tail_line\n',
    )
    motd_script = write_file(tmp_path / "etc/update-motd.d/10-help-text", "#!/bin/sh\n", executable=True)
    script = stage_fix(tmp_path, "220-legacy-profile-motd.sh", {
        "/etc/profile": str(profile),
        "/etc/update-motd.d/*": f"{tmp_path / 'etc/update-motd.d'}/*",
    })
    env = make_env(tmp_path)
    write_file(tmp_path / "bin/dpkg", "#!/bin/sh\nexit 1\n", executable=True)
    write_file(tmp_path / "bin/apt-get", "#!/bin/sh\nexit 1\n", executable=True)

    first = run_fix(script, env)
    assert first.returncode == 0, first.stderr
    assert "Warning: failed to install screenfetch" in first.stderr
    assert "/install/domain.info" not in profile.read_text()
    assert "export PATH=/usr/bin\n" in profile.read_text()
    assert "tail_line\n" in profile.read_text()
    assert not os.access(motd_script, os.X_OK)

    second = run_fix(script, env)
    assert second.returncode == 0, second.stderr
    assert second.stdout == ""
