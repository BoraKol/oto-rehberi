import type { Firestore } from 'firebase/firestore';
import type { IGarageRepository } from '../../domain/repositories/garageRepository';
import { FirestoreGarageRepository } from './firestoreGarageRepository';
import { LocalDemoGarageRepository } from './localDemoGarageRepository';

export interface GarageRepositoryParams {
  userId: string | null;
  isDemoMode: boolean;
  firestore: Firestore | null;
}

/**
 * Factory creating the appropriate persistence strategy for the active session.
 */
export function createGarageRepository(
  params: GarageRepositoryParams,
): IGarageRepository | null {
  if (params.userId && params.firestore) {
    return new FirestoreGarageRepository(params.firestore, params.userId);
  }
  if (params.isDemoMode) {
    return new LocalDemoGarageRepository();
  }
  return null;
}
