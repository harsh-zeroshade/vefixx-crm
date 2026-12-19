// Multipart/form-data parser for Vercel serverless functions (busboy).
// Accepts: multipart/form-data (selfie file + GPS fields), JSON, or urlencoded bodies.
import Busboy from 'busboy';
import { Readable } from 'node:stream';

export async function parseRequest(req) {
  const contentType = String(req.headers?.['content-type'] || '');

  if (contentType.includes('multipart/form-data')) {
    const body = req.body;
    const debug = { bodyType: typeof body, isBuffer: Buffer.isBuffer(body), bodyKeys: body && typeof body === 'object' ? Object.keys(body) : null, hasReq: !!req };
    if (body && typeof body === 'object' && !Buffer.isBuffer(body)) {
      return { fields: body, file: null, fileTooLarge: false, debug };
    }
    // If body is not an object/buffer, parse the stream with busboy.
    return new Promise((resolve, reject) => {
    return new Promise((resolve, reject) => {
      let bb;
      try {
        bb = Busboy({ headers: req.headers, limits: { fileSize: 6 * 1024 * 1024, files: 1, fields: 30 } });
      } catch (err) {
        reject(err);
        return;
      }
      const fields = {};
      let file = null;
      let fileTooLarge = false;
      bb.on('file', (name, stream, info) => {
        const chunks = [];
        stream.on('data', (chunk) => chunks.push(chunk));
        stream.on('limit', () => {
          fileTooLarge = true;
        });
        stream.on('end', () => {
          const buffer = Buffer.concat(chunks);
          if (!file || name === 'selfie') {
            file = { fieldname: name, filename: info.filename, mimeType: info.mimeType, buffer, size: buffer.length };
          }
        });
      });
      bb.on('field', (name, value) => {
        fields[name] = value;
      });
      bb.on('close', () => resolve({ fields, file, fileTooLarge, debug }));
      bb.on('error', (err) => reject(err));
      const source = Buffer.isBuffer(body) ? Readable.from(body) : req;
      source.pipe(bb);
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  return { fields: body && typeof body === 'object' ? body : {}, file: null, fileTooLarge: false, debug: { bodyType: typeof body, isBuffer: Buffer.isBuffer(body) } };
}

export function extractSelfieBuffer(fields, file) {
  if (file && file.buffer && file.buffer.length > 0) return file.buffer;
  const b64 = fields?.selfie_base64 || fields?.selfie;
  if (typeof b64 === 'string' && b64.length > 64) {
    const clean = b64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
    try {
      return Buffer.from(clean, 'base64');
    } catch {
      return null;
    }
  }
  return null;
}
