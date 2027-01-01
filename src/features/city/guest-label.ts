import type { Citizen } from '../../domain/city/model';

// The active citizen moves to the top of each tab's picker. Number saved
// citizens in join order instead, without changing their public names.
export function guestSuffix(profile: Citizen, saved: Citizen[]) {
  if (!saved.some((c) => c.id !== profile.id && c.name === profile.name))
    return '';
  const earlier = saved.filter((c) => {
    const order = (c.joinedAt ?? 0) - (profile.joinedAt ?? 0);
    return order < 0 || (order === 0 && c.id < profile.id);
  });
  return ` · #${earlier.length + 1}`;
}

export function guestLabel(profile: Citizen, saved: Citizen[]) {
  return profile.name + guestSuffix(profile, saved);
}
