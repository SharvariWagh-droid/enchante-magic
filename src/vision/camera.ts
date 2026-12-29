export type MediaErrorKind =
  | 'insecure'
  | 'unsupported'
  | 'denied'
  | 'not-found'
  | 'in-use'
  | 'constraints'
  | 'aborted'
  | 'unknown';

export class MediaAccessError extends Error {
  constructor(
    public kind: MediaErrorKind,
    message: string,
  ) {
    super(message);
    this.name = 'MediaAccessError';
  }
}

export function describeMediaError(kind: MediaErrorKind, device: 'camera' | 'microphone'): string {
  switch (kind) {
    case 'insecure':
      return `The ${device} only works on a secure page. Open the app via http://localhost or https://.`;
    case 'unsupported':
      return `This browser cannot access a ${device}. Please use a recent Chrome, Edge or Firefox.`;
    case 'denied':
      return `Access to the ${device} was blocked. Click the camera icon in the address bar, allow access, then try again.`;
    case 'not-found':
      return `No ${device} was found. Connect one and try again.`;
    case 'in-use':
      return `The ${device} is busy — another app (Zoom, Teams, another tab…) may be using it. Close it and try again.`;
    case 'constraints':
      return `The ${device} does not support the requested settings.`;
    case 'aborted':
      return `The ${device} stopped unexpectedly. Try again.`;
    default:
      return `The ${device} could not be started.`;
  }
}

function toMediaError(err: unknown): MediaAccessError {
  const name = (err as { name?: string })?.name ?? '';
  const msg = (err as { message?: string })?.message ?? String(err);
  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return new MediaAccessError('denied', msg);
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return new MediaAccessError('not-found', msg);
    case 'NotReadableError':
    case 'TrackStartError':
      return new MediaAccessError('in-use', msg);
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return new MediaAccessError('constraints', msg);
    case 'AbortError':
      return new MediaAccessError('aborted', msg);
    default:
      return new MediaAccessError('unknown', msg);
  }
}

function checkSupport() {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    throw new MediaAccessError('insecure', 'Insecure context');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new MediaAccessError('unsupported', 'getUserMedia unavailable');
  }
}

/**
 * Some webcams open with a fixed, short exposure (a dark picture in an ordinary
 * room). Where the camera says it can, ask for its continuous automatic exposure
 * and white balance, so the picture is as bright as the camera's own app shows it.
 * Nothing is changed on a camera that does not report these controls.
 */
async function tuneCamera(stream: MediaStream) {
  const track = stream.getVideoTracks()[0];
  if (!track?.getCapabilities) return;
  try {
    const caps = track.getCapabilities() as MediaTrackCapabilities & { exposureMode?: string[]; whiteBalanceMode?: string[] };
    const want: Record<string, string> = {};
    if (caps.exposureMode?.includes('continuous')) want.exposureMode = 'continuous';
    if (caps.whiteBalanceMode?.includes('continuous')) want.whiteBalanceMode = 'continuous';
    if (Object.keys(want).length) await track.applyConstraints({ advanced: [want as MediaTrackConstraintSet] });
  } catch {
    // (a camera that refuses keeps its own settings)
  }
}

export async function openCamera(): Promise<MediaStream> {
  checkSupport();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    });
    void tuneCamera(stream);
    return stream;
  } catch (err) {
    const e = toMediaError(err);
    if (e.kind === 'constraints' || e.kind === 'unknown') {
      // retry with whatever the device offers
      try {
        return await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      } catch (err2) {
        throw toMediaError(err2);
      }
    }
    throw e;
  }
}

export async function openMicrophone(): Promise<MediaStream> {
  checkSupport();
  try {
    // Processing is disabled on purpose: noise suppression erases finger snaps.
    return await navigator.mediaDevices.getUserMedia({
      video: false,
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (err) {
    throw toMediaError(err);
  }
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((t) => t.stop());
}

/** Attaches a stream to a <video> and waits until frames are flowing. */
export async function attachStream(video: HTMLVideoElement, stream: MediaStream): Promise<void> {
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new MediaAccessError('aborted', 'Camera produced no frames')), 10000);
    const done = () => {
      window.clearTimeout(timer);
      resolve();
    };
    if (video.readyState >= 2 && video.videoWidth > 0) done();
    else video.addEventListener('loadeddata', done, { once: true });
  });
  await video.play().catch(() => undefined);
}
