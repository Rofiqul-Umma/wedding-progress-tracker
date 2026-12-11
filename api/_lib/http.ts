/** Minimal Node-style request/response shape for Vercel Node runtime compatibility. */
export interface VercelNodeReq {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelNodeRes {
  status(code: number): VercelNodeRes;
  setHeader(name: string, value: string): void;
  send(body: string): void;
}

/** Adapt a standard Web `Request => Promise<Response>` handler to both Web and Node Vercel runtimes. */
export function createDualHandler(webHandler: (req: Request) => Promise<Response>) {
  return async function handler(
    reqOrWeb: Request | VercelNodeReq,
    maybeRes?: VercelNodeRes,
  ): Promise<Response | void> {
    if (typeof Request !== 'undefined' && reqOrWeb instanceof Request && !maybeRes) {
      return webHandler(reqOrWeb);
    }
    const nodeReq = reqOrWeb as VercelNodeReq;
    const headers = new Headers();
    for (const [k, v] of Object.entries(nodeReq.headers ?? {})) {
      if (typeof v === 'string') headers.set(k, v);
      else if (Array.isArray(v)) headers.set(k, v.join(', '));
    }
    const method = nodeReq.method ?? 'GET';
    const hasBody = method !== 'GET' && method !== 'HEAD' && nodeReq.body != null;
    const bodyStr =
      typeof nodeReq.body === 'string'
        ? nodeReq.body
        : hasBody
          ? JSON.stringify(nodeReq.body)
          : undefined;

    const webReq = new Request(`https://localhost${nodeReq.url ?? '/'}`, {
      method,
      headers,
      body: bodyStr,
    });

    const webRes = await webHandler(webReq);
    if (maybeRes && typeof maybeRes.status === 'function') {
      webRes.headers.forEach((value, key) => maybeRes.setHeader(key, value));
      const text = await webRes.text();
      maybeRes.status(webRes.status).send(text);
      return;
    }
    return webRes;
  };
}
