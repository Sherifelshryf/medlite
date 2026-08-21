/**
 * The app is served under a basePath. Next's <Link> and redirect() apply it
 * automatically, but a plain <a href> or an <img src> does not — those are the
 * ones that 404 in production and work in development, so the prefix lives
 * here rather than being retyped.
 */
export const BASE_PATH = '/app';

/** URL of a stored patient document, for <img src> and download links. */
export const documentUrl = (patientId: string, documentId: string): string =>
  `${BASE_PATH}/documents/${patientId}/${documentId}`;
