const configuredApiBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
const configuredStorefrontOrigin = process.env.EXPO_PUBLIC_STOREFRONT_ORIGIN?.trim();

export function getApiBaseUrl(): string {
  if (!configuredApiBaseUrl) {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must be set to the API base URL, including /api/v1.");
  }

  let url: URL;
  try {
    url = new URL(configuredApiBaseUrl);
  } catch {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must be an absolute HTTP or HTTPS URL.");
  }

  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.search || url.hash) {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must be an absolute HTTP or HTTPS URL without credentials.");
  }
  if (!url.pathname.replace(/\/$/, "").endsWith("/api/v1")) {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must include the /api/v1 path.");
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("EXPO_PUBLIC_API_BASE_URL must use HTTPS in production.");
  }

  return url.toString().replace(/\/$/, "");
}

export function resolveMediaUrl(imageUrl: string, apiBaseUrl = getApiBaseUrl(), storefrontOrigin = configuredStorefrontOrigin): string {
  const base = new URL(apiBaseUrl);
  if (base.protocol !== "https:" && base.protocol !== "http:") {
    throw new Error("The API base URL must use HTTP or HTTPS.");
  }

  const origin = imageUrl.startsWith("/images/") && storefrontOrigin ? new URL(storefrontOrigin).origin : base.origin;
  const media = new URL(imageUrl, `${origin}/`);
  if ((media.protocol !== "https:" && media.protocol !== "http:") || media.username || media.password
    || (process.env.NODE_ENV === "production" && media.protocol !== "https:")) {
    throw new Error("Media URL must use a supported scheme and must not contain credentials.");
  }

  return media.toString();
}
