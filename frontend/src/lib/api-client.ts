import type { ApiEnvelope } from "@/types/api";

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

export const healthPath = `${apiBaseUrl}/health`;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function readApi<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal,
  });

  const envelope: ApiEnvelope<T> | null = await response.json().catch(() => null);
  if (!response.ok || envelope?.success !== true) {
    throw new ApiError(
      envelope?.success === false
        ? envelope.error?.message
        : `API response was unsuccessful (HTTP ${response.status}).`,
      response.status,
      envelope?.success === false ? envelope.error.code : undefined,
    );
  }

  return envelope.data;
}

export async function checkApiHealth(signal: AbortSignal) {
  const data = await readApi<{ status?: unknown } | null>(healthPath, signal);
  if (data?.status !== "ok") {
    throw new Error("Unexpected API health response.");
  }
  return data;
}
