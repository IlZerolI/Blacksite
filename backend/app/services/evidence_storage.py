"""Safe local evidence storage.

Files are streamed into an application-controlled directory under a generated
name with no extension. Original filenames are metadata only. Nothing here
executes, extracts or follows imported content, and every read is constrained
to the storage directory.
"""

from __future__ import annotations

import hashlib
import os
import re
import uuid
from dataclasses import dataclass
from pathlib import Path, PurePosixPath

from fastapi import UploadFile

from app.core.errors import ApiError, BadRequestError
from app.core.logging import get_logger
from app.db.models.enums import EvidenceType

logger = get_logger(__name__)

CHUNK_SIZE = 1024 * 1024
SAMPLE_SIZE = 8192
MAX_FILENAME_LENGTH = 255

#: Generated stored names: 32 lowercase hex characters, no extension.
STORED_NAME_PATTERN = re.compile(r"^[0-9a-f]{32}$")

IMAGE_MIME_TYPES = {
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
}

MAGIC_SIGNATURES: tuple[tuple[bytes, str, str, EvidenceType], ...] = (
    (b"%PDF-", "pdf document", "application/pdf", EvidenceType.DOCUMENT),
    (b"\x89PNG\r\n\x1a\n", "png image", "image/png", EvidenceType.IMAGE),
    (b"\xff\xd8\xff", "jpeg image", "image/jpeg", EvidenceType.IMAGE),
    (b"GIF87a", "gif image", "image/gif", EvidenceType.IMAGE),
    (b"GIF89a", "gif image", "image/gif", EvidenceType.IMAGE),
    (b"PK\x03\x04", "zip archive", "application/zip", EvidenceType.ARCHIVE),
    (b"\x1f\x8b", "gzip archive", "application/gzip", EvidenceType.ARCHIVE),
    (b"7z\xbc\xaf\x27\x1c", "7zip archive", "application/x-7z-compressed", EvidenceType.ARCHIVE),
    (b"Rar!\x1a\x07", "rar archive", "application/vnd.rar", EvidenceType.ARCHIVE),
    (
        b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",
        "ole compound document",
        "application/x-ole-storage",
        EvidenceType.DOCUMENT,
    ),
    (b"\x7fELF", "elf executable", "application/x-elf", EvidenceType.OTHER),
    (b"MZ", "portable executable", "application/x-msdownload", EvidenceType.OTHER),
)

TEXT_EXTENSIONS = {"txt", "text", "md", "markdown", "csv", "tsv", "json", "jsonl", "xml", "yaml", "yml", "ini", "conf"}
LOG_EXTENSIONS = {"log", "evtx"}
NETWORK_EXTENSIONS = {"pcap", "pcapng", "cap"}
OFFICE_EXTENSIONS = {"docx", "xlsx", "pptx", "odt", "ods", "odp"}

WINDOWS_RESERVED = {
    "CON", "PRN", "AUX", "NUL",
    *(f"COM{index}" for index in range(1, 10)),
    *(f"LPT{index}" for index in range(1, 10)),
}


class FileTooLargeError(ApiError):
    status_code = 413
    code = "file_too_large"
    message = "The file exceeds the configured evidence size limit."


@dataclass(slots=True)
class IngestResult:
    stored_filename: str
    original_filename: str
    file_size: int
    sha256: str
    mime_type: str
    detected_type: str
    evidence_type: EvidenceType


@dataclass(slots=True)
class VerificationResult:
    exists: bool
    size_matches: bool
    hash_matches: bool
    actual_size: int | None
    actual_sha256: str | None


def sanitise_filename(raw: str | None) -> str:
    """Reduce a client filename to a safe display name (never a path)."""
    if not raw:
        return "evidence"
    base = PurePosixPath(raw.replace("\\", "/")).name
    base = "".join(character for character in base if character.isprintable())
    base = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", base).strip(" .")
    if not base:
        return "evidence"
    stem, dot, suffix = base.rpartition(".")
    if dot and stem.upper() in WINDOWS_RESERVED:
        base = f"_{base}"
    return base[:MAX_FILENAME_LENGTH] or "evidence"


def _looks_textual(sample: bytes) -> bool:
    if not sample:
        return False
    if b"\x00" in sample:
        return False
    try:
        sample.decode("utf-8")
    except UnicodeDecodeError:
        # Allow a few trailing bytes from a multi-byte character.
        try:
            sample[:-3].decode("utf-8")
            if not any(byte < 9 or 14 <= byte < 32 for byte in sample):
                return True
        except UnicodeDecodeError:
            return False
    return not any(byte < 9 or 14 <= byte < 32 for byte in sample[:SAMPLE_SIZE])


