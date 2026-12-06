import { useEffect, useState } from "react";

import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Modal } from "../../../components/ui/Modal";
import { Spinner } from "../../../components/ui/Spinner";
import { eventsApi, type EventRecord } from "../../../lib/api/events";
import { toEventFormError, type EventField, type EventFormErrorState } from "../errors";
import {
  buildEventPayload,
  emptyEventValues,
  hasEventFormErrors,
  validateEventForm,
  type EventFormValues,
} from "../form";
import type { InvestigationOption } from "../hooks";
import { EventFields } from "./EventFields";

const EMPTY_ERRORS: EventFormErrorState = { form: null, fields: {} };

interface CreateEventDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (event: EventRecord) => void;
  investigations: InvestigationOption[];
  investigationsLoading?: boolean;
  investigationsError?: string | null;
  fixedInvestigation?: InvestigationOption | null;
}

export function CreateEventDialog({
  open,
  onClose,
  onCreated,
  investigations,
  investigationsLoading = false,
  investigationsError = null,
  fixedInvestigation = null,
}: CreateEventDialogProps) {
  const [values, setValues] = useState<EventFormValues>(() =>
    emptyEventValues(fixedInvestigation?.id ?? ""),
  );
  const [errors, setErrors] = useState<EventFormErrorState>(EMPTY_ERRORS);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setValues(emptyEventValues(fixedInvestigation?.id ?? ""));
    setErrors(EMPTY_ERRORS);
    setSubmitting(false);
  }, [open, fixedInvestigation?.id]);

  const close = () => {
    if (submitting) return;
    onClose();
  };

  const onChange = (field: EventField, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({
      form: previous.form,
      fields: { ...previous.fields, [field]: undefined },
    }));
  };

  const submit = async () => {
    const validation = validateEventForm(values);
    if (hasEventFormErrors(validation)) {
      setErrors(validation);
      return;
    }

    setSubmitting(true);
    setErrors(EMPTY_ERRORS);

    try {
      const created = await eventsApi.create(
        values.investigation_id,
        buildEventPayload(values),
      );
      onCreated(created);
      onClose();
    } catch (error) {
      setErrors(toEventFormError(error));
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      busy={submitting}
      size="lg"
      title="Record event"
      description="Document an occurrence inside an investigation. Everything is stored in the local workspace database."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void submit()}
            disabled={submitting}
          >
            {submitting && <Spinner className="text-white/80" />}
            Record event
          </Button>
        </>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
        className="space-y-3"
      >
        {errors.form && (
          <Alert tone="error" title="Event could not be recorded">
            {errors.form}
          </Alert>
        )}

        <EventFields
          idPrefix="create-event"
          values={values}
          errors={errors}
          onChange={onChange}
          disabled={submitting}
          investigations={investigations}
          investigationsLoading={investigationsLoading}
          investigationsError={investigationsError}
          fixedInvestigation={fixedInvestigation}
          autoFocusTitle
        />

        <button type="submit" className="hidden" tabIndex={-1} aria-hidden="true">
          Submit
        </button>
      </form>
    </Modal>
  );
}
