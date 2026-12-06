import type { ReactNode } from "react";

import { Button } from "./Button";
import { Modal } from "./Modal";
import { Spinner } from "./Spinner";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      busy={busy}
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "primary" : "secondary"}
            size="sm"
            onClick={onConfirm}
            disabled={busy}
            className={destructive ? "border-danger/70 bg-danger text-white hover:bg-danger/90" : ""}
          >
            {busy && <Spinner className="text-white/80" />}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-2 text-xs leading-relaxed text-muted">
        {message}
        {error && (
          <p role="alert" className="border border-danger/40 bg-danger/10 px-2 py-1.5 text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
