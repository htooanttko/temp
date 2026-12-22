export interface ClerkUserProfile {
  id: string;
  emailAddresses: Array<{ id: string; emailAddress: string }>;
  primaryEmailAddressId: string | null;
  firstName: string | null;
  lastName: string | null;
  imageUrl: string | null;
}

export interface SyncedUserInput {
  clerkId: string;
  email: string | null;
  name: string | null;
  avatar: string | null;
}

export interface UserSyncRepository<User> {
  upsertByClerkId(user: SyncedUserInput): Promise<User>;
}

export class ClerkIdentityMismatchError extends Error {
  constructor() {
    super("The Clerk profile does not match the verified session.");
    this.name = "ClerkIdentityMismatchError";
  }
}

export async function syncCurrentUser<User>(
  verifiedSessionUserId: string,
  profile: ClerkUserProfile,
  repository: UserSyncRepository<User>,
): Promise<User> {
  if (verifiedSessionUserId !== profile.id) {
    throw new ClerkIdentityMismatchError();
  }

  const email =
    profile.emailAddresses.find((address) => address.id === profile.primaryEmailAddressId)
      ?.emailAddress ??
    profile.emailAddresses[0]?.emailAddress ??
    null;
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || null;

  return repository.upsertByClerkId({
    clerkId: verifiedSessionUserId,
    email,
    name,
    avatar: profile.imageUrl,
  });
}
