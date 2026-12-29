// Reads the raw request body bytes for HMAC webhook signature checks.
// Vercel may pre-parse JSON into req.body; in that case we serialise it back
// with JSON.stringify (compact, same form the gateway sends).
export async function readRawBody(req) {
  const body = req.body;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') return Buffer.from(body, 'utf8');
  if (body && typeof body === 'object') {
    if (typeof req.rawBody === 'string') return Buffer.from(req.rawBody, 'utf8');
    if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
    return Buffer.from(JSON.stringify(body), 'utf8');
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

export function parseJsonBuffer(buffer) {
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    return null;
  }
}
