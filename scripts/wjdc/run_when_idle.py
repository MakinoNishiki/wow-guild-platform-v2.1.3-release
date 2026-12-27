"""Windows maintenance task. No scans or client file access while WoW is running."""
import csv
import os
from pathlib import Path
import subprocess
import sys


def game_open():
    # Only request image names matching WoW. Fail closed if the OS query itself fails.
    tool = Path(os.environ["SystemRoot"]) / "System32" / "tasklist.exe"
    result = subprocess.run([str(tool), "/FI", "IMAGENAME eq Wow*", "/FO", "CSV", "/NH"],
                            capture_output=True, check=True, timeout=15,
                            creationflags=subprocess.CREATE_NO_WINDOW)
    for row in csv.reader(result.stdout.decode("mbcs", errors="replace").splitlines()):
        if row and row[0].casefold() in {"wow.exe", "wowt.exe", "wowb.exe", "wowclassic.exe",
                                        "wowclassict.exe", "wowclassicb.exe", "wowforever.exe", "wow-64.exe"}:
            return True
    return False


def main(node, retail):
    if game_open():
        return 0
    root = Path(__file__).resolve().parent
    os.environ.update(WJDC_NODE=str(node), WOW_RETAIL_DIR=str(retail),
                      WJDC_REFERENCE_DIR=str(root.parents[1] / "reference"),
                      WJDC_REVIEW_DIR=str(Path(os.environ["LOCALAPPDATA"]) / "WoWButler" / "loot-reviews"))
    sys.path.insert(0, str(root))
    import auto_review
    return auto_review.main()


if __name__ == "__main__":
    try:
        sys.exit(main(*sys.argv[1:]))
    except Exception:
        # Never log local account paths or the content of SavedVariables on error.
        sys.exit(1)
