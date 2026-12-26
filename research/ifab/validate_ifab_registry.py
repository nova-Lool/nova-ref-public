#!/usr/bin/env python3
"""Validate NOVA REF's IFAB metadata-only registry; no network or law-text scraping."""
from __future__ import annotations
import json
import re
import sys
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

REQUIRED_LAWS = set(range(1, 18))
ALLOWED_HOSTS = {"theifab.com", "www.theifab.com", "downloads.theifab.com"}

def validate_registry(data: dict) -> list[str]:
    errors: list[str] = []
    edition = data.get("current_edition", {})
    if edition.get("edition") != "2026/27":
        errors.append("current edition must be 2026/27")
    try:
        effective = date.fromisoformat(edition.get("effective_from", ""))
        checked = date.fromisoformat(edition.get("source_verified_at", ""))
    except (TypeError, ValueError):
        errors.append("effective_from and source_verified_at must be ISO dates")
    else:
        if effective != date(2026, 7, 1):
            errors.append("2026/27 effective_from must be 2026-07-01")
        if checked < effective:
            errors.append("source verification date cannot precede effective date")
    for field in ("official_documents_index_url", "official_laws_web_index_url",
                  "official_english_pdf_url", "official_arabic_pdf_url"):
        url = edition.get(field, "")
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_HOSTS:
            errors.append(f"{field} must be an HTTPS IFAB URL")
    if edition.get("content_storage_status") != "metadata_only_no_law_text":
        errors.append("law text must not be copied into this registry")
    if edition.get("archived_binary_sha256") is not None and not re.fullmatch(
        r"[a-f0-9]{64}", edition["archived_binary_sha256"]
    ):
        errors.append("archived_binary_sha256 must be null or lowercase SHA-256")
    laws = data.get("laws", [])
    numbers = [law.get("law_number") for law in laws]
    if set(numbers) != REQUIRED_LAWS or len(numbers) != 17:
        errors.append("registry must contain each IFAB Law 1..17 exactly once")
    for law in laws:
        n = law.get("law_number")
        if not isinstance(n, int) or n not in REQUIRED_LAWS:
            continue
        if not law.get("title_en", "").strip():
            errors.append(f"Law {n} has no English title")
        sections = law.get("sections", [])
        section_ids = [s.get("section_number") for s in sections]
        if len(section_ids) != len(set(section_ids)):
            errors.append(f"Law {n} has duplicate section identifiers")
        for section in sections:
            expected_prefix = f"{n}."
            if not str(section.get("section_number", "")).startswith(expected_prefix):
                errors.append(f"Law {n} has malformed section identifier")
            if not section.get("title_en", "").strip():
                errors.append(f"Law {n} has an unnamed section")
    return errors

def main() -> int:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("law_registry/ifab_laws_2026_27.json")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"ERROR: cannot read registry: {exc}")
        return 2
    errors = validate_registry(data)
    if errors:
        for error in errors:
            print(f"ERROR: {error}")
        return 1
    print("PASS: 2026/27 IFAB metadata registry structure is valid (17 laws).")
    print("NOTICE: this validates metadata only, not the legal interpretation or a local copy of the official text.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
