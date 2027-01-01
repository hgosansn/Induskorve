import type { Citizen } from '../../domain/city/model';

export type GuestStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Credentials stay out of the UI store. Only this tab chooses which one to send. */
export function createGuestSession(
  uri: string,
  database: string,
  browser: GuestStorage,
  tab: GuestStorage,
) {
  const key = `induskorve:guest:${uri}:${database}`;
  const profileKey = (id: string) => `${key}:${id}`;
  // The old client saved one token per database, including for spectators.
  let token = tab.getItem(key) ?? browser.getItem(key) ?? undefined;
  let fresh = !token;

  // An interrupted registration needs its original identity to reconcile the journal.
  function rememberTab() {
    if (!token) throw Error('Your city identity is unavailable.');
    tab.setItem(key, token);
    fresh = false;
    return token;
  }

  return {
    tokenProvider: async () => token,
    onToken(issued: string) {
      token = issued;
    },
    // A spectator with a newly issued token can register without reconnecting.
    select(id?: string) {
      if (!id && fresh) return false;
      const saved = id ? browser.getItem(profileKey(id)) : undefined;
      if (id && !saved) throw Error('This citizen is no longer saved here.');
      token = saved ?? undefined;
      fresh = !id;
      return true;
    },
    rememberTab,
    remember(id: string) {
      const credential = rememberTab();
      browser.setItem(profileKey(id), credential);
      // Retire the shared fallback only after its owner has been saved.
      if (browser.getItem(key) === credential) browser.removeItem(key);
    },
    profiles(citizens: Citizen[], actor: string | null) {
      const saved = citizens.filter(
        (c) => c.id === actor || browser.getItem(profileKey(c.id)),
      );
      return saved.sort(
        (a, b) =>
          Number(b.id === actor) - Number(a.id === actor) ||
          (a.joinedAt ?? 0) - (b.joinedAt ?? 0),
      );
    },
    ownsKey(changed: string | null) {
      return changed === null || changed.startsWith(`${key}:`);
    },
  };
}
