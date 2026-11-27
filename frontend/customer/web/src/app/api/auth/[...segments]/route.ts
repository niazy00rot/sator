type RouteContext = {
  params: Promise<{ segments: string[] }>;
};

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
const allowedEndpoints: Record<string, string> = {
  login: "POST",
  register: "POST",
  me: "GET",
  refresh: "POST",
};

async function proxyAuthRequest(
  request: Request,
  context: RouteContext
): Promise<Response> {
  const { segments } = await context.params;
  const endpoint = segments.join("/");
  const expectedMethod = allowedEndpoints[endpoint];

  if (!expectedMethod) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  if (request.method !== expectedMethod) {
    return Response.json(
      { error: "Method not allowed" },
      { status: 405, headers: { Allow: expectedMethod } }
    );
  }

  if (!apiBaseUrl) {
    console.error("NEXT_PUBLIC_API_URL is not configured");
    return Response.json(
      { error: "Authentication service is not configured" },
      { status: 500 }
    );
  }

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("content-type", contentType);
  }

  const cookieName = endpoint === "refresh" ? "refresh_token" : "access_token";
  if (endpoint === "me" || endpoint === "refresh") {
    const cookie = request.headers.get("cookie");
    if (cookie) {
      const authCookie = cookie
        .split(";")
        .map((value) => value.trim())
        .find((value) => value.startsWith(`${cookieName}=`));
      if (authCookie) {
        headers.set("cookie", authCookie);
      }
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${apiBaseUrl}/api/auth/${endpoint}`, {
      method: request.method,
      headers,
      body: request.method === "POST" ? await request.text() : undefined,
      cache: "no-store",
    });
  } catch (error) {
    console.error("Authentication API request failed", error);
    return Response.json(
      { error: "Authentication service is unavailable" },
      { status: 502 }
    );
  }

  const responseHeaders = new Headers({
    "cache-control": "no-store",
  });
  const responseContentType = upstream.headers.get("content-type");
  if (responseContentType) {
    responseHeaders.set("content-type", responseContentType);
  }

  const headerWithCookies = upstream.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const upstreamCookies = headerWithCookies.getSetCookie?.() ??
    (upstream.headers.get("set-cookie") ? [upstream.headers.get("set-cookie")!] : []);

  for (const cookie of upstreamCookies) {
    responseHeaders.append("set-cookie", cookie);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const GET = proxyAuthRequest;
export const POST = proxyAuthRequest;
