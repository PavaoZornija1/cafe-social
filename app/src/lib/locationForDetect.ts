import { Platform } from 'react-native';

export type Coordinates = { lat: number; lng: number };

export type VenueDetectLocationAccuracy = 'balanced' | 'high';

const FIX_TIMEOUT_MS: Record<VenueDetectLocationAccuracy, number> = {
  balanced: 8_000,
  high: 12_000,
};
const FRESH_LAST_KNOWN_MS = 90_000;

type GeoPosition = {
  coords: { latitude: number; longitude: number };
  timestamp: number;
};

function coordsFrom(pos: GeoPosition): Coordinates {
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('location-timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/**
 * Requests foreground permission and returns current coords, or null if denied / error.
 * Web: no native module — skip import so Metro/web builds don't crash.
 *
 * Use `high` for server checks that require point-in-polygon geofence proof (redeems, at-venue challenges).
 * iOS `getCurrentPositionAsync` can wait forever for a GPS lock; always bound it and fall back
 * to last-known so Home does not sit on “Detecting…”.
 */
export async function getCoordinatesForVenueDetect(
  accuracy: VenueDetectLocationAccuracy = 'balanced',
): Promise<Coordinates | null> {
  if (Platform.OS === 'web') return null;
  try {
    const Location = await import('expo-location');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;

    const last = (await Location.getLastKnownPositionAsync().catch(
      () => null,
    )) as GeoPosition | null;
    if (
      accuracy === 'balanced' &&
      last &&
      Date.now() - last.timestamp < FRESH_LAST_KNOWN_MS
    ) {
      return coordsFrom(last);
    }

    const expoAccuracy =
      accuracy === 'high' ? Location.Accuracy.High : Location.Accuracy.Balanced;
    try {
      const pos = (await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: expoAccuracy }),
        FIX_TIMEOUT_MS[accuracy],
      )) as GeoPosition;
      return coordsFrom(pos);
    } catch {
      return last ? coordsFrom(last) : null;
    }
  } catch {
    return null;
  }
}

export function buildDetectQuery(coords: Coordinates | null): string {
  if (!coords) return '';
  return `?lat=${encodeURIComponent(String(coords.lat))}&lng=${encodeURIComponent(String(coords.lng))}`;
}
