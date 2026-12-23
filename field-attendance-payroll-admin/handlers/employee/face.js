// Employee face enrollment (mobile app). One reference face per employee.
// GET  /api/employee/face  -> enrollment status
// POST /api/employee/face  -> enroll face from a live selfie (selfie_base64 or multipart "selfie")
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { parseRequest, extractSelfieBuffer } from '../../lib/api/multipart.js';
import { extractFaceDescriptor, hasFaceEnrolled } from '../../lib/api/face.js';
import { uploadFacePhoto } from '../../lib/api/watermark.js';
import { checkRateLimit, rateLimitResponse } from '../../lib/api/rateLimit.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'POST') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;

    if (req.method === 'GET') {
      return res.status(200).json({
        enrolled: hasFaceEnrolled(user),
        enrolled_at: user.face_enrolled_at ?? null,
        face_photo_url: user.face_photo_url ?? null,
      });
    }

    const limit = checkRateLimit(`face-enroll:${user.id}`, { windowMs: 60_000, max: 10 });
    if (!limit.allowed) return rateLimitResponse(res, limit.retryAfter, 'Too many face check attempts. Wait a minute and try again.');

    if (hasFaceEnrolled(user)) {
      return sendError(res, 409, 'FACE_ALREADY_ENROLLED', {
        message: 'Face verification is already set up. Ask your admin to reset it before enrolling again.',
      });
    }

    const { fields, file, fileTooLarge } = await parseRequest(req);
    if (fileTooLarge) return sendError(res, 413, 'SELFIE_TOO_LARGE', { message: 'Selfie must be smaller than 6 MB' });

    const selfieBuffer = extractSelfieBuffer(fields, file);
    if (!selfieBuffer || selfieBuffer.length < 100) {
      return sendError(res, 400, 'SELFIE_REQUIRED', { message: 'A selfie image is required to verify your face' });
    }

    const extracted = await extractFaceDescriptor(selfieBuffer);
    if (!extracted.ok) return sendError(res, extracted.status, extracted.code, { message: extracted.message });

    let facePhotoUrl = null;
    try {
      facePhotoUrl = await uploadFacePhoto(selfieBuffer, { userId: user.id });
    } catch (uploadErr) {
      console.warn('[employee/face] reference photo upload failed:', uploadErr.message);
    }

    const now = new Date().toISOString();
    const { data: updated, error } = await supabase
      .from('users')
      .update({
        face_descriptor: extracted.descriptor,
        face_photo_url: facePhotoUrl,
        face_enrolled_at: now,
      })
      .eq('id', user.id)
      .eq('role', 'EMPLOYEE')
      .is('face_descriptor', null)
      .select('id, face_enrolled_at, face_photo_url')
      .maybeSingle();
    if (error) throw error;
    if (!updated) {
      return sendError(res, 409, 'FACE_ALREADY_ENROLLED', {
        message: 'Face verification is already set up. Ask your admin to reset it before enrolling again.',
      });
    }

    return res.status(201).json({
      enrolled: true,
      enrolled_at: updated.face_enrolled_at,
      face_photo_url: updated.face_photo_url,
      face_quality: extracted.score,
    });
  } catch (err) {
    console.error('[employee/face] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
