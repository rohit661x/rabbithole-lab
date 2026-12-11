"""Rehearse the December 11 prototype rollbacks in an isolated local clone."""

import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

REPOSITORY = Path(__file__).resolve().parents[1]
BASELINE = "ec15b810fd324decb1e23b9b46de53354f282702"
RELEASE = "4bc039e25b6b7d8e15fbde2699a4a01bcaca12ea"
CHECKPOINT = "ea6402e0edc797d9b21ca8704401f7c51ea1ef4b"


def git(directory, *args):
    # An inherited index or worktree override could point a rehearsal at the caller.
    env = {key: value for key, value in os.environ.items() if not key.startswith("GIT_")}
    result = subprocess.run(
        ["git", "-c", f"core.hooksPath={os.devnull}", *args],
        cwd=directory, env=env, text=True, capture_output=True,
    )
    if result.returncode:
        raise SystemExit(f"git {args[0]} failed: {result.stderr.strip() or result.stdout.strip()}")
    return result.stdout.strip()


def verify_tree(repo, revision):
    expected = git(repo, "rev-parse", revision + "^{tree}")
    if git(repo, "write-tree") != expected:
        raise SystemExit(f"Restored index differs from {revision}")
    git(repo, "diff", "--exit-code", "--quiet", "--")
    print(f"Restored {revision[:7]} tree {expected}")


def main():
    with TemporaryDirectory(prefix="rabbithole-recovery-") as temporary:
        repo = Path(temporary) / "rehearsal"
        git(REPOSITORY, "clone", "--local", "--no-hardlinks", "--no-checkout", str(REPOSITORY), str(repo))
        for name, commit in (("prototype-base-2026-12-11", BASELINE), ("prototype-prelaunch-v2", RELEASE)):
            if git(repo, "rev-parse", "--verify", f"refs/tags/{name}^{{commit}}") != commit:
                raise SystemExit(f"{name} does not point to {commit}")
            print(f"Verified {name} at {commit}")

        git(repo, "checkout", "--detach", CHECKPOINT)
        commits = git(repo, "rev-list", "--first-parent", f"{RELEASE}..{CHECKPOINT}").splitlines()
        if len(commits) != 5 or git(repo, "rev-parse", commits[-1] + "^1") != RELEASE:
            raise SystemExit("Expected the five December 11 merges leading back to v2")

        for commit in commits:
            git(repo, "revert", "--no-commit", "-m", "1", commit)
            verify_tree(repo, git(repo, "rev-parse", commit + "^1"))

        git(repo, "restore", "--source=" + BASELINE, "--staged", "--worktree", "--", ".")
        verify_tree(repo, BASELINE)


if __name__ == "__main__":
    main()
