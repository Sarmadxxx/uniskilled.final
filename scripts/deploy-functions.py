"""Validate the entire manual deployment request before starting the CLI."""
import os
from pathlib import Path
import re
import subprocess
import sys
import tomllib

ROOT = Path(__file__).resolve().parents[1]
CONFIG = tomllib.loads((ROOT / "supabase/config.toml").read_text())


def plan(target, staging_ref, requested):
    production = "orghkbbohnabcietidiv"
    if CONFIG["project_id"] != production:
        raise ValueError("Production project and supabase/config.toml disagree.")
    if target == "staging":
        if not re.fullmatch(r"[a-z0-9]{20}", staging_ref) or staging_ref == production:
            raise ValueError("Set STAGING_PROJECT_REF to a separate Supabase project.")
        project = staging_ref
    elif target == "production":
        project = production
    else:
        raise ValueError("Choose staging or production.")
    names = requested.split()
    if not names or len(set(names)) != len(names):
        raise ValueError("Provide a nonempty list of distinct function names.")
    for name in names:
        if not re.fullmatch(r"[a-z0-9][a-z0-9_-]*", name):
            raise ValueError("Invalid function name.")
        if not (ROOT / "supabase/functions" / name / "index.ts").is_file():
            raise ValueError(f"Unknown function: {name}")
        if not isinstance(CONFIG["functions"].get(name, {}).get("verify_jwt"), bool):
            raise ValueError(f"Missing explicit verify_jwt for {name}")
    return project, names


def main():
    project, names = plan(os.getenv("DEPLOY_TARGET"), os.getenv("STAGING_PROJECT_REF", ""),
                          os.getenv("REQUESTED_FUNCTIONS", ""))
    if not os.getenv("SUPABASE_ACCESS_TOKEN"):
        raise ValueError("Missing SUPABASE_ACCESS_TOKEN secret.")
    for name in names:
        print(f"::group::{name}", flush=True)
        try:
            subprocess.run(["supabase", "functions", "deploy", name, "--project-ref", project,
                            "--use-api"], cwd=ROOT, check=True)
        finally:
            print("::endgroup::", flush=True)


if __name__ == "__main__":
    try:
        main()
    except ValueError as exc:
        sys.exit(str(exc))
