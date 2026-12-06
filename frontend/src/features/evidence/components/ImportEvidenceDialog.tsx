import { useEffect, useId, useMemo, useState } from "react";

import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Field, inputClassName, selectClassName, textareaClassName } from "../../../components/ui/Field";
import { Modal } from "../../../components/ui/Modal";
import { Spinner } from "../../../components/ui/Spinner";
import { ApiError } from "../../../lib/api/client";
import {
  evidenceApi,
  type EvidenceRecord,
  type EvidenceType,
} from "../../../lib/api/evidence";
import { EVIDENCE_TYPE_META, EVIDENCE_TYPE_ORDER } from "../meta";
import type { InvestigationOption } from "../../events/hooks";

interface ImportEvidenceDialogProps {
  open: boolean;
  onClose: () => void;
  onImported: (record: EvidenceRecord) => void;
  investigations: InvestigationOption[];
  investigationsLoading?: boolean;
  investigationsError?: string | null;
  fixedInvestigationId?: string;
  fixedInvestigationTitle?: string;
}

export function ImportEvidenceDialog({
  open,
  onClose,
  onImported,
  investigations,
  investigationsLoading,
  investigationsError,
  fixedInvestigationId,
  fixedInvestigationTitle,
}: ImportEvidenceDialogProps) {
  const prefix = useId();
  const [investigationId, setInvestigationId] = useState(fixedInvestigationId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [evidenceType, setEvidenceType] = useState<EvidenceType | "">("");
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setInvestigationId(fixedInvestigationId ?? "");
    setFile(null);
    setTitle("");
    setDescription("");
    setEvidenceType("");
    setSource("");
    setNotes("");
    setTags("");
    setErrors({});
    setFailure(null);
    setBusy(false);
  }, [open, fixedInvestigationId]);

  const selectedInvestigation = useMemo(
    () => investigations.find((item) => item.id === investigationId),
    [investigations, investigationId],
  );

  const handleFile = (selected: File | null) => {
    setFile(selected);
    setTitle((current) => {
      if (current.trim()) return current;
      if (!selected) return "";
      return selected.name.slice(0, 200);
    });
    setErrors((current) => ({ ...current, file: "" }));
  };

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (!file) nextErrors.file = "Select a file to import.";
    if (!investigationId) nextErrors.investigation = "Choose the investigation this evidence belongs to.";
    if (!title.trim()) nextErrors.title = "A title is required.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !file || !investigationId) return;

    setBusy(true);
    setFailure(null);
    try {
      const created = await evidenceApi.upload(investigationId, {
        file,
        title: title.trim(),
        description: description.trim(),
        evidence_type: evidenceType,
        source: source.trim(),
        notes: notes.trim(),
        tags: tags
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      });
      onImported(created);
      onClose();
    } catch (caught) {
      setFailure(
        caught instanceof ApiError
          ? caught.message
          : "The evidence file could not be imported.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Import evidence"
      description="Files are copied into BLACKSITE's evidence directory, hashed with SHA-256 and never executed. Original filenames are kept as metadata only."
      onClose={onClose}
      busy={busy}
      size="lg"
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={() => void submit()} disabled={busy}>
            {busy ? <Spinner /> : null}
            Import file
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {failure && (
          <Alert tone="error" title="Import failed">
            {failure}
          </Alert>
        )}
        {investigationsError && (
          <Alert tone="warning" title="Investigations could not be loaded">
            {investigationsError}
          </Alert>
        )}

        <Field
          label="File"
          htmlFor={`${prefix}-file`}
          required
          error={errors.file}
          hint="No file is executed or auto-extracted. Archives remain opaque files."
        >
          <input
            id={`${prefix}-file`}
            type="file"
            onChange={(event) => handleFile(event.target.files?.[0] ?? null)}
            disabled={busy}
            className="block w-full cursor-pointer border border-line bg-inset text-2xs text-muted file:mr-3 file:border-0 file:bg-elevated file:px-3 file:py-2 file:text-2xs file:text-ink"
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Investigation" htmlFor={`${prefix}-case`} required error={errors.investigation}>
            {fixedInvestigationId ? (
              <input
                id={`${prefix}-case`}
                value={fixedInvestigationTitle ?? "Current investigation"}
                readOnly
                className={inputClassName}
              />
            ) : (
              <select
                id={`${prefix}-case`}
                value={investigationId}
                onChange={(event) => setInvestigationId(event.target.value)}
                className={selectClassName}
                disabled={investigationsLoading || busy}
              >
                <option value="">
                  {investigationsLoading ? "Loading investigations…" : "Select investigation"}
                </option>
                {investigations.map((investigation) => (
                  <option key={investigation.id} value={investigation.id}>
                    {investigation.title}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field label="Title" htmlFor={`${prefix}-title`} required error={errors.title}>
            <input
              id={`${prefix}-title`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={200}
              className={inputClassName}
              disabled={busy}
            />
          </Field>

          <Field label="Evidence type" htmlFor={`${prefix}-type`} hint="Leave automatic to classify from file content.">
            <select
              id={`${prefix}-type`}
              value={evidenceType}
              onChange={(event) => setEvidenceType(event.target.value as EvidenceType | "")}
              className={selectClassName}
              disabled={busy}
            >
              <option value="">Automatic detection</option>
              {EVIDENCE_TYPE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {EVIDENCE_TYPE_META[value].label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Source" htmlFor={`${prefix}-source`} hint="Where the file was obtained.">
            <input
              id={`${prefix}-source`}
              value={source}
              onChange={(event) => setSource(event.target.value)}
              maxLength={300}
              className={inputClassName}
              disabled={busy}
            />
          </Field>

          <Field
            label="Tags"
            htmlFor={`${prefix}-tags`}
            hint="Comma separated; normalised to lower case."
            className="sm:col-span-2"
          >
            <input
              id={`${prefix}-tags`}
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="e.g. triage, endpoint, export"
              className={inputClassName}
              disabled={busy}
            />
          </Field>

          <Field label="Description" htmlFor={`${prefix}-description`} className="sm:col-span-2">
            <textarea
              id={`${prefix}-description`}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={2}
              maxLength={5000}
              className={textareaClassName}
              disabled={busy}
            />
          </Field>

          <Field
            label="Notes"
            htmlFor={`${prefix}-notes`}
            hint="Analyst notes; stored as text and never interpreted."
            className="sm:col-span-2"
          >
            <textarea
              id={`${prefix}-notes`}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={2}
              maxLength={5000}
              className={textareaClassName}
              disabled={busy}
            />
          </Field>
        </div>

        {selectedInvestigation && (
          <p className="font-mono text-3xs text-faint">
            Target: {selectedInvestigation.title}
          </p>
        )}
      </div>
    </Modal>
  );
}
