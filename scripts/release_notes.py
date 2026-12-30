"""Render one channel's localized notes ahead of the existing download links."""
import argparse
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
CHANNELS = {"extension": "Extension", "desktop": "Desktop", "android": "Android"}


def notes(channel, version):
    source = (ROOT / "docs/RELEASE-V3.md").read_text(encoding="utf-8")
    heading = CHANNELS[channel] + " " + version
    blocks = [block for block in re.split(r"(?m)^## ", source) if block.startswith(heading + "\n")]
    if len(blocks) != 1:
        raise ValueError(f"Missing or ambiguous release notes for {heading}")
    sections = re.split(r"(?m)^### ", blocks[0])[1:]
    if [section.splitlines()[0] for section in sections] != ["Français", "English", "Español"]:
        raise ValueError("Expected French, English and Spanish notes")
    for section in sections:
        bullets = [line for line in section.splitlines()[1:] if line.strip()]
        if len(bullets) != 4 or any(not line.startswith("- ") or len(line) < 9 for line in bullets):
            raise ValueError("Expected four changes per language")
    # The Android updater displays the first four non-empty lines of the release.
    first = sections[0].split("\n", 1)[1] if channel == "android" else "### " + sections[0]
    return first.strip() + "\n\n" + "\n\n".join("### " + s.strip() for s in sections[1:]) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("channel", choices=CHANNELS)
    parser.add_argument("version")
    parser.add_argument("files", nargs="*", type=Path)
    args = parser.parse_args()
    body = notes(args.channel, args.version)
    for path in args.files:
        path.write_text(body + "\n" + path.read_text(encoding="utf-8"), encoding="utf-8")
    if not args.files:
        sys.stdout.buffer.write(body.encode("utf-8"))
