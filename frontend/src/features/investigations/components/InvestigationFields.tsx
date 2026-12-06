import { Field, fieldErrorClass, inputClassName, selectClassName, textareaClassName } from "../../../components/ui/Field";
import type {
  InvestigationPriority,
  InvestigationStatus,
} from "../../../lib/api/investigations";
import {
  PRIORITY_META,
  PRIORITY_ORDER,
  STATUS_META,
  STATUS_ORDER,
} from "../meta";
import type { FormErrorState, InvestigationField } from "../errors";

export interface InvestigationFormValues {
  title: string;
  description: string;
  status: InvestigationStatus;
  priority: InvestigationPriority;
}

interface InvestigationFieldsProps {
  values: InvestigationFormValues;
  errors: FormErrorState;
  onChange: (field: InvestigationField, value: string) => void;
  disabled?: boolean;
  statusOptions?: InvestigationStatus[];
  idPrefix: string;
  autoFocusTitle?: boolean;
}

export function InvestigationFields({
  values,
  errors,
  onChange,
  disabled = false,
  statusOptions = STATUS_ORDER,
  idPrefix,
  autoFocusTitle = false,
}: InvestigationFieldsProps) {
  return (
    <div className="space-y-3">
      <Field
        label="Title"
        htmlFor={`${idPrefix}-title`}
        required
        error={errors.fields.title}
        counter={`${values.title.length}/200`}
      >
        <input
          id={`${idPrefix}-title`}
          name="title"
          type="text"
          autoFocus={autoFocusTitle}
          value={values.title}
          maxLength={200}
          disabled={disabled}
          placeholder="Operation Nightfall"
          aria-invalid={Boolean(errors.fields.title)}
          className={`${inputClassName} ${fieldErrorClass(Boolean(errors.fields.title))}`}
          onChange={(event) => onChange("title", event.target.value)}
        />
      </Field>

      <Field
        label="Description"
        htmlFor={`${idPrefix}-description`}
        error={errors.fields.description}
        hint="Scope, objectives and context for this case."
        counter={`${values.description.length}/5000`}
      >
        <textarea
          id={`${idPrefix}-description`}
          name="description"
          rows={6}
          value={values.description}
          maxLength={5000}
          disabled={disabled}
          aria-invalid={Boolean(errors.fields.description)}
          className={`${textareaClassName} ${fieldErrorClass(Boolean(errors.fields.description))}`}
          onChange={(event) => onChange("description", event.target.value)}
        />
      </Field>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="Status"
          htmlFor={`${idPrefix}-status`}
          error={errors.fields.status}
          hint={STATUS_META[values.status].description}
        >
          <select
            id={`${idPrefix}-status`}
            name="status"
            value={values.status}
            disabled={disabled}
            aria-invalid={Boolean(errors.fields.status)}
            className={`${selectClassName} ${fieldErrorClass(Boolean(errors.fields.status))}`}
            onChange={(event) => onChange("status", event.target.value)}
          >
            {statusOptions.map((status) => (
              <option key={status} value={status}>
                {STATUS_META[status].label}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Priority"
          htmlFor={`${idPrefix}-priority`}
          error={errors.fields.priority}
        >
          <select
            id={`${idPrefix}-priority`}
            name="priority"
            value={values.priority}
            disabled={disabled}
            aria-invalid={Boolean(errors.fields.priority)}
            className={`${selectClassName} ${fieldErrorClass(Boolean(errors.fields.priority))}`}
            onChange={(event) => onChange("priority", event.target.value)}
          >
            {PRIORITY_ORDER.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_META[priority].label}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </div>
  );
}
