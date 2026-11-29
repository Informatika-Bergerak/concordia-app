// Bentuk hasil dan pembantu bersama untuk server action Marketplace. Bukan berkas "use server"
// agar boleh mengekspor nilai non-async.

export type ActionResult<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const NOT_FOUND = "Tawaran tidak ditemukan";
export const INVALID_REQUEST = "Permintaan tidak valid";

export function collectFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return fieldErrors;
}

export const errorCode = (error: unknown) => (error as { code?: string }).code;
