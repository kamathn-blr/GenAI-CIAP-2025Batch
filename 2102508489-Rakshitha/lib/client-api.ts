export async function requestJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(input, init);
  const body = await response.text();
  let data: unknown;

  try {
    data = body ? JSON.parse(body) : undefined;
  } catch {
    data = undefined;
  }

  if (!response.ok) {
    const requestPath = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
    if (response.status === 401 && !requestPath.includes("/api/auth/login") && typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.assign("/login");
    }
    const message =
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      typeof data.error === "string"
        ? data.error
        : `Request failed (${response.status}). Please try again or check your service configuration.`;
    throw new Error(message);
  }

  if (data === undefined) {
    throw new Error("The server returned an invalid response. Please try again.");
  }

  return data as T;
}

export function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
