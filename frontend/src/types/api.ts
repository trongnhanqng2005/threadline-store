export type ApiEnvelope<T> =
  | { success: true; data: T; error: null; meta: Record<string, unknown> }
  | {
      success: false;
      data: null;
      error: { code: string; message: string; details: Record<string, unknown> };
      meta: Record<string, unknown>;
    };
