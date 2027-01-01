import { describe, expect, it } from 'vitest';
import {
  createGuestSession,
  type GuestStorage,
} from '../../src/infrastructure/spacetimedb/guest-session';

function storage(): GuestStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      values.set(key, value);
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

const server = 'http://localhost:3000';
const legacyKey = `induskorve:guest:${server}:city`;
const alice = { id: 'a', name: 'Alice', joinedAt: 1 };
const bob = { id: 'b', name: 'Bob', joinedAt: 2 };

describe('live guest identities', () => {
  it('preserves the original guest and isolates a new citizen across reconnects and reloads', async () => {
    const browser = storage(),
      first = storage(),
      second = storage();
    browser.setItem(legacyKey, 'original');
    const a = createGuestSession(server, 'city', browser, first);
    expect(await a.tokenProvider()).toBe('original');
    a.remember(alice.id);
    // A duplicated tab can inherit a copy of the opener's session storage.
    second.setItem(legacyKey, first.getItem(legacyKey)!);
    const b = createGuestSession(server, 'city', browser, second);
    expect(b.select()).toBe(true);
    expect(await b.tokenProvider()).toBeUndefined();
    b.onToken('other');
    b.rememberTab();
    expect(
      await createGuestSession(server, 'city', browser, second).tokenProvider(),
    ).toBe('other');
    b.remember(bob.id);
    expect(await a.tokenProvider()).toBe('original');
    expect(
      await createGuestSession(server, 'city', browser, first).tokenProvider(),
    ).toBe('original');
    expect(b.profiles([alice, bob], bob.id)).toEqual([bob, alice]);

    const visitor = createGuestSession(server, 'city', browser, storage());
    expect(await visitor.tokenProvider()).toBeUndefined();
    expect(visitor.profiles([bob, alice], null)).toEqual([alice, bob]);
    expect(visitor.select(alice.id)).toBe(true);
    expect(await visitor.tokenProvider()).toBe('original');
    expect(await b.tokenProvider()).toBe('other');
  });

  it('never saves spectators or selects a citizen by display name or from another city', async () => {
    const browser = storage(),
      tab = storage();
    const guest = createGuestSession(server, 'city', browser, tab);
    guest.onToken('first');
    expect(guest.select()).toBe(false);
    expect(
      await createGuestSession(server, 'city', browser, tab).tokenProvider(),
    ).toBeUndefined();
    guest.remember(alice.id);
    expect(guest.profiles([alice, { ...bob, name: alice.name }], null)).toEqual(
      [alice],
    );
    expect(() => guest.select(bob.id)).toThrow(/no longer saved/);
    expect(await guest.tokenProvider()).toBe('first');
    const other = createGuestSession(server, 'other', browser, tab);
    expect(other.profiles([alice], null)).toEqual([]);
    expect(await other.tokenProvider()).toBeUndefined();
  });

  it('leaves the old guest credential intact if the browser cannot store its replacement', async () => {
    const browser = storage();
    browser.setItem(legacyKey, 'original');
    const full = {
      ...browser,
      setItem() {
        throw Error('quota');
      },
    };
    const guest = createGuestSession(server, 'city', full, storage());
    expect(() => guest.remember(alice.id)).toThrow('quota');
    expect(browser.getItem(legacyKey)).toBe('original');
    expect(await guest.tokenProvider()).toBe('original');
  });
});
