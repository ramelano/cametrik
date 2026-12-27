"""Generate Cametrik's private, local-only Graphify architecture graph.

Use the pinned development-only Python environment; never scan credentials,
build artifacts, customer exports, database contents or the whole computer.
"""
from __future__ import annotations

import base64
import hashlib
import importlib.metadata
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
VERSION = "0.9.133"
OUTPUT = ROOT / "graphify-out"
SUFFIXES = {".ts", ".tsx", ".js", ".jsx", ".sql"}
RESULTS = ("graph.json", "GRAPH_REPORT.md", "graph.html")
VIS_URL = "https://unpkg.com/vis-network@9.1.6/standalone/umd/vis-network.min.js"
# The SRI is Graphify 0.9.133's own integrity value for its renderer.
VIS_SRI = "Ux6phic9PEHJ38YtrijhkzyJ8yQlH8i/+buBR8s3mAZOJrP1gwyvAcIYl3GWtpX1"
CACHE = ROOT / ".graphify-assets"


def renderer() -> str:
    path = CACHE / "vis-network-9.1.6.min.js"
    if CACHE.is_symlink() or path.is_symlink():
        sys.exit("Graphify renderer cache must not be a symbolic link.")
    if path.is_file():
        raw = path.read_bytes()
    else:
        # Download only a pinned public rendering dependency; no repository data.
        with urlopen(VIS_URL, timeout=30) as response:
            raw = response.read(2_000_000)
    if base64.b64encode(hashlib.sha384(raw).digest()).decode("ascii") != VIS_SRI:
        sys.exit("Graphify renderer integrity check failed. Previous graph preserved.")
    if b"</script" in raw.lower():
        sys.exit("Renderer cannot safely be embedded in HTML.")
    if not path.is_file():
        CACHE.mkdir(exist_ok=True)
        path.write_bytes(raw)
    return raw.decode("utf-8")


def offline_html(html: str, javascript: str, provenance: dict) -> str:
    # Retain Graphify's own graph, interaction and styling, but remove the only
    # remote script reference and prohibit all runtime network connections.
    pattern = r'<script\s+src="' + re.escape(VIS_URL) + r'"[^>]*>\s*</script>'
    html, count = re.subn(pattern, lambda _: "<script>\n" + javascript + "\n</script>", html, count=1)
    if count != 1 or re.search(r'<script[^>]*\bsrc=', html, re.I):
        sys.exit("Unexpected Graphify HTML renderer. Previous graph preserved.")
    html = html.replace(
        '<meta charset="UTF-8">',
        """<meta charset="UTF-8">\n<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none';">""",
        1,
    ).replace("<title>graphify - graphify-out/graph.html</title>", "<title>Cametrik · Graphify kod ağı</title>", 1)
    license_notice = (ROOT / "scripts" / "vis-network-LICENSE-MIT.txt").read_text(encoding="utf-8")
    short = provenance["commit"][:12]
    nodes = f'{provenance["nodes"]:,}'.replace(",", ".")
    edges = f'{provenance["edges"]:,}'.replace(",", ".")
    banner = (f'<div style="padding:12px;border-bottom:1px solid var(--border);font-size:13px;line-height:1.45">'
              f'<strong>Cametrik · Graphify</strong><br>{nodes} düğüm · {edges} bağlantı<br>'
              f'<small>{short} · çevrimdışı kaynak kodu haritası</small></div>')
    return html.replace('<div id="sidebar">', '<div id="sidebar">' + banner, 1) + "\n<!-- vis-network MIT license\n" + license_notice + "\n-->\n"



def git(*args: str) -> bytes:
    return subprocess.check_output(("git", "-C", str(ROOT), *args))


