import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Archive,
  Download,
  FileWarning,
  ShieldCheck,
  Trash2,
} from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DetailRows, type DetailRow } from "../../components/ui/DetailRows";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { Spinner } from "../../components/ui/Spinner";
import { ApiError } from "../../lib/api/client";
import {
  evidenceApi,
  evidenceContentUrl,
  evidenceDownloadUrl,
  type EvidenceVerification,
} from "../../lib/api/evidence";
import { formatBytes, formatUtcTimestamp } from "../../lib/format";
import { useEvidence } from "./hooks";
import {
  EVIDENCE_STATUS_META,
  EVIDENCE_TYPE_META,
  INTEGRITY_META,
} from "./meta";

export function EvidenceDetailPage() {
  const { evidenceId } = useParams<{ evidenceId: string }>();
  const navigate = useNavigate();
  const { data, loading, error, notFound, setData, reload } = useEvidence(evidenceId);

  const [verification, setVerification] = useState<EvidenceVerification | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    setVerification(null);
    setPreviewText(null);
    setPreviewError(null);
  }, [evidenceId]);

  useEffect(() => {
    if (!data || data.preview_kind !== "text") return;
    const controller = new AbortController();
    let active = true;
    setPreviewLoading(true);
    setPreviewError(null);

    fetch(evidenceContentUrl(data.id), { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Preview failed with status ${response.status}.`);
        return response.text();
      })
      .then((text) => {
        if (active) setPreviewText(text);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setPreviewError(
          caught instanceof Error ? caught.message : "The preview could not be loaded.",
        );
      })
      .finally(() => {
        if (active) setPreviewLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [data]);

  const verify = async () => {
    if (!data) return;
    setVerifyBusy(true);
    setActionError(null);
    try {
      const result = await evidenceApi.verify(data.id);
      setVerification(result);
      setData({
        ...data,
        integrity_status: result.integrity_status,
        last_verified_at: result.verified_at,
      });
    } catch (caught) {
      setActionError(
        caught instanceof ApiError
          ? caught.message
          : "The integrity check could not be completed.",
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  const remove = async () => {
    if (!data) return;
    setDeleteBusy(true);
    setActionError(null);
    try {
      await evidenceApi.remove(data.id);
      navigate("/evidence", { replace: true });
    } catch (caught) {
      setActionError(
        caught instanceof ApiError ? caught.message : "The evidence could not be deleted.",
      );
      setDeleteBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading evidence">
        <BackLink />
        <div className="border border-line bg-panel p-4">
          <div className="h-4 w-64 animate-pulse bg-elevated" />
          <div className="mt-3 h-3 w-96 animate-pulse bg-elevated" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="space-y-4">
        <BackLink />
        {notFound ? (
          <EmptyState
            icon={Archive}
            title="Evidence not found"
            description="This evidence record does not exist in the workspace. It may have been deleted permanently."
            action={
              <Link
                to="/evidence"
                className="border border-edge bg-elevated px-2 py-1 text-2xs text-ink hover:bg-[#171c22]"
              >
                Back to registry
              </Link>
            }
          />
        ) : (
          <Alert
            tone="error"
            title="Evidence could not be loaded"
            action={
              <Button size="sm" variant="secondary" onClick={reload}>
                Retry
              </Button>
            }
          >
            {error}
          </Alert>
        )}
      </div>
    );
  }

  const integrity = INTEGRITY_META[data.integrity_status];
  const details: DetailRow[] = [
    { label: "Evidence ID", value: data.id, mono: true, title: data.id },
    {
      label: "Investigation",
      value: (
        <Link
          to={`/investigations/${data.investigation_id}`}
          className="hover:text-accent-strong"
        >
          {data.investigation.title}
        </Link>
      ),
    },
    { label: "Original filename", value: data.original_filename, mono: true },
    { label: "Detected content", value: data.detected_type },
    { label: "MIME type", value: data.mime_type, mono: true },
    { label: "Size", value: formatBytes(data.file_size), mono: true },
    { label: "Imported", value: formatUtcTimestamp(data.imported_at), mono: true },
    { label: "Source", value: data.source || "—" },
    {
      label: "Duplicate of",
      value: data.duplicate_of_id ? (
        <Link to={`/evidence/${data.duplicate_of_id}`} className="hover:text-accent-strong">
          Earlier copy
        </Link>
      ) : (
        "No earlier copy in this case"
      ),
    },
    {
      label: "Last verified",
      value: data.last_verified_at ? formatUtcTimestamp(data.last_verified_at) : "Never",
      mono: Boolean(data.last_verified_at),
    },
  ];

  return (
    <div className="space-y-4">
      <BackLink />

      <PageHeader
        eyebrow="Analysis / Evidence"
        title={data.title}
        description={`${data.original_filename} · ${formatBytes(data.file_size)} · imported ${formatUtcTimestamp(data.imported_at)}`}
        actions={
          <>
            <a
              href={evidenceDownloadUrl(data.id)}
              className="inline-flex h-7 items-center gap-1.5 border border-edge bg-elevated px-2 text-2xs text-ink transition-colors hover:bg-[#171c22]"
            >
              <Download className="size-3" aria-hidden="true" />
              Download original
            </a>
            <Button size="sm" variant="secondary" onClick={() => void verify()} disabled={verifyBusy}>
              {verifyBusy ? <Spinner /> : <ShieldCheck className="size-3" aria-hidden="true" />}
              Verify integrity
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="size-3 text-danger" aria-hidden="true" />
              Delete
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={EVIDENCE_TYPE_META[data.evidence_type].tone}>
          {EVIDENCE_TYPE_META[data.evidence_type].label}
        </Badge>
        <Badge tone={EVIDENCE_STATUS_META[data.status].tone}>
          {EVIDENCE_STATUS_META[data.status].label}
        </Badge>
        <Badge tone={integrity.tone}>{integrity.label}</Badge>
        {data.preview_kind === null && <Badge tone="neutral">No inline preview</Badge>}
      </div>

      {(data.integrity_status === "modified" || data.integrity_status === "missing") && (
        <Alert tone="error" title={`Integrity ${data.integrity_status}`}>
          {integrity.description} The stored bytes no longer match the SHA-256 recorded at
          import. Preserve the record and investigate before relying on this file.
        </Alert>
      )}

      {verification && (
        <Alert
          tone={verification.integrity_status === "verified" ? "info" : "error"}
          title={`Verification result: ${INTEGRITY_META[verification.integrity_status].label}`}
        >
          <span className="block">
            Expected hash {verification.expected_sha256.slice(0, 24)}…, actual{" "}
            {verification.actual_sha256
              ? `${verification.actual_sha256.slice(0, 24)}…`
              : "unavailable"}
            . {verification.limitation}
          </span>
        </Alert>
      )}

      {actionError && (
        <Alert tone="error" title="Action failed">
          {actionError}
        </Alert>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Panel
            title="Safe preview"
            hint={
              data.preview_kind === "image"
                ? "image, rendered as data"
                : data.preview_kind === "text"
                  ? "plain text only"
                  : "not available"
            }
          >
            {data.preview_kind === "image" ? (
              <div className="space-y-2">
                <img
                  src={evidenceContentUrl(data.id)}
                  alt={`Preview of ${data.original_filename}`}
                  className="max-h-[520px] max-w-full border border-line bg-inset object-contain"
                />
                <p className="text-2xs text-faint">
                  Images are displayed directly; no scripts or active content are rendered.
                </p>
              </div>
            ) : data.preview_kind === "text" ? (
              previewError ? (
                <Alert tone="warning" title="Preview unavailable">
                  {previewError} Download the original file to inspect it locally.
                </Alert>
              ) : previewLoading && previewText === null ? (
                <div className="h-32 animate-pulse bg-elevated/60" aria-label="Loading preview" />
              ) : (
                <pre className="max-h-[520px] overflow-auto border border-line bg-void/50 p-3 font-mono text-2xs leading-relaxed whitespace-pre-wrap text-muted">
                  {previewText ?? "The file is empty."}
                </pre>
              )
            ) : (
              <div className="flex items-start gap-2 border border-dashed border-line px-3 py-4">
                <FileWarning className="mt-[1px] size-4 shrink-0 text-faint" aria-hidden="true" />
                <div>
                  <p className="text-xs text-ink">No safe inline preview for this file</p>
                  <p className="mt-1 text-2xs leading-relaxed text-muted">
                    {data.detected_type} is not shown in the interface. BLACKSITE never
                    renders imported HTML or executes imported content. Download the
                    original and inspect it in an appropriate, isolated tool.
                  </p>
                </div>
              </div>
            )}
          </Panel>

          <Panel title="Description and notes">
            {data.description || data.notes ? (
              <div className="space-y-3">
                {data.description && (
                  <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted">
                    {data.description}
                  </p>
                )}
                {data.notes && (
                  <div className="border-t border-line pt-2">
                    <p className="label-caps mb-1">Analyst notes</p>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted">
                      {data.notes}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-faint">No description or notes recorded.</p>
            )}
          </Panel>

          <Panel title="Structured metadata">
            {Object.keys(data.metadata).length === 0 ? (
              <p className="text-xs text-faint">No structured metadata recorded.</p>
            ) : (
              <pre className="max-h-64 overflow-auto border border-line bg-void/50 p-2 font-mono text-2xs leading-relaxed text-muted">
                {JSON.stringify(data.metadata, null, 2)}
              </pre>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="File record" bodyClassName="px-3 py-2">
            <DetailRows rows={details} />
          </Panel>

          <Panel title="SHA-256">
            <div className="space-y-2">
              <p className="border border-line bg-inset p-2 font-mono text-2xs leading-relaxed break-all text-muted">
                {data.sha256}
              </p>
              <p className="text-2xs leading-relaxed text-faint">
                The hash identifies the imported bytes. It does not by itself prove who
                created the file or that its contents are truthful.
              </p>
            </div>
          </Panel>

          <Panel title="Tags">
            {data.tags.length === 0 ? (
              <p className="text-xs text-faint">No tags.</p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {data.tags.map((tag) => (
                  <span
                    key={tag}
                    className="border border-line bg-inset px-1.5 py-[1px] font-mono text-3xs text-muted"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </Panel>

          <p className="px-1 font-mono text-3xs leading-relaxed text-faint/70">
            Stored under an application-generated name in the BLACKSITE data directory.
            Downloaded files retain their original filename.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete evidence permanently"
        confirmLabel="Delete evidence"
        destructive
        message={
          <>
            <span className="text-ink">{data.title}</span> and its stored file will be
            permanently removed. This action cannot be undone and no copy is retained.
          </>
        }
        busy={deleteBusy}
        error={actionError}
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/evidence"
      className="inline-flex items-center gap-1.5 text-2xs text-faint transition-colors hover:text-ink"
    >
      <ArrowLeft className="size-3" aria-hidden="true" />
      Evidence
    </Link>
  );
}
