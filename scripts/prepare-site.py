#!/usr/bin/env python3
"""Build the public Pages artifact from an explicit file allowlist."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_FILES = (
    "index.html", ".nojekyll", "app.js", "styles.css", "flower3d.js",
    "research-system.css", "portfolio-data.css", "portfolio-operations.css",
    "paper-orbit.js", "paper-sheets.js", "paper-blackhole.js", "paper-blackhole.css", "paper-escape.js", "paper-escape.css",
    "diversification.js", "diversification.css",
    "listener-scene.css", "listener-scene.js", "sandbox-scroll.css", "sandbox-scroll.js", "ontology-scroll.css", "ontology-scroll.js", "scroll-story.js",
    "scroll-progress.js", "scroll-guide.css", "i18n.js", "i18n-en.js",
    "assets/diversification-demo.js", "assets/favicon.svg",
    "assets/brands/openai-dots.png", "assets/brands/orca.svg", "assets/brands/twilio.svg",
    "assets/brown_mud_02.jpg", "assets/CREDITS.md",
)


def main():
    destination = ROOT / "_site"
    if destination.is_symlink():
        raise RuntimeError("Public artifact directory must not be a symlink")
    # Validate all inputs before replacing the generated artifact.
    for relative in PUBLIC_FILES:
        source = ROOT / relative
        if source.is_symlink() or not source.is_file() or not source.resolve().is_relative_to(ROOT):
            raise RuntimeError(f"Invalid public asset: {relative}")
    if destination.exists():
        shutil.rmtree(destination)
    for relative in PUBLIC_FILES:
        output = destination / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / relative, output)
    print(f"Prepared {len(PUBLIC_FILES)} public files")


if __name__ == "__main__":
    main()
