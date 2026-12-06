import {
  Field,
  fieldErrorClass,
  inputClassName,
  selectClassName,
  textareaClassName,
} from "../../../components/ui/Field";
import type { InvestigationOption } from "../hooks";
import type { EventFormErrorState, EventField } from "../errors";
import type { EventFormValues } from "../form";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  CONFIDENCE_META,
  CONFIDENCE_ORDER,
  EVENT_TYPE_SUGGESTIONS,
  SEVERITY_META,
  SEVERITY_ORDER,
  SOURCE_META,
  SOURCE_ORDER,
} from "../meta";

interface EventFieldsProps {
  idPrefix: string;
  values: EventFormValues;
  errors: EventFormErrorState;
  onChange: (field: EventField, value: string) => void;
  disabled?: boolean;
  investigations: InvestigationOption[];
  investigationsLoading?: boolean;
  investigationsError?: string | null;
  fixedInvestigation?: InvestigationOption | null;
  autoFocusTitle?: boolean;
}

function errorClass(errors: EventFormErrorState, field: EventField): string {
  return fieldErrorClass(Boolean(errors.fields[field]));
}

export function EventFields({
  idPrefix,
  values,
  errors,
  onChange,
  disabled = false,
  investigations,
  investigationsLoading = false,
  investigationsError = null,
  fixedInvestigation = null,
  autoFocusTitle = false,
}: EventFieldsProps) {
  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <p className="label-caps border-b border-line pb-1">Association</p>
        <Field
          label="Investigation"
          htmlFor={`${idPrefix}-investigation`}
          required
          error={errors.fields.investigation_id}
          hint={
            fixedInvestigation
              ? "This event is recorded inside the current case."
              : "The case this record belongs to. It cannot be changed later."
          }
        >
          {fixedInvestigation ? (
            <div className="flex items-center justify-between gap-2 border border-line bg-inset px-2 py-1.5">
              <span className="truncate text-xs text-ink">{fixedInvestigation.title}</span>
              <span className="shrink-0 font-mono text-3xs text-faint">LOCKED</span>
            </div>
          ) : (
            <select
              id={`${idPrefix}-investigation`}
              name="investigation_id"
              value={values.investigation_id}
              disabled={disabled}
              aria-invalid={Boolean(errors.fields.investigation_id)}
              className={`${selectClassName} ${errorClass(errors, "investigation_id")}`}
              onChange={(event) => onChange("investigation_id", event.target.value)}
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
        {!fixedInvestigation && investigationsError && (
          <p className="text-2xs text-danger">{investigationsError}</p>
        )}
        {!fixedInvestigation && !investigationsLoading && investigations.length === 0 && (
          <p className="text-2xs text-faint">
            No open investigations are available. Create an investigation before recording
            events.
          </p>
        )}
      </section>

      <section className="space-y-2">
        <p className="label-caps border-b border-line pb-1">Event record</p>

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
            placeholder="Successful VPN login from unrecognised host"
            aria-invalid={Boolean(errors.fields.title)}
            className={`${inputClassName} ${errorClass(errors, "title")}`}
            onChange={(event) => onChange("title", event.target.value)}
          />
        </Field>

        <Field
          label="Description"
          htmlFor={`${idPrefix}-description`}
          error={errors.fields.description}
          hint="What was observed, in factual terms. Note uncertainty in the confidence field."
          counter={`${values.description.length}/5000`}
        >
          <textarea
            id={`${idPrefix}-description`}
            name="description"
            rows={4}
            value={values.description}
            maxLength={5000}
            disabled={disabled}
            aria-invalid={Boolean(errors.fields.description)}
            className={`${textareaClassName} ${errorClass(errors, "description")}`}
            onChange={(event) => onChange("description", event.target.value)}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category" htmlFor={`${idPrefix}-category`} error={errors.fields.category}>
            <select
              id={`${idPrefix}-category`}
              name="category"
              value={values.category}
              disabled={disabled}
              className={`${selectClassName} ${errorClass(errors, "category")}`}
              onChange={(event) => onChange("category", event.target.value)}
            >
              {CATEGORY_ORDER.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_META[category].label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Event type"
            htmlFor={`${idPrefix}-event-type`}
            required
            error={errors.fields.event_type}
            hint="Free-form classification, for example authentication."
            counter={`${values.event_type.length}/80`}
          >
            <input
              id={`${idPrefix}-event-type`}
              name="event_type"
              type="text"
              list={`${idPrefix}-event-types`}
              value={values.event_type}
              maxLength={80}
              disabled={disabled}
              aria-invalid={Boolean(errors.fields.event_type)}
              className={`${inputClassName} ${errorClass(errors, "event_type")}`}
              onChange={(event) => onChange("event_type", event.target.value)}
            />
            <datalist id={`${idPrefix}-event-types`}>
              {EVENT_TYPE_SUGGESTIONS.map((type) => (
                <option key={type} value={type} />
              ))}
            </datalist>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Occurred at"
            htmlFor={`${idPrefix}-occurred`}
            required
            error={errors.fields.occurred_at}
            hint="Local time; stored as UTC."
          >
            <input
              id={`${idPrefix}-occurred`}
              name="occurred_at"
              type="datetime-local"
              value={values.occurred_at}
              disabled={disabled}
              aria-invalid={Boolean(errors.fields.occurred_at)}
              className={`${inputClassName} ${errorClass(errors, "occurred_at")}`}
              onChange={(event) => onChange("occurred_at", event.target.value)}
            />
          </Field>

          <Field
            label="Severity"
            htmlFor={`${idPrefix}-severity`}
            error={errors.fields.severity}
            hint="Impact of the occurrence."
          >
            <select
              id={`${idPrefix}-severity`}
              name="severity"
              value={values.severity}
              disabled={disabled}
              className={`${selectClassName} ${errorClass(errors, "severity")}`}
              onChange={(event) => onChange("severity", event.target.value)}
            >
              {SEVERITY_ORDER.map((severity) => (
                <option key={severity} value={severity}>
                  {SEVERITY_META[severity].label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Confidence"
            htmlFor={`${idPrefix}-confidence`}
            error={errors.fields.confidence}
            hint={CONFIDENCE_META[values.confidence].description}
          >
            <select
              id={`${idPrefix}-confidence`}
              name="confidence"
              value={values.confidence}
              disabled={disabled}
              className={`${selectClassName} ${errorClass(errors, "confidence")}`}
              onChange={(event) => onChange("confidence", event.target.value)}
            >
              {CONFIDENCE_ORDER.map((confidence) => (
                <option key={confidence} value={confidence}>
                  {CONFIDENCE_META[confidence].label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </section>

      <section className="space-y-2">
        <p className="label-caps border-b border-line pb-1">Source and location</p>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label="Source type"
            htmlFor={`${idPrefix}-source-type`}
            error={errors.fields.source_type}
            hint={SOURCE_META[values.source_type].description}
          >
            <select
              id={`${idPrefix}-source-type`}
              name="source_type"
              value={values.source_type}
              disabled={disabled}
              className={`${selectClassName} ${errorClass(errors, "source_type")}`}
              onChange={(event) => onChange("source_type", event.target.value)}
            >
              {SOURCE_ORDER.map((source) => (
                <option key={source} value={source}>
                  {SOURCE_META[source].label}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label="Source name"
            htmlFor={`${idPrefix}-source-name`}
            error={errors.fields.source_name}
            counter={`${values.source_name.length}/200`}
          >
            <input
              id={`${idPrefix}-source-name`}
              name="source_name"
              type="text"
              value={values.source_name}
              maxLength={200}
              disabled={disabled}
              placeholder="Analyst note, export name, ticket id…"
              aria-invalid={Boolean(errors.fields.source_name)}
              className={`${inputClassName} ${errorClass(errors, "source_name")}`}
              onChange={(event) => onChange("source_name", event.target.value)}
            />
          </Field>

          <Field
            label="Source reference"
            htmlFor={`${idPrefix}-source-reference`}
            error={errors.fields.source_reference}
            hint="Descriptive only; nothing is opened or executed."
            counter={`${values.source_reference.length}/500`}
          >
            <input
              id={`${idPrefix}-source-reference`}
              name="source_reference"
              type="text"
              value={values.source_reference}
              maxLength={500}
              disabled={disabled}
              placeholder="export/2026-12-04/triage.csv#row=18"
              aria-invalid={Boolean(errors.fields.source_reference)}
              className={`${inputClassName} ${errorClass(errors, "source_reference")}`}
              onChange={(event) => onChange("source_reference", event.target.value)}
            />
          </Field>
        </div>

        <Field
          label="Location"
          htmlFor={`${idPrefix}-location`}
          error={errors.fields.location}
          hint="Optional system, site or asset this event relates to."
          counter={`${values.location.length}/300`}
        >
          <input
            id={`${idPrefix}-location`}
            name="location"
            type="text"
            value={values.location}
            maxLength={300}
            disabled={disabled}
            placeholder="WS-042 / border firewall / Site B"
            aria-invalid={Boolean(errors.fields.location)}
            className={`${inputClassName} ${errorClass(errors, "location")}`}
            onChange={(event) => onChange("location", event.target.value)}
          />
        </Field>
      </section>

      <section className="space-y-2">
        <p className="label-caps border-b border-line pb-1">Classification</p>

        <Field
          label="Tags"
          htmlFor={`${idPrefix}-tags`}
          error={errors.fields.tags}
          hint="Comma separated, lower case, up to 20 tags."
        >
          <input
            id={`${idPrefix}-tags`}
            name="tags"
            type="text"
            value={values.tags}
            disabled={disabled}
            placeholder="lateral movement, credentials"
            aria-invalid={Boolean(errors.fields.tags)}
            className={`${inputClassName} ${errorClass(errors, "tags")}`}
            onChange={(event) => onChange("tags", event.target.value)}
          />
        </Field>

        <Field
          label="Structured metadata"
          htmlFor={`${idPrefix}-metadata`}
          error={errors.fields.metadata}
          hint="JSON object. Stored as descriptive data only."
        >
          <textarea
            id={`${idPrefix}-metadata`}
            name="metadata"
            rows={4}
            value={values.metadata}
            disabled={disabled}
            spellCheck={false}
            aria-invalid={Boolean(errors.fields.metadata)}
            className={`${textareaClassName} font-mono ${errorClass(errors, "metadata")}`}
            onChange={(event) => onChange("metadata", event.target.value)}
          />
        </Field>
      </section>
    </div>
  );
}
