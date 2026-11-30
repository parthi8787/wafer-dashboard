"""
Pull latest main, rebuild, and open the wafer-dashboard.

Usage (from the repo folder):
    python update-and-start.py

Do NOT use run-v0.0.bat for latest — that file checks out the frozen v0.0 tag.
"""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
PORT = 5173
URL = f"http://localhost:{PORT}"


def run(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    print(f"> {' '.join(cmd)}")
    return subprocess.run(
        cmd,
        cwd=ROOT,
        check=check,
        text=True,
    )


def main() -> int:
    os.chdir(ROOT)
    print()
    print("=== Wafer Dashboard: pull main + build + start ===")
    print(f"Repo: {ROOT}")
    print()

    # Always latest main (not frozen v0.0)
    run(["git", "fetch", "origin", "main"])
    run(["git", "checkout", "main"])
    run(["git", "pull", "origin", "main"])

    print()
    run(["npm", "run", "build"])

    print()
    print(f"Starting server on {URL}")
    print("Chrome/browser will open in a few seconds...")
    print("Press Ctrl+C to stop the server.")
    print()

    def open_browser() -> None:
        time.sleep(4)
        try:
            webbrowser.open(URL)
        except Exception as exc:  # noqa: BLE001
            print(f"(Could not auto-open browser: {exc})")
            print(f"Open manually: {URL}")

    threading.Thread(target=open_browser, daemon=True).start()

    # next start — blocks until Ctrl+C
    return subprocess.call(["npm", "run", "start", "--", "-p", str(PORT)], cwd=ROOT)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as err:
        print()
        print(f"FAILED (exit {err.returncode}). Fix the error above, then re-run.")
        raise SystemExit(err.returncode) from err
    except KeyboardInterrupt:
        print("\nStopped.")
        raise SystemExit(0) from None
