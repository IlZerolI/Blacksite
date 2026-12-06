import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Activity, ArrowLeft, Pencil, Trash2 } from "lucide-react";

import { Alert } from "../../components/ui/Alert";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { DetailRows, type DetailRow } from "../../components/ui/DetailRows";
import { EmptyState } from "../../components/ui/EmptyState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Panel } from "../../components/ui/Panel";
import { ApiError } from "../../lib/api/client";
import { eventsApi } from "../../lib/api/events";
import { formatUtcTimestamp } from "../../lib/format";
import { EventEditForm } from "./components/EventEditForm";
import {
  EventCategoryBadge,
  EventConfidenceBadge,
  EventSeverityBadge,
} from "./components/EventTable";
import { useEvent } from "./hooks";
import { SOURCE_META } from "./meta";

export function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { data, loading, error, notFound, setData, reload } = useEvent(eventId);

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const runDelete = async () => {
    if (!data) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await eventsApi.remove(data.id);
      navigate("/events", { replace: true });
    } catch (caught) {
      setDeleteError(
        caught instanceof ApiError ? caught.message : "The event could not be deleted.",
      );
      setDeleting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading event">
        <BackLink />
        <div className="border border-line bg-panel p-4">
          <div className="h-4 w-72 animate-pulse bg-elevated" />
          <div className="mt-3 h-3 w-96 animate-pulse bg-elevated" />
          <div className="mt-2 h-3 w-64 animate-pulse bg-elevated" />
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
            icon={Activity}
            title="Event not found"
            description="This event does not exist in the workspace. It may have been deleted, or the case it belonged to was deleted permanently."
            action={
              <Link
                to="/events"
                className="border border-edge bg-elevated px-2 py-1 text-2xs text-ink hover:bg-[#171c22]"
              >
                Back to explorer
              </Link>
            }
          />
        ) : (
          <Alert
            tone="error"
            title="Event could not be loaded"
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
    { label: "Event ID", value: data.id, mono: true, title: data.id },
    {
      label: "Investigation",
      value: (
        <Link
          to={`/investigations/${data.investigation_id}`}
          className="text-accent-strong hover:underline"
        >
          {data.investigation.title}
        </Link>
      ),
    },
    { label: "Event type", value: data.event_type },
    { label: "Occurred", value: formatUtcTimestamp(data.occurred_at), mono: true },
    { label: "Recorded", value: formatUtcTimestamp(data.created_at), mono: true },
    { label: "Modified", value: formatUtcTimestamp(data.updated_at), mono: true },
    { label: "Source type", value: SOURCE_META[data.source_type].label },
    { label: "Source name", value: data.source_name || "—" },
    {
      label: "Source reference",
      value: data.source_reference || "—",
      mono: Boolean(data.source_reference),
      title: data.source_reference,
    },
    { label: "Location", value: data.location || "—" },
  ];

  const metadataKeys = Object.keys(data.metadata ?? {});

  return (
    <div className="space-y-4">
      <BackLink investigation={data.investigation} />

      <PageHeader
        eyebrow="Workspace / Event"
        title={data.title}
        description={`${data.event_type} · ${data.investigation.title} · occurred ${formatUtcTimestamp(
          data.occurred_at,
        )}`}
        actions={
          <>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setNotice(null);
                setEditing((current) => !current);
              }}
            >
              <Pencil className="size-3" aria-hidden="true" />
              {editing ? "Close editor" : "Edit"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDeleteError(null);
                setConfirmDelete(true);
              }}
            >
              <Trash2 className="size-3 text-danger" aria-hidden="true" />
              Delete
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        <EventCategoryBadge category={data.category} />
        <EventSeverityBadge severity={data.severity} />
        <EventConfidenceBadge confidence={data.confidence} />
        <Badge tone="neutral">{SOURCE_META[data.source_type].label} source</Badge>
        {data.tags.map((tag) => (
          <span
            key={tag}
            className="border border-line bg-inset px-1.5 py-[2px] font-mono text-3xs text-muted"
          >
            {tag}
          </span>
        ))}
      </div>

      {notice && (
        <Alert tone="info" title="Changes saved">
          {notice}
        </Alert>
      )}

      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          {editing ? (
            <Panel title="Edit event">
              <EventEditForm
                event={data}
                onSaved={(updated) => {
                  setData(updated);
                  setEditing(false);
                  setNotice("Event details were updated and the modification time advanced.");
                }}
                onCancel={() => setEditing(false)}
              />
            </Panel>
          ) : (
            <Panel title="Description">
              {data.description ? (
                <p className="text-xs leading-relaxed whitespace-pre-wrap text-muted">
                  {data.description}
                </p>
              ) : (
                <p className="text-xs text-faint">
                  No description recorded. Use Edit to document what was observed.
                </p>
              )}
            </Panel>
          )}

          <Panel
            title="Structured metadata"
            hint={`${metadataKeys.length} ${metadataKeys.length === 1 ? "key" : "keys"}`}
          >
            {metadataKeys.length === 0 ? (
              <p className="text-xs text-faint">
                No structured metadata recorded for this event.
              </p>
            ) : (
              <details open={metadataKeys.length <= 8}>
                <summary className="cursor-pointer text-2xs text-muted select-none hover:text-ink">
                  Show metadata
                </summary>
                <pre className="mt-2 max-h-72 overflow-auto border border-line bg-inset p-2 font-mono text-2xs leading-relaxed text-muted">
                  {JSON.stringify(data.metadata, null, 2)}
                </pre>
              </details>
            )}
          </Panel>

          <Panel title="Record control">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="max-w-md text-2xs leading-relaxed text-muted">
                Deleting removes this event and its tags permanently from the local
                database. The investigation itself is not affected.
              </p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setDeleteError(null);
                  setConfirmDelete(true);
                }}
              >
                <Trash2 className="size-3 text-danger" aria-hidden="true" />
                Delete permanently
              </Button>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Event metadata" bodyClassName="px-3 py-2">
            <DetailRows rows={metadata} />
          </Panel>
          <p className="px-1 font-mono text-3xs leading-relaxed text-faint/70">
            Source references are descriptive metadata only. BLACKSITE never opens or executes
            imported content.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete event permanently"
        confirmLabel="Delete event"
        destructive
        busy={deleting}
        error={deleteError}
        message={
          <>
            <span className="text-ink">{data.title}</span> will be permanently removed from{" "}
            {data.investigation.title}. The action cannot be undone and no copy is retained.
          </>
        }
        onConfirm={() => void runDelete()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function BackLink({ investigation }: { investigation?: { id: string; title: string } }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-2xs text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-3" aria-hidden="true" />
        Event Explorer
      </Link>
      {investigation && (
        <Link
          to={`/investigations/${investigation.id}`}
          className="text-2xs text-faint transition-colors hover:text-ink"
        >
          {investigation.title}
        </Link>
      )}
    </div>
  );
}
