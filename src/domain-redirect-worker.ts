const CANONICAL_ORIGIN = "https://davidmcqueston.com";

const PERMANENT_REDIRECT_HOSTS = new Set([
  "www.davidmcqueston.com",
  "dmj68.org",
  "www.dmj68.org"
]);

const TEMPORARY_REDIRECT_HOSTS = new Set([
  "mcqueston.com",
  "www.mcqueston.com"
]);

export function redirectResponseFor(request: Request): Response | null {
  const incoming = new URL(request.url);
  const hostname = incoming.hostname.toLowerCase();
  const isPermanent = PERMANENT_REDIRECT_HOSTS.has(hostname);
  const isTemporary = TEMPORARY_REDIRECT_HOSTS.has(hostname);

  if (!isPermanent && !isTemporary) {
    return null;
  }

  const destination = new URL(`${incoming.pathname}${incoming.search}`, CANONICAL_ORIGIN);
  return new Response(null, {
    status: isPermanent ? 301 : 302,
    headers: {
      Location: destination.toString(),
      "Cache-Control": isPermanent ? "public, max-age=3600" : "no-store"
    }
  });
}

export default {
  fetch(request: Request): Response {
    return redirectResponseFor(request) ?? new Response("Not found", { status: 404 });
  }
};
