import * as Location from 'expo-location';

import { updateDeliveryLocation } from '@/lib/api';

/**
 * Best-effort location report: ask for foreground permission, read the
 * current position once, and send it to the backend. Every failure is
 * swallowed — the caller must never block a status change on location.
 * No background tracking is done anywhere in this app.
 */
export async function reportCurrentLocation(deliveryId: string): Promise<boolean> {
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return false;

    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error('Location timed out')), 10000);
      }),
    ]);
    await updateDeliveryLocation(
      deliveryId,
      position.coords.latitude,
      position.coords.longitude,
    );
    return true;
  } catch {
    return false;
  }
}
