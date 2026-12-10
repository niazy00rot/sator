import * as Location from 'expo-location';

import { updateDeliveryLocation } from '@/lib/api';

const PERMISSION_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_resolve, reject) => {
      setTimeout(() => reject(new Error('Location permission timed out')), ms);
    }),
  ]);
}

export async function reportCurrentLocation(deliveryId: string): Promise<boolean> {
  try {
    const permission = await withTimeout(
      Location.requestForegroundPermissionsAsync(),
      PERMISSION_TIMEOUT_MS,
    );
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
