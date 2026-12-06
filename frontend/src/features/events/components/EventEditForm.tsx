import { useState } from "react";

import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Spinner } from "../../../components/ui/Spinner";
import { eventsApi, type EventRecord } from "../../../lib/api/events";
import { toEventFormError, type EventField, type EventFormErrorState } from "../errors";
import {
  buildEventPayload,
  eventValuesFrom,
  hasEventFormErrors,
  validateEventForm,
  type EventFormValues,
} from "../form";
import type { InvestigationOption } from "../hooks";
import { EventFields } from "./EventFields";

interface EventEditFormProps {
  event: EventRecord;
  onSaved: (event: EventRecord) => void;
  onCancel: () => void;
}

export function EventEditForm({ event, onSaved, onCancel }: EventEditFormProps) {
  const [values, setValues] = useState<EventFormValues>(() => eventValuesFrom(event));
  const [errors, setErrors] = useState<EventFormErrorState>({ form: null, fields: {} });
  const [saving, setSaving] = useState(false);

  // The investigation of an existing event is immutable, so it is shown locked.
  const fixedInvestigation: InvestigationOption = {
    id: event.investigation_id,
    title: event.investigation.title,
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

    setSaving(true);
    setErrors({ form: null, fields: {} });

    try {
      const updated = await eventsApi.update(event.id, buildEventPayload(values));
      onSaved(updated);
    } catch (error) {
      // Unsaved input is intentionally preserved for correction.
      setErrors(toEventFormError(error));
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(formEvent) => {
        formEvent.preventDefault();
        void submit();
      }}
      className="space-y-3"
    >
      {errors.form && (
        <Alert tone="error" title="Changes were not saved">
          {errors.form}
        </Alert>
      )}

      <EventFields
        idPrefix="edit-event"
        values={values}
        errors={errors}
        onChange={onChange}
        disabled={saving}
        investigations={[fixedInvestigation]}
        fixedInvestigation={fixedInvestigation}
        autoFocusTitle
      />

      <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" type="submit" disabled={saving}>
          {saving && <Spinner className="text-white/80" />}
          Save changes
        </Button>
      </div>
    </form>
  );
}
