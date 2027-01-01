// Pass a trusted publisher URL from the host application, never from a peer.
export function createRouter(origin) {
  const url = new URL(origin)
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new TypeError("Expected a secure proxy origin")
  }
  const baseURL = url.origin + "/api/v1"

  async function request(path, body, signal) {
    const response = await fetch(baseURL + path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit", redirect: "error", signal
    })
    if (!response.ok) {
      const payload = await response.json().catch(() => null)
      const error = payload?.error
      throw Object.assign(new Error(error?.message ?? "Router request failed"), {
        status: response.status, code: error?.code, retryAfter: response.headers.get("Retry-After")
      })
    }
    return response.json()
  }

  return Object.freeze({
    baseURL,
    health: ({ signal } = {}) => request("/health", undefined, signal),
    chat: (body, { signal } = {}) => request("/chat/completions", { ...body, stream: false }, signal),
    vision: ({ prompt, images = [], schema }, { signal } = {}) =>
      request("/vision", { prompt, images, schema }, signal)
  })
}
