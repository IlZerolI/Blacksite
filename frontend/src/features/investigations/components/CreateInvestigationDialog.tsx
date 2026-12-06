import { useState } from "react";

import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { Modal } from "../../../components/ui/Modal";
import { Spinner } from "../../../components/ui/Spinner";
import {
  investigationsApi,
  type Investigation,
} from "../../../lib/api/investigations";
import { toFormError, type FormErrorState, type InvestigationField } from "../errors";
import {
  InvestigationFields,
  type InvestigationFormValues,
} from "./InvestigationFields";

const EMPTY_VALUES: InvestigationFormValues = {
  title: "",
  description: "",
  status: "open",
  priority: "medium",
};

const EMPTY_ERRORS: FormErrorState = { form: null, fields: {} };

interface CreateInvestigationDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (investigation: Investigation) => void;
}

export function CreateInvestigationDialog({
  open,
  onClose,
  onCreated,
}: CreateInvestigationDialogProps) {
  const [values, setValues] = useState<InvestigationFormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<FormErrorState>(EMPTY_ERRORS);
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setValues(EMPTY_VALUES);
    setErrors(EMPTY_ERRORS);
    setSubmitting(false);
  };

  const close = () => {
    if (submitting) return;
    reset();
    onClose();
  };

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

    setSubmitting(true);
    setErrors(EMPTY_ERRORS);

    try {
      const created = await investigationsApi.create({
        title,
        description: values.description.trim(),
        status: values.status,
        priority: values.priority,
      });
      onCreated(created);
      reset();
      onClose();
    } catch (error) {
      setErrors(toFormError(error));
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      busy={submitting}
      title="New investigation"
      description="Register a case workspace. Events, evidence and reports can be attached in later phases."
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={close} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={() => void submit()} disabled={submitting}>
            {submitting && <Spinner className="text-white/80" />}
            Create investigation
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
          <Alert tone="error" title="Investigation could not be created">
            {errors.form}
          </Alert>
        )}

        <InvestigationFields
          idPrefix="create-investigation"
          values={values}
          errors={errors}
          onChange={onChange}
          disabled={submitting}
          autoFocusTitle
        />

        <button type="submit" className="hidden" tabIndex={-1} aria-hidden="true">
          Submit
        </button>
      </form>
    </Modal>
  );
}
