import * as SecureStore from "expo-secure-store";

const ACCESS = "smartclean.accessToken";
const REFRESH = "smartclean.refreshToken";
const EXPIRES = "smartclean.expiresAt";

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
}

export const SecureSessionService = {
  async get(): Promise<StoredSession | null> {
    let values: (string | null)[];
    try {
      values = await Promise.all([
        SecureStore.getItemAsync(ACCESS),
        SecureStore.getItemAsync(REFRESH),
        SecureStore.getItemAsync(EXPIRES),
      ]);
    } catch (error) {
      // The Keystore key that encrypted these values is gone or will not open
      // (seen on Xiaomi/MIUI phones, and after Android restores a backup). They can
      // never be read again: drop them so the person signs in again, instead of the
      // app waiting on them forever at launch.
      console.warn("[session] stored session could not be read, clearing it", error);
      await SecureSessionService.clear().catch(() => {});
      return null;
    }
    const [accessToken, refreshToken, expiresAt] = values;
    if (!accessToken || !refreshToken || !expiresAt) return null;
    return { accessToken, refreshToken, expiresAt };
  },
  async set(session: StoredSession) {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS, session.accessToken),
      SecureStore.setItemAsync(REFRESH, session.refreshToken),
      SecureStore.setItemAsync(EXPIRES, session.expiresAt),
    ]);
  },
  async clear() {
    // Each key on its own, so one that fails to delete does not stop the others.
    await Promise.allSettled([
      SecureStore.deleteItemAsync(ACCESS),
      SecureStore.deleteItemAsync(REFRESH),
      SecureStore.deleteItemAsync(EXPIRES),
    ]);
  },
};