def detect_file_type(
    sample: bytes, original_filename: str
) -> tuple[str, str, EvidenceType]:
    """Identify content from its bytes, not only its extension."""
    for signature, label, mime, evidence_type in MAGIC_SIGNATURES:
        if sample.startswith(signature):
            suffix = PurePosixPath(original_filename).suffix.lower().lstrip(".")
            if signature == b"PK\x03\x04" and suffix in OFFICE_EXTENSIONS:
                return (
                    f"office document ({suffix})",
                    "application/vnd.openxmlformats-officedocument",
                    EvidenceType.DOCUMENT,
                )
            if signature == b"RIFF" and sample[8:12] == b"WEBP":
                return "webp image", "image/webp", EvidenceType.IMAGE
            return label, mime, evidence_type

    if sample.startswith(b"RIFF") and sample[8:12] == b"WEBP":
        return "webp image", "image/webp", EvidenceType.IMAGE

    suffix = PurePosixPath(original_filename).suffix.lower().lstrip(".")

    if suffix in NETWORK_EXTENSIONS:
        return (
            f"{suffix.upper()} capture",
            "application/vnd.tcpdump.pcap",
            EvidenceType.NETWORK,
        )
    if suffix in LOG_EXTENSIONS:
        return f"{suffix} log", "text/plain", EvidenceType.LOG
    if suffix in OFFICE_EXTENSIONS:
        return f"{suffix} document", "application/octet-stream", EvidenceType.DOCUMENT
    if suffix in TEXT_EXTENSIONS:
        mime = "application/json" if suffix in {"json", "jsonl"} else "text/plain"
        return f"{suffix} text", mime, EvidenceType.TEXT

    if _looks_textual(sample):
        return "plain text", "text/plain", EvidenceType.TEXT

    if not sample:
        return "empty file", "application/octet-stream", EvidenceType.OTHER

    return "unrecognised binary", "application/octet-stream", EvidenceType.OTHER


class EvidenceStorage:
    """Owns the evidence directory and all file-level operations."""

    def __init__(self, root: Path, *, max_bytes: int, preview_bytes: int) -> None:
        self.root = Path(root)
        self.max_bytes = max_bytes
        self.preview_bytes = preview_bytes
        self.root.mkdir(parents=True, exist_ok=True)

    def path_for(self, stored_filename: str) -> Path:
        if not STORED_NAME_PATTERN.fullmatch(stored_filename):
            raise BadRequestError(
                "The stored evidence name is invalid.", code="invalid_stored_name"
            )
        candidate = self.root / stored_filename
        if candidate.is_symlink():
            raise BadRequestError(
                "Symbolic links are not valid evidence files.",
                code="unsafe_evidence_path",
            )
        resolved_root = self.root.resolve()
        resolved = candidate.resolve()
        if resolved.parent != resolved_root:
            raise BadRequestError(
                "The evidence path leaves the evidence directory.",
                code="unsafe_evidence_path",
            )
        return candidate

    async def ingest(self, upload: UploadFile) -> IngestResult:
        original = sanitise_filename(upload.filename)
        stored = uuid.uuid4().hex
        destination = self.root / stored
        hasher = hashlib.sha256()
        size = 0
        sample = b""

        try:
            with destination.open("xb") as output:
                while True:
                    chunk = await upload.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    size += len(chunk)
                    if size > self.max_bytes:
                        raise FileTooLargeError(
                            f"Files must be {self.max_bytes} bytes or smaller.",
                            details={"max_bytes": self.max_bytes},
                        )
                    if len(sample) < SAMPLE_SIZE:
                        sample += chunk[: SAMPLE_SIZE - len(sample)]
                    hasher.update(chunk)
                    output.write(chunk)
            if not destination.is_file():
                raise OSError("evidence file was not written")
        except BaseException:
            destination.unlink(missing_ok=True)
            raise
        finally:
            await upload.close()

        detected_type, mime_type, evidence_type = detect_file_type(sample, original)
        return IngestResult(
            stored_filename=stored,
            original_filename=original,
            file_size=size,
            sha256=hasher.hexdigest(),
            mime_type=mime_type,
            detected_type=detected_type,
            evidence_type=evidence_type,
        )

    def verify(
        self, stored_filename: str, *, expected_sha256: str, expected_size: int
    ) -> VerificationResult:
        path = self.path_for(stored_filename)
        if not path.is_file():
            return VerificationResult(
                exists=False,
                size_matches=False,
                hash_matches=False,
                actual_size=None,
                actual_sha256=None,
            )

        hasher = hashlib.sha256()
        size = 0
        with path.open("rb") as source:
            while chunk := source.read(CHUNK_SIZE):
                size += len(chunk)
                hasher.update(chunk)
        actual_sha = hasher.hexdigest()
        return VerificationResult(
            exists=True,
            size_matches=size == expected_size,
            hash_matches=actual_sha == expected_sha256,
            actual_size=size,
            actual_sha256=actual_sha,
        )

    def read_text(self, stored_filename: str, *, limit: int | None = None) -> str:
        path = self.path_for(stored_filename)
        if not path.is_file():
            raise BadRequestError(
                "The evidence file is missing from local storage.",
                code="evidence_file_missing",
            )
        maximum = limit or self.preview_bytes
        with path.open("rb") as source:
            data = source.read(maximum)
        return data.decode("utf-8", errors="replace")

    def delete(self, stored_filename: str) -> None:
        try:
            self.path_for(stored_filename).unlink(missing_ok=True)
        except (OSError, BadRequestError):
            logger.warning(
                "could not remove evidence file %s from local storage",
                stored_filename,
            )

    def cached_size(self, stored_filename: str) -> int | None:
        try:
            path = self.path_for(stored_filename)
            return path.stat().st_size if path.is_file() else None
        except (OSError, BadRequestError):
            return None


def hash_matches(*, expected: str, actual: str | None) -> bool:
    return actual is not None and os.path.normcase(expected) == os.path.normcase(actual)


__all__ = [
    "EvidenceStorage",
    "FileTooLargeError",
    "IMAGE_MIME_TYPES",
    "IngestResult",
    "VerificationResult",
    "detect_file_type",
    "sanitise_filename",
]
