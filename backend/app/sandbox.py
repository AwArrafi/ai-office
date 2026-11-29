"""Run agent-written pytest code inside a locked-down Docker container. Never on the host."""
import asyncio
import os
import re
import shutil
import tempfile
import time
import uuid

IMAGE = os.getenv("AI_OFFICE_SANDBOX_IMAGE", "ai-office-sandbox")
TIMEOUT = float(os.getenv("AI_OFFICE_SANDBOX_TIMEOUT", "30"))
OUTPUT_CHARS = 4000
LIMITS = ["--network", "none", "--memory", "256m", "--memory-swap", "256m", "--cpus", "1", "--pids-limit", "64",
          "--read-only", "--tmpfs", "/tmp:size=16m", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
          "-e", "PYTHONDONTWRITEBYTECODE=1"]
COMMAND = ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider", "test_generated.py"]

_CODE_BLOCK = re.compile(r"```(?:python|py)?[ \t]*\n(.*?)```", re.S)
_availability = {"checked": 0.0, "ok": False, "error": None}


def extract_code(text: str) -> str:
    return "\n\n".join(b.strip() for b in _CODE_BLOCK.findall(text) if b.strip())


def describe() -> str:
    """Human-readable command for the approval screen."""
    return "docker run --rm " + " ".join(LIMITS) + f" -v <folder-sementara>:/work:ro {IMAGE} " + " ".join(COMMAND)


async def _run(*args: str, timeout: float = 15) -> tuple[int, str]:
    proc = await asyncio.create_subprocess_exec(*args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    try:
        out, _ = await asyncio.wait_for(proc.communicate(), timeout)
    except BaseException:  # timeout or task cancelled: never leave the CLI process behind
        proc.kill()
        await proc.wait()
        raise
    return proc.returncode, out.decode("utf-8", "replace")


async def status() -> dict:
    """Is Docker up and the sandbox image built? Cached 30s because the dashboard polls /health."""
    if time.monotonic() - _availability["checked"] > 30:
        try:
            code, out = await _run("docker", "image", "inspect", IMAGE, "--format", "ok")
            ok, error = code == 0, None if code == 0 else out.strip()[:300]
        except (OSError, TimeoutError) as e:
            ok, error = False, f"Docker tidak tersedia: {e!r}"
        _availability.update(checked=time.monotonic(), ok=ok, error=error)
    return {"ok": _availability["ok"], "image": IMAGE, "error": _availability["error"]}


async def run_tests(code: str) -> dict:
    """passed: True/False when pytest ran, None when it ran but found no tests. Raises RuntimeError on infra failure."""
    workdir = tempfile.mkdtemp(prefix="ai-office-sandbox-")
    name = f"ai-office-test-{uuid.uuid4().hex[:12]}"
    try:
        with open(os.path.join(workdir, "test_generated.py"), "w", encoding="utf-8") as f:
            f.write(code)
        try:
            code_, out = await _run("docker", "run", "--rm", "--name", name, *LIMITS, "-v", f"{workdir}:/work:ro",
                                    IMAGE, *COMMAND, timeout=TIMEOUT)
        except TimeoutError:
            return {"passed": False, "exit_code": None, "output": f"Test dihentikan: melewati batas {TIMEOUT:.0f} detik."}
        except OSError as e:
            raise RuntimeError(f"Docker tidak bisa dijalankan: {e!r}") from e
        if code_ == 125:  # docker itself failed (daemon down, image missing), not the tests
            raise RuntimeError(f"Docker gagal menjalankan container: {out.strip()[:500]}")
        out = out if len(out) <= OUTPUT_CHARS else out[:OUTPUT_CHARS] + "\n...[dipotong]"
        return {"passed": {0: True, 5: None}.get(code_, False), "exit_code": code_, "output": out}
    finally:
        # Killing the docker CLI does not stop the container, so remove it explicitly (no-op if already gone).
        try:
            await _run("docker", "rm", "-f", name, timeout=15)
        except Exception:
            pass
        shutil.rmtree(workdir, ignore_errors=True)
