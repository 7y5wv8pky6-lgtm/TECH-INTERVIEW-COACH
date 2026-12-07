/** Converts repository rows into the public shapes defined in shared/api.ts. */
import type { ProfileResponse, PublicProfile, PublicUser, SessionResponse } from "../../../shared/api";
import { profileSchema } from "../../../shared/schemas";
import type { User, UserProfile } from "./repositories/userRepository";

export const toPublicUser = (u: User): PublicUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  createdAt: u.createdAt.toISOString(),
});

export const toPublicProfile = (p: UserProfile): PublicProfile => ({
  targetRole: p.targetRole,
  experienceLevel: p.experienceLevel,
  language: p.language,
  topics: p.topics,
  updatedAt: p.updatedAt.toISOString(),
});

/** T-03: a profile is complete when every required field passes the shared schema. */
export const isProfileComplete = (p: UserProfile | null): boolean => p !== null && profileSchema.safeParse(p).success;

export const toProfileResponse = (p: UserProfile | null): ProfileResponse => ({
  profile: p ? toPublicProfile(p) : null,
  profileComplete: isProfileComplete(p),
});

export const toSessionResponse = (u: User, p: UserProfile | null): SessionResponse => ({
  user: toPublicUser(u),
  ...toProfileResponse(p),
});
