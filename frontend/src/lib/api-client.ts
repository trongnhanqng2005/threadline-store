import type { ApiEnvelope } from "@/types/api";
import { clearAuthSession, getStoredAccessToken } from "@/lib/auth-session";

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/+$/, "");

export const healthPath = `${apiBaseUrl}/health`;
export const authExpiredEvent = "threadline:auth-expired";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type ApiRequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  authenticated?: boolean;
};

export async function requestApi<T>(path: string, options: ApiRequestOptions = {}) {
  return (await requestApiWithMeta<T>(path, options)).data;
}

export async function requestApiWithMeta<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<{ data: T; meta: Record<string, unknown> }> {
  const { body, authenticated = true, headers: requestHeaders, ...requestOptions } = options;
  const token = authenticated ? getStoredAccessToken() : null;
  const headers = new Headers(requestHeaders);
  headers.set("Accept", "application/json");
  if (body !== undefined && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...requestOptions,
    headers,
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    cache: "no-store",
  });
  const envelope: ApiEnvelope<T> | null = await response.json().catch(() => null);

  if (response.status === 401 && authenticated && token && clearAuthSession(token)) {
    window.dispatchEvent(new CustomEvent(authExpiredEvent, { detail: { token } }));
  }

  if (!response.ok || envelope?.success !== true) {
    throw new ApiError(
      envelope?.success === false
        ? envelope.error.message
        : `API response was unsuccessful (HTTP ${response.status}).`,
      response.status,
      envelope?.success === false ? envelope.error.code : undefined,
      envelope?.success === false ? envelope.error.details : {},
    );
  }

  return { data: envelope.data, meta: envelope.meta };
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
