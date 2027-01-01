import type { ApiEnvelope, ApiErrorEnvelope } from "./types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type ApiClientOptions = {
  baseUrl: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  onUnauthorized?: (requestToken: string) => void | Promise<void>;
  fetchImpl?: typeof fetch;
};

export type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  authenticated?: boolean;
  signal?: AbortSignal;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  return isRecord(value)
    && value.success === false
    && isRecord(value.error)
    && typeof value.error.code === "string"
    && typeof value.error.message === "string";
}

export function createApiClient({ baseUrl, getAccessToken, onUnauthorized, fetchImpl = fetch }: ApiClientOptions) {
  const base = new URL(baseUrl);
  if ((base.protocol !== "https:" && base.protocol !== "http:") || base.username || base.password || base.search || base.hash) {
    throw new Error("API base URL must be an absolute HTTP or HTTPS URL without credentials.");
  }
  if (!base.pathname.replace(/\/$/, "").endsWith("/api/v1")) {
    throw new Error("API base URL must include the /api/v1 path.");
  }
  if (process.env.NODE_ENV === "production" && base.protocol !== "https:") {
    throw new Error("API base URL must use HTTPS in production.");
  }
  const normalizedBaseUrl = base.toString().replace(/\/$/, "");

  async function execute<T>(path: string, options: RequestOptions = {}): Promise<ApiEnvelope<T>> {
    if (!path.startsWith("/") || path.startsWith("//")) throw new Error("API path must be a root-relative path.");
    const url = new URL(path.slice(1), `${normalizedBaseUrl}/`);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname.replace(/\/$/, "") + "/")) {
      throw new Error("API path must remain under the configured API base URL.");
    }

    const headers = new Headers({ Accept: "application/json" });
    let body: string | undefined;
    if (options.body !== undefined) {
      headers.set("Content-Type", "application/json; charset=utf-8");
      body = JSON.stringify(options.body);
    }
    let requestToken: string | null = null;
    if (options.authenticated !== false && getAccessToken) {
      const token = await getAccessToken();
      if (token) {
        requestToken = token;
        headers.set("Authorization", `Bearer ${token}`);
      }
    }

    const response = await fetchImpl(url.toString(), {
      method: options.method ?? "GET",
      headers,
      ...(body !== undefined ? { body } : {}),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if (response.status === 401 && requestToken && onUnauthorized) {
      await onUnauthorized(requestToken);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ApiError("Máy chủ trả về phản hồi không hợp lệ.", response.status, "INVALID_RESPONSE");
    }

    if (!response.ok || isErrorEnvelope(payload)) {
      if (isErrorEnvelope(payload)) {
        if (response.status === 403 && payload.error.code === "ACCOUNT_LOCKED" && requestToken && onUnauthorized) {
          await onUnauthorized(requestToken);
        }
        throw new ApiError(payload.error.message, response.status, payload.error.code, payload.error.details);
      }
      throw new ApiError("Không thể hoàn tất yêu cầu.", response.status, "HTTP_ERROR");
    }
    if (!isRecord(payload) || payload.success !== true || !("data" in payload)) {
      throw new ApiError("Máy chủ trả về phản hồi không hợp lệ.", response.status, "INVALID_RESPONSE");
    }
    return payload as ApiEnvelope<T>;
  }

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    return (await execute<T>(path, options)).data;
  }

  async function requestWithMeta<T>(path: string, options: RequestOptions = {}): Promise<{ data: T; meta: Record<string, unknown> }> {
    const envelope = await execute<T>(path, options);
    return { data: envelope.data, meta: envelope.meta };
  }

  return { request, requestWithMeta };
}
