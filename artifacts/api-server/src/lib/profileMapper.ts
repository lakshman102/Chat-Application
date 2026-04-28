import type { User } from "@workspace/db";

export function userDisplayName(u: Pick<User, "displayName" | "firstName" | "lastName" | "email" | "phoneNumber" | "id">): string {
  if (u.displayName && u.displayName.trim()) return u.displayName.trim();
  const fl = [u.firstName, u.lastName].filter(Boolean).join(" ").trim();
  if (fl) return fl;
  if (u.email) return u.email.split("@")[0]!;
  if (u.phoneNumber) return u.phoneNumber;
  return "User " + u.id.slice(0, 6);
}

export function toUserProfile(u: User) {
  return {
    id: u.id,
    displayName: userDisplayName(u),
    email: u.email ?? null,
    phoneNumber: u.phoneNumber ?? null,
    profileImageUrl: u.profileImageUrl ?? null,
    statusMessage: u.statusMessage ?? null,
    lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
    createdAt: u.createdAt.toISOString(),
    isBlocked: u.isBlocked,
    strikeCount: u.strikeCount,
  };
}

export function toContactProfile(u: User) {
  return {
    id: u.id,
    displayName: userDisplayName(u),
    phoneNumber: u.phoneNumber ?? null,
    profileImageUrl: u.profileImageUrl ?? null,
    statusMessage: u.statusMessage ?? null,
    lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
  };
}

/** Normalize a phone number to a canonical form (digits and leading +). */
export function normalizePhone(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/[^0-9]/g, "");
  return trimmed.startsWith("+") ? "+" + digits : digits;
}
