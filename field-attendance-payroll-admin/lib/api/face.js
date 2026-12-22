// Server-side face verification using a local face recognition model.
// No external API or paid account is needed: TensorFlow.js (CPU) + face-api
// compare every punch selfie with the employee's enrolled reference face.
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { round } from './geo.js';

const require = createRequire(import.meta.url);

/** Euclidean distance between 128-d face descriptors. Same person is usually < 0.45. */
export const FACE_MATCH_THRESHOLD = 0.4;
const FACE_INPUT_WIDTH = 480;
const MIN_DETECTION_SCORE = 0.45;
const DESCRIPTOR_LENGTH = 128;

function resolveModelPath() {
  const candidates = [
    path.join(process.cwd(), 'node_modules', '@vladmandic', 'face-api', 'model'),
    path.join(process.cwd(), 'field-attendance-payroll-admin', 'node_modules', '@vladmandic', 'face-api', 'model'),
    path.join(path.dirname(require.resolve('@vladmandic/face-api/dist/face-api.node.js')), '..', 'model'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'face_recognition_model-weights_manifest.json'))) return dir;
  }
  throw new Error(`Face model files not found. Checked: ${candidates.join(', ')}`);
}

let enginePromise = null;

async function getEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const faceapi = require('@vladmandic/face-api/dist/face-api.node.js');
      const sharpMod = await import('sharp');
      const sharp = sharpMod.default ?? sharpMod;
      const modelPath = resolveModelPath();
      await faceapi.tf.setBackend('cpu');
      await faceapi.tf.ready();
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromDisk(modelPath),
        faceapi.nets.faceLandmark68Net.loadFromDisk(modelPath),
        faceapi.nets.faceRecognitionNet.loadFromDisk(modelPath),
      ]);
      return { faceapi, sharp };
    })().catch((err) => {
      enginePromise = null;
      throw err;
    });
  }
  return enginePromise;
}

/**
 * Finds the face in a selfie and returns its 128-number descriptor.
 * Returns { ok: true, descriptor, score } or { ok: false, code, status, message }.
 */
export async function extractFaceDescriptor(imageBuffer) {
  if (!imageBuffer || imageBuffer.length < 100) {
    return { ok: false, code: 'SELFIE_REQUIRED', status: 400, message: 'A selfie image is required' };
  }
  try {
    const { faceapi, sharp } = await getEngine();
    const { data, info } = await sharp(imageBuffer)
      .rotate()
      .resize({ width: FACE_INPUT_WIDTH, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .toColourspace('srgb')
      .raw()
      .toBuffer({ resolveWithObject: true });

    const tensor = faceapi.tf.tensor3d(new Uint8Array(data), [info.height, info.width, 3], 'int32');
    let res = null;
    try {
      res = await faceapi
        .detectSingleFace(tensor, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: MIN_DETECTION_SCORE }))
        .withFaceLandmarks()
        .withFaceDescriptor();
    } finally {
      tensor.dispose();
    }

    const score = Number(res?.detection?.score ?? 0);
    if (!res?.descriptor || score < MIN_DETECTION_SCORE || res.descriptor.length !== DESCRIPTOR_LENGTH) {
      return {
        ok: false,
        code: 'FACE_NOT_DETECTED',
        status: 400,
        message: 'No clear face was detected. Look straight at the camera in good light and try again.',
      };
    }

    const descriptor = Array.from(res.descriptor).map((v) => Number(Number(v).toFixed(6)));
    return { ok: true, descriptor, score: round(score, 3) };
  } catch (err) {
    console.error('[face] extraction failed:', err);
    return {
      ok: false,
      code: 'FACE_CHECK_FAILED',
      status: 500,
      message: 'The server could not check the face. Try again in a moment.',
    };
  }
}

export function faceDistance(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== DESCRIPTOR_LENGTH || b.length !== DESCRIPTOR_LENGTH) return NaN;
  let sum = 0;
  for (let i = 0; i < DESCRIPTOR_LENGTH; i += 1) {
    const diff = Number(a[i]) - Number(b[i]);
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function hasFaceEnrolled(user) {
  return Array.isArray(user?.face_descriptor) && user.face_descriptor.length === DESCRIPTOR_LENGTH;
}

/**
 * Compares a punch selfie with the employee's enrolled reference face.
 * Returns { ok: true, distance, score } or { ok: false, status, body }.
 */
export async function verifyFaceSelfie(selfieBuffer, user) {
  if (!hasFaceEnrolled(user)) {
    return {
      ok: false,
      status: 403,
      body: {
        error: 'FACE_NOT_ENROLLED',
        message: 'Face verification is not set up for this account. Complete face setup in the app first.',
      },
    };
  }
  const extracted = await extractFaceDescriptor(selfieBuffer);
  if (!extracted.ok) {
    return {
      ok: false,
      status: extracted.status,
      body: { error: extracted.code, message: extracted.message },
    };
  }
  const distance = faceDistance(user.face_descriptor, extracted.descriptor);
  if (!Number.isFinite(distance) || distance > FACE_MATCH_THRESHOLD) {
    return {
      ok: false,
      status: 403,
      body: {
        error: 'FACE_MISMATCH',
        message: 'This selfie does not match the face registered for this employee. Only the registered employee can punch.',
        face_match_distance: Number.isFinite(distance) ? round(distance, 3) : null,
        threshold: FACE_MATCH_THRESHOLD,
      },
    };
  }
  return { ok: true, distance: round(distance, 3), score: extracted.score };
}
