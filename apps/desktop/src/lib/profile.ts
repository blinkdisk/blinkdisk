import type { Profile, SelectedProfile } from "@desktop/hooks/use-profile";

export type DefinedProfile = Profile;

export type VaultDevice = {
  hostName: string;
  users: { userName: string }[];
};

export function preserveProfileSearch({
  otherHostName,
  otherUserName,
}: {
  otherHostName?: string;
  otherUserName?: string;
}) {
  return { otherHostName, otherUserName };
}

export function profileFromParts({
  hostName,
  userName,
}: {
  hostName?: string | null;
  userName?: string | null;
}): SelectedProfile {
  if (!hostName || !userName) return null;

  return {
    deviceName: hostName,
    userName,
  };
}

function isSameProfile(
  a: SelectedProfile | undefined,
  b: SelectedProfile | undefined,
) {
  if (!a || !b) return false;
  return a.deviceName === b.deviceName && a.userName === b.userName;
}

export function groupSourcesByProfile<
  T extends { source: { host: string; userName: string } },
>(sources: T[] | null | undefined, localProfile: SelectedProfile) {
  if (!sources || !localProfile) return;
  const current: T[] = [];
  const others: T[] = [];
  const usersByHost = new Map<string, Set<string>>();
  for (const item of sources) {
    const { host: deviceName, userName } = item.source;
    if (isSameProfile(localProfile, { deviceName, userName })) {
      current.push(item);
      continue;
    }
    others.push(item);
    const users = usersByHost.get(deviceName) ?? new Set<string>();
    users.add(userName);
    usersByHost.set(deviceName, users);
  }
  const profiles = Array.from(usersByHost, ([hostName, users]) => ({
    hostName,
    users: Array.from(users, (userName) => ({ userName })),
  }));
  return { current, others, profiles };
}

export function getProfileUserNames(
  devices: VaultDevice[] | null | undefined,
  deviceName?: string | null,
) {
  if (!devices) return [];

  const userNames = new Set<string>();

  for (const device of devices) {
    if (deviceName && device.hostName !== deviceName) continue;

    for (const { userName } of device.users) {
      userNames.add(userName);
    }
  }

  return Array.from(userNames);
}

export function hasMultipleProfileUsers(device: VaultDevice) {
  return device.users.length > 1;
}

export type ProfileListFilters = {
  deviceName: string | null;
  userName: string | null;
};

export function matchesProfileListFilters({
  profile,
  filters,
}: {
  profile: DefinedProfile;
  filters: ProfileListFilters;
}) {
  if (filters.deviceName && profile.deviceName !== filters.deviceName)
    return false;
  if (filters.userName && profile.userName !== filters.userName) return false;

  return true;
}

export function kopiaParamsFromProfile(profile: Profile) {
  return {
    host: profile.deviceName,
    userName: profile.userName,
  };
}
