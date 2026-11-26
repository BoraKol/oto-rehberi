const API_SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

export function GET(): Response {
  return Response.json(
    { ok: true, service: 'otokarne-api', runtime: 'vercel' },
    { status: 200, headers: API_SECURITY_HEADERS },
  );
}
