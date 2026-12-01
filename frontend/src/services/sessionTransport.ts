import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const isWeb = Platform.OS === 'web';
const memberKey = 'fridgemate_member_session';
const guestKey = 'fridgemate_guest_session';

let member: Promise<string | null> | undefined;
let guest: Promise<string | null> | undefined;
let guestSetup: Promise<void> | undefined;

const read = (key: string) => isWeb ? Promise.resolve(null) : SecureStore.getItemAsync(key);

export class SessionExpired extends Error {}

export async function saveMemberSession(token: string | null): Promise<void> {
  if (isWeb) return;
  member = Promise.resolve(token);
  if (token) await SecureStore.setItemAsync(memberKey, token);
  else await SecureStore.deleteItemAsync(memberKey);
}

export function ensureGuestSession(baseUrl: string): Promise<void> {
  return guestSetup ??= (async () => {
    if (await (guest ??= read(guestKey))) return;
    const res = await fetch(`${baseUrl}/auth/guest`, {
      method: 'POST',
      credentials: isWeb ? 'include' : 'omit',
    });
    if (!res.ok) throw new Error('ไม่สามารถเริ่มเซสชันผู้เยี่ยมชมได้');
    if (!isWeb) {
      const { token } = await res.json();
      if (typeof token !== 'string') throw new Error('ไม่สามารถเริ่มเซสชันผู้เยี่ยมชมได้');
      await SecureStore.setItemAsync(guestKey, token);
      guest = Promise.resolve(token);
    }
  })().catch(error => {
    guestSetup = undefined;
    throw error;
  });
}

export async function sessionFetch(url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  const [memberToken, guestToken] = await Promise.all([
    member ??= read(memberKey),
    guest ??= read(guestKey),
  ]);
  if (memberToken) headers.set('Authorization', `Bearer ${memberToken}`);
  if (guestToken) headers.set('X-Fridge-Guest', guestToken);
  return fetch(url, { ...init, headers, credentials: isWeb ? 'include' : 'omit' });
}
