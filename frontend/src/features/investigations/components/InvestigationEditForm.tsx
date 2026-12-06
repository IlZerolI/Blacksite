import { useState } from "react";

import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Spinner } from "../../../components/ui/Spinner";
import {
  investigationsApi,
  type Investigation,
  type InvestigationPriority,
  type InvestigationStatus,
} from "../../../lib/api/investigations";
import { toFormError, type FormErrorState, type InvestigationField } from "../errors";
import { allowedStatusesFor } from "../meta";
import {
  InvestigationFields,
  type InvestigationFormValues,
} from "./InvestigationFields";

interface InvestigationEditFormProps {
  investigation: Investigation;
  onSaved: (investigation: Investigation) => void;
  onCancel: () => void;
}

export function InvestigationEditForm({
  investigation,
  onSaved,
  onCancel,
}: InvestigationEditFormProps) {
  const [values, setValues] = useState<InvestigationFormValues>({
    title: investigation.title,
    description: investigation.description,
    status: investigation.status,
    priority: investigation.priority,
  });
  const [errors, setErrors] = useState<FormErrorState>({ form: null, fields: {} });
  const [saving, setSaving] = useState(false);

  const onChange = (field: InvestigationField, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({
      form: previous.form,
      fields: { ...previous.fields, [field]: undefined },
    }));
  };

  const submit = async () => {
    const title = values.title.trim();
    const fieldErrors: FormErrorState["fields"] = {};

    if (!title) fieldErrors.title = "A title is required.";
    else if (title.length > 200) fieldErrors.title = "Keep the title to 200 characters or fewer.";
    if (values.description.length > 5000) {
      fieldErrors.description = "Keep the description to 5000 characters or fewer.";
    }

    if (Object.keys(fieldErrors).length > 0) {
      setErrors({ form: null, fields: fieldErrors });
      return;
    }

    setSaving(true);
    setErrors({ form: null, fields: {} });

    try {
      const updated = await investigationsApi.update(investigation.id, {
        title,
        description: values.description.trim(),
        status: values.status as InvestigationStatus,
        priority: values.priority as InvestigationPriority,
      });
      onSaved(updated);
    } catch (error) {
      setErrors(toFormError(error));
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      className="space-y-3"
    >
      {errors.form && (
        <Alert tone="error" title="Changes were not saved">
          {errors.form}
        </Alert>
      )}

      <InvestigationFields
        idPrefix="edit-investigation"
        values={values}
        errors={errors}
        onChange={onChange}
        disabled={saving}
        statusOptions={allowedStatusesFor(investigation.status)}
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