def inputs() -> list[str]:
    # Includes newly created, non-ignored code, so edits can be analyzed before commit.
    raw = git("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "src", "supabase")
    names = set(raw.decode("utf-8").split("\0"))
    return sorted(
        name for name in names
        if name and PurePosixPath(name).suffix.lower() in SUFFIXES
        and (name.startswith("src/") or name.startswith("supabase/functions/")
             or name.startswith("supabase/migrations/")
             or name in ("supabase/admin-audit.sql", "supabase/member-finance.sql"))
    )


def safe_environment(home: Path) -> dict[str, str]:
    # Retain only the OS/process basics, never inherit provider/API credentials or
    # Graphify configuration from the user's shell or home directory.
    allowed = ("PATH", "SystemRoot", "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT",
               "TMP", "TEMP", "TMPDIR", "LANG", "LC_ALL", "LC_CTYPE")
    env = {key: os.environ[key] for key in allowed if key in os.environ}
    env.update(HOME=str(home), USERPROFILE=str(home), XDG_CONFIG_HOME=str(home / "config"),
               XDG_CACHE_HOME=str(home / "cache"), PYTHONHASHSEED="0", PYTHONUTF8="1")
    return env


def main() -> None:
    try:
        installed = importlib.metadata.version("graphifyy")
    except importlib.metadata.PackageNotFoundError:
        installed = None
    if installed != VERSION:
        sys.exit(f"Install the pinned environment first: python -m pip install -r requirements-graphify.txt (requires {VERSION})")
    if not importlib.util.find_spec("tree_sitter_sql"):
        sys.exit("SQL parser missing. Install the pinned requirements.")
    if OUTPUT.is_symlink():
        sys.exit("graphify-out must not be a symbolic link.")
    javascript = renderer()
    head = git("rev-parse", "HEAD").decode().strip()
    digest = hashlib.sha256()
    copied = []
    with tempfile.TemporaryDirectory(prefix="cametrik-graphify-") as tmp:
        work = Path(tmp) / "Cametrik"
        home = Path(tmp) / "home"
        work.mkdir()
        home.mkdir()
        for rel in inputs():
            source = ROOT / rel
            # Don't follow symlinks or junctions out of the project.
            if not source.is_file() or source.is_symlink() or not source.resolve().is_relative_to(ROOT):
                continue
            content = source.read_bytes()
            digest.update(rel.encode("utf-8") + b"\0" + hashlib.sha256(content).digest())
            dest = work / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(content)
            copied.append(rel)
        if not copied:
            sys.exit("No eligible Cametrik files found.")
        subprocess.run(
            [sys.executable, "-m", "graphify", "extract", ".", "--code-only", "--max-workers", "4"],
            cwd=work, env=safe_environment(home), check=True,
        )
        subprocess.run(
            [sys.executable, "-m", "graphify", "cluster-only", ".", "--no-label"],
            cwd=work, env=safe_environment(home), check=True,
        )
        result = work / "graphify-out"
        for name in RESULTS:
            if not (result / name).is_file() or not (result / name).stat().st_size:
                sys.exit(f"Missing Graphify output: {name}. Previous graph preserved.")
        graph = json.loads((result / "graph.json").read_text(encoding="utf-8"))
        if not graph.get("nodes"):
            sys.exit("Graph contains no nodes. Previous graph preserved.")
        edges = graph.get("links", graph.get("edges", []))
        provenance = {
            "project": "Cametrik", "commit": head, "graphify_version": VERSION,
            "built_at_utc": datetime.now(timezone.utc).isoformat(), "input_sha256": digest.hexdigest(),
            "source_files": copied, "nodes": len(graph["nodes"]), "edges": len(edges),
            "mode": "local AST code only; static schema SQL; no live database",
        }
        standalone_html = offline_html((result / "graph.html").read_text(encoding="utf-8"), javascript, provenance)
        OUTPUT.mkdir(exist_ok=True)
        for name in RESULTS:
            incoming = OUTPUT / (name + ".incoming")
            if name == "graph.html":
                incoming.write_text(standalone_html, encoding="utf-8")
            else:
                shutil.copy2(result / name, incoming)
            incoming.replace(OUTPUT / name)
        temp_provenance = OUTPUT / "provenance.json.incoming"
        temp_provenance.write_text(json.dumps(provenance, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temp_provenance.replace(OUTPUT / "provenance.json")
    print(f"Cametrik {head[:12]}: {len(copied)} source files, {len(graph['nodes'])} nodes, {len(edges)} edges.")
    print(f"Open {OUTPUT / 'graph.html'} or use graphify query / affected / callers.")


if __name__ == "__main__":
    main()
