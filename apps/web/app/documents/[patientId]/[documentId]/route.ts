import { NextResponse } from 'next/server';
import { readAccessToken } from '@/lib/session';

const BASE = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000/v1';

/**
 * Streams a stored document through this server.
 *
 * The browser never holds an API token and the file is never reachable by a
 * public URL: the request is authorised by the session cookie, and the API
 * re-checks that the document belongs to the caller's provider.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ patientId: string; documentId: string }> },
) {
  const { patientId, documentId } = await params;
  const token = await readAccessToken();
  if (!token) return new NextResponse('Unauthorised', { status: 401 });

  const upstream = await fetch(
    `${BASE}/patients/${patientId}/documents/${documentId}/content`,
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
  );

  if (!upstream.ok || !upstream.body) {
    return new NextResponse('Not found', { status: upstream.status === 401 ? 401 : 404 });
  }

  return new NextResponse(upstream.body, {
    headers: {
      'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  });
}
