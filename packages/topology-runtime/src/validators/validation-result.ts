export type ValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly errors: readonly string[] };

export function ok(): ValidationResult {
  return { ok: true };
}

export function fail(errors: string[]): ValidationResult {
  if (errors.length === 0) return { ok: true };
  return { ok: false, errors };
}
