'use client';

export type MotionPermissionState = 'idle' | 'granted' | 'denied' | 'unsupported';

const SESSION_KEY = 'gem_motion_sensor_permission_v1';

let cachedState: MotionPermissionState = 'idle';

function readStoredState(): MotionPermissionState {
  if (cachedState !== 'idle') return cachedState;
  if (typeof window === 'undefined') return 'idle';
  try {
    const val = window.sessionStorage.getItem(SESSION_KEY);
    if (val === 'granted' || val === 'denied' || val === 'unsupported') {
      cachedState = val;
      return val;
    }
  } catch {
    // ignore storage errors
  }
  return 'idle';
}

function writeStoredState(next: MotionPermissionState): void {
  cachedState = next;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_KEY, next);
  } catch {
    // ignore storage errors
  }
}

export function getMotionPermissionState(): MotionPermissionState {
  return readStoredState();
}

export function requiresExplicitSensorGesture(): boolean {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return false;
  const MotionCtor = DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  const OrientCtor = DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  return (
    typeof MotionCtor.requestPermission === 'function' ||
    typeof OrientCtor.requestPermission === 'function'
  );
}

/**
 * Requests DeviceMotion + DeviceOrientation permissions safely.
 * Call synchronously inside a click/tap handler on iOS Safari so the native dialog appears.
 * On Android Chrome / browsers without explicit requestPermission, resolves 'granted' immediately over HTTPS.
 */
export async function requestMotionAndCompassPermission(): Promise<MotionPermissionState> {
  if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
    writeStoredState('unsupported');
    return 'unsupported';
  }

  if (
    !window.isSecureContext &&
    location.hostname !== 'localhost' &&
    location.hostname !== '127.0.0.1'
  ) {
    return 'denied';
  }

  if (readStoredState() === 'granted') {
    return 'granted';
  }

  const MotionCtor = DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };
  const OrientCtor = DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<'granted' | 'denied'>;
  };

  try {
    // Fire both requests immediately while the iOS user-gesture token is fresh
    const motionPromise =
      typeof MotionCtor.requestPermission === 'function'
        ? MotionCtor.requestPermission()
        : Promise.resolve<'granted'>('granted');
    const orientPromise =
      typeof OrientCtor.requestPermission === 'function'
        ? OrientCtor.requestPermission()
        : Promise.resolve<'granted'>('granted');

    const [motionRes, orientRes] = await Promise.all([motionPromise, orientPromise]);
    if (motionRes === 'granted' && orientRes === 'granted') {
      writeStoredState('granted');
      return 'granted';
    }
    writeStoredState('denied');
    return 'denied';
  } catch {
    // On iOS Safari, calling requestPermission outside a user tap throws NotAllowedError.
    // Keep state 'idle' so the next tap can cleanly present the native prompt.
    return 'idle';
  }
}
