import type { ApiError } from './apiClient';

export interface ErrorPresentation {
  title: string;
  /** Exact text returned by the backend, shown verbatim. */
  backendText: string | null;
  /** Plain-language guidance derived from the rejection code. */
  hint: string;
  code: string | null;
}

const CODE_HINTS: Record<string, string> = {
  OUT_OF_GEOFENCE:
    'Your device is outside the allowed site radius. Move closer to the site and try again.',
  MOCK_LOCATION_DETECTED:
    'A fake GPS / mock location provider is active. Turn off mock location apps and retry.',
  LOW_GPS_ACCURACY:
    'Your GPS reading is too coarse. Step outdoors and wait for a stronger signal.',
  GPS_ACCURACY_TOO_LOW:
    'Your GPS reading is too coarse. Step outdoors and wait for a stronger signal.',
  ALREADY_PUNCHED_IN: 'You already have an active shift. Punch out before starting a new one.',
  NOT_PUNCHED_IN: 'There is no active shift to close.',
  SELFIE_REQUIRED: 'A live selfie is mandatory for every punch.',
  INVALID_CREDENTIALS: 'The employee ID / email or password is incorrect.',
  TOKEN_EXPIRED: 'Your session expired. Please sign in again.',
  UNAUTHORIZED: 'Your session is no longer valid. Please sign in again.',
  EMAIL_NOT_VERIFIED: 'Verify your email to continue. Enter the 6-digit code we sent to your email.',
  INVALID_VERIFICATION_CODE: 'The code is incorrect. Check the mail and try again.',
  VERIFICATION_EXPIRED: 'This code has expired. Request a new code.',
  VERIFICATION_NOT_FOUND: 'No code is active for this email. Request a new code.',
  TOO_MANY_ATTEMPTS: 'Too many wrong attempts. Request a new code.',
  ALREADY_VERIFIED: 'This email is already verified. Please sign in.',
  FACE_NOT_ENROLLED: 'Face verification is not set up yet. Complete face setup with your selfie first.',
  FACE_ALREADY_ENROLLED: 'Face verification is already set up. Ask your admin to reset it before enrolling again.',
  FACE_NOT_DETECTED: 'No clear face was found. Look straight at the camera in good light and try again.',
  FACE_MISMATCH: 'This selfie does not match your verified face. Only the registered employee can punch.',
  FACE_CHECK_FAILED: 'The server could not check your face. Try again in a moment.',
};

export function presentError(error: ApiError): ErrorPresentation {
  const code = error.code?.toUpperCase() ?? null;
  const backendText = error.backendMessage ?? error.message ?? null;

  let title = 'Request rejected';
  let hint = 'The server refused this request.';

  if (error.kind === 'network') {
    title = 'No connection';
    hint = 'We could not reach the server. Check your mobile data or Wi-Fi, then retry.';
  } else if (error.kind === 'timeout') {
    title = 'Server took too long';
    hint = 'The network is slow right now. Your punch was not lost — tap retry.';
  } else if (error.kind === 'server') {
    title = 'Server error';
    hint = 'The backend failed to process this request. Please retry in a moment.';
  } else if (error.kind === 'unauthorized') {
    title = 'Session expired';
    hint = 'Please sign in again to continue.';
  } else if (code && CODE_HINTS[code]) {
    title = 'Punch rejected';
    hint = CODE_HINTS[code];
  } else if (code) {
    title = 'Request rejected';
    hint = 'The backend returned the rejection code shown below.';
  }

  return { title, backendText, hint, code };
}