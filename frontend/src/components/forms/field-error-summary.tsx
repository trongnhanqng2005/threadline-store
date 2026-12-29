import type { ApiError } from "@/lib/api-client";

export type FieldErrors = Record<string, string>;

export function getFieldErrors(error: ApiError, fields: string[]) {
  const details = error.details as { fields?: Record<string, string | string[]> };
  const serverFields = details.fields ?? {};
  const fieldErrors: FieldErrors = {};
  let formError: string | null = null;

  for (const [field, messages] of Object.entries(serverFields)) {
    const message = Array.isArray(messages) ? messages[0] : messages;
    if (fields.includes(field) && message) fieldErrors[field] = message;
    else if (message) formError = formError ?? message;
  }

  return { fieldErrors, formError };
}

export function FieldErrorSummary({
  errors,
  labels,
}: {
  errors: FieldErrors;
  labels: Record<string, string>;
}) {
  const entries = Object.entries(errors);
  if (entries.length < 2) return null;

  return (
    <div
      id="form-error-summary"
      role="alert"
      tabIndex={-1}
      className="border border-destructive bg-background px-4 py-3 text-sm focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2"
    >
      <p className="font-medium">Vui lòng kiểm tra {entries.length} thông tin sau:</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {entries.map(([field, message]) => (
          <li key={field}>
            <a
              href={`#${field}-input`}
              className="underline underline-offset-2"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById(`${field}-input`)?.focus();
              }}
            >
              {labels[field] ?? field}: {message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
