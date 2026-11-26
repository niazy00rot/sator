export async function apiErrorMessage(
  response: Response,
  fallback: string
): Promise<string> {
  const body = await response.text();

  if (body) {
    try {
      const payload: unknown = JSON.parse(body);
      if (payload && typeof payload === "object") {
        const data = payload as Record<string, unknown>;
        if (typeof data.error === "string") {
          return data.error;
        }
        if (typeof data.message === "string") {
          return data.message;
        }
      }
    } catch {
      // Non-JSON gateway and hosting errors use the status fallback below.
    }
  }

  return `${fallback} (HTTP ${response.status})`;
}
