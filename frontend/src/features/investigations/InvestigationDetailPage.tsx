import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Archive, Pencil, RotateCcw, Trash2 } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DetailRows, type DetailRow } from "../../components/ui/DetailRows";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { ApiError } from "../../lib/api/client";
import {
  investigationsApi,
  type Investigation,
} from "../../lib/api/investigations";
import { formatUtcTimestamp } from "../../lib/format";
import { InvestigationEditForm } from "./components/InvestigationEditForm";
import { InvestigationEventsPanel } from "../events/components/InvestigationEventsPanel";
import { InvestigationEvidencePanel } from "../evidence/components/InvestigationEvidencePanel";
import { InvestigationTimelinePanel } from "../timeline/components/InvestigationTimelinePanel";
import {
  InvestigationPriorityBadge,
  InvestigationStatusBadge,
} from "./components/InvestigationTable";
import { useInvestigation } from "./hooks";

type PendingAction = "archive" | "delete" | null;

export function InvestigationDetailPage() {
  const { investigationId } = useParams<{ investigationId: string }>();
  const navigate = useNavigate();
  const { data, loading, error, notFound, setData, reload } =
    useInvestigation(investigationId);

  const [editing, setEditing] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const archived = data?.archived_at !== null && data?.archived_at !== undefined;

  const runArchive = async () => {
    if (!data) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await investigationsApi.archive(data.id);
      setData(updated);
      setPendingAction(null);
      setEditing(false);
    } catch (caught) {
      setActionError(
        caught instanceof ApiError ? caught.message : "The investigation could not be archived.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const runRestore = async () => {
    if (!data) return;
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = await investigationsApi.restore(data.id);
      setData(updated);
    } catch (caught) {
      setActionError(
        caught instanceof ApiError ? caught.message : "The investigation could not be restored.",
      );
    } finally {
      setActionBusy(false);
    }
  };

  const runDelete = async () => {
    if (!data) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await investigationsApi.remove(data.id);
      navigate("/investigations", { replace: true });
    } catch (caught) {
      setActionError(
        caught instanceof ApiError ? caught.message : "The investigation could not be deleted.",
      );
      setActionBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading investigation">
        <BackLink />
        <div className="border border-line bg-panel p-4">
          <div className="h-4 w-64 animate-pulse bg-elevated" />
          <div className="mt-3 h-3 w-96 animate-pulse bg-elevated" />
          <div className="mt-2 h-3 w-72 animate-pulse bg-elevated" />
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
            title="Investigation not found"
            description="This case does not exist in the workspace. It may have been deleted permanently."
            action={
              <Link
                to="/investigations"
                className="border border-edge bg-elevated px-2 py-1 text-2xs text-ink hover:bg-[#171c22]"
              >
                Back to registry
              </Link>
            }
          />
        ) : (
          <Alert
            tone="error"
            title="Investigation could not be loaded"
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

  const metadata: DetailRow[] = [
    { label: "Case ID", value: data.id, mono: true, title: data.id },
    { label: "Status", value: <InvestigationStatusBadge status={data.status} /> },
    { label: "Priority", value: <InvestigationPriorityBadge priority={data.priority} /> },
    { label: "Created", value: formatUtcTimestamp(data.created_at), mono: true },
    { label: "Modified", value: formatUtcTimestamp(data.updated_at), mono: true },
    {
      label: "Archived",
      value: data.archived_at ? formatUtcTimestamp(data.archived_at) : "No",
      mono: Boolean(data.archived_at),
    },
  ];

  return (
    <div className="space-y-4">
      <BackLink />

      <PageHeader
        eyebrow="Workspace / Case"
        title={data.title}
        description={`Case ${data.id.slice(0, 8).toUpperCase()} · created ${formatUtcTimestamp(data.created_at)}`}
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setEditing((current) => !current)}
              disabled={archived}
              title={archived ? "Restore the investigation before editing" : "Edit investigation"}
            >
              <Pencil className="size-3" aria-hidden="true" />
              {editing ? "Close editor" : "Edit"}
            </Button>
            {archived ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void runRestore()}
                disabled={actionBusy}
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                Restore
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setActionError(null);
                  setPendingAction("archive");
                }}
              >
                <Archive className="size-3" aria-hidden="true" />
                Archive
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setActionError(null);
                setPendingAction("delete");
              }}
            >
              <Trash2 className="size-3 text-danger" aria-hidden="true" />
              Delete
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <InvestigationStatusBadge status={data.status} />
        <InvestigationPriorityBadge priority={data.priority} />
        {archived && <Badge tone="neutral">Archived · read-only</Badge>}
      </div>

      {archived && (
        <Alert tone="warning" title="Investigation is archived">
          Archived cases are excluded from the default registry and cannot be edited. All
          records are retained; restore the case to resume work.
        </Alert>
      )}

      {actionError && (
        <Alert tone="error" title="Action failed">
          {actionError}
        </Alert>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          {editing && !archived ? (
            <Panel title="Edit investigation">
              <InvestigationEditForm
                investigation={data}
                onSaved={(updated: Investigation) => {
                  setData(updated);
                  setEditing(false);
                }}
                onCancel={() => setEditing(false)}
              />
            </Panel>
          ) : (
            <Panel title="Case notes">
              {data.description ? (
                <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted">
                  {data.description}
                </p>
              ) : (
                <p className="text-xs text-faint">
                  No description recorded. Use Edit to document the scope of this case.
                </p>
              )}
            </Panel>
          )}

          <InvestigationEventsPanel investigation={data} />

          <InvestigationTimelinePanel investigation={data} />

          <InvestigationEvidencePanel investigation={data} />

          <Panel title="Record control">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-md">
                <p className="text-2xs leading-relaxed text-muted">
                  Deleting removes this investigation permanently from the local SQLite
                  database. Archive instead if the case may be needed later.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setActionError(null);
                  setPendingAction("delete");
                }}
              >
                <Trash2 className="size-3 text-danger" aria-hidden="true" />
                Delete permanently
              </Button>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Case metadata" bodyClassName="px-3 py-2">
            <DetailRows rows={metadata} />
          </Panel>
          <p className="px-1 font-mono text-3xs leading-relaxed text-faint/70">
            Events recorded in this case are listed above with real counts. Evidence and
            timeline reconstruction attach to this case where available.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={pendingAction === "archive"}
        title="Archive investigation"
        confirmLabel="Archive case"
        message={
          <>
            <span className="text-ink">{data.title}</span> will leave the default registry and
            become read-only. All stored data is retained and the case can be restored at any
            time.
          </>
        }
        busy={actionBusy}
        error={actionError}
        onConfirm={() => void runArchive()}
        onCancel={() => setPendingAction(null)}
      />

      <ConfirmDialog
        open={pendingAction === "delete"}
        title="Delete investigation permanently"
        confirmLabel="Delete investigation"
        destructive
        message={
          <>
            <span className="text-ink">{data.title}</span> will be permanently removed from
            this workspace. This action cannot be undone and no copy is retained.
          </>
        }
        busy={actionBusy}
        error={actionError}
        onConfirm={() => void runDelete()}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/investigations"
      className="inline-flex items-center gap-1.5 text-2xs text-faint transition-colors hover:text-ink"
    >
      <ArrowLeft className="size-3" aria-hidden="true" />
      Investigations
    </Link>
  );
}
