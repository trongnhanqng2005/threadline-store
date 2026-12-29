import { requestApi } from "@/lib/api-client";
import type { AuthResponse, CurrentUser } from "@/types/api";

export type RegisterInput = {
  full_name: string;
  email: string;
  phone?: string | null;
  password: string;
};

export type LoginInput = {
  email: string;
  password: string;
  remember_me: boolean;
};

export function register(input: RegisterInput) {
  return requestApi<AuthResponse>("/auth/register", {
    method: "POST",
    body: input,
    authenticated: false,
  });
}

export function login(input: LoginInput) {
  return requestApi<AuthResponse>("/auth/login", {
    method: "POST",
    body: input,
    authenticated: false,
  });
}

export function getCurrentUser(signal?: AbortSignal) {
  return requestApi<CurrentUser>("/me", { signal });
}

export function updateCurrentUser(input: Partial<Pick<CurrentUser, "full_name" | "email" | "phone">>) {
  return requestApi<Partial<CurrentUser> & Pick<CurrentUser, "id">>("/me", {
    method: "PATCH",
    body: input,
  });
}

export function logout() {
  return requestApi<{ logged_out: true }>("/auth/logout", {
    method: "POST",
    body: {},
  });
}
