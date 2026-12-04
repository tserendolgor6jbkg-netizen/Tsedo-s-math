"""Вэб серверийг цонхгүй ажиллуулж, унтарвал дахин асаана.

Task Scheduler ("Tsedo math server") үүнийг pythonw.exe-ээр асаадаг тул цонх гарахгүй.
Порт 8000 дээр сервер хариу өгч байвал (SERVER_ASAAH.bat зэргээр асаасан ч) юу ч хийхгүй.
Серверийн гаралт instance/server.log файлд бичигдэнэ.
"""
import os
import subprocess
import time
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent
LOG = ROOT / "instance" / "server.log"
HEALTH = "http://127.0.0.1:8000/api/health"
CHECK_SECONDS = 20
MAX_LOG_BYTES = 5 * 1024 * 1024


def healthy() -> bool:
    try:
        with urllib.request.urlopen(HEALTH, timeout=10) as response:
            return response.status == 200
    except OSError:
        return False


def note(message: str) -> None:
    with LOG.open("a", encoding="utf-8") as log:
        log.write(f"[{datetime.now():%Y-%m-%d %H:%M:%S}] {message}\n")


def stop(child: subprocess.Popen) -> None:
    """Зөвхөн энэ скриптийн өөрийн асаасан процессыг (дэд процесстой нь) зогсооно."""
    if child.poll() is None:
        subprocess.run(["taskkill", "/PID", str(child.pid), "/T", "/F"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                       creationflags=subprocess.CREATE_NO_WINDOW)


def start() -> subprocess.Popen:
    if LOG.is_file() and LOG.stat().st_size > MAX_LOG_BYTES:
        LOG.replace(LOG.with_suffix(".old.log"))
    note("Сервер асааж байна.")
    env = {**os.environ, "PYTHONUNBUFFERED": "1", "PYTHONIOENCODING": "utf-8"}
    venv = ROOT / ".venv" / "Scripts"
    if venv.is_dir():
        env["PATH"] = f"{venv}{os.pathsep}{env.get('PATH', '')}"
    with LOG.open("ab") as log:
        return subprocess.Popen(
            ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ROOT / "start_lan.ps1")],
            cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=log,
            creationflags=subprocess.CREATE_NO_WINDOW)


def main() -> None:
    LOG.parent.mkdir(exist_ok=True)
    child = None
    failures = 0
    while True:
        if healthy():
            failures = 0
        else:
            failures += 1
            # Шинэ сервер асахад хугацаа өгнө; SERVER_ASAAH.bat-тай мөргөлдөхгүйн тулд нэг удаа хүлээнэ.
            running = child is not None and child.poll() is None
            if failures >= (6 if running else 2):
                if child is not None:
                    stop(child)
                child = start()
                failures = 0
        time.sleep(CHECK_SECONDS)


if __name__ == "__main__":
    main()
