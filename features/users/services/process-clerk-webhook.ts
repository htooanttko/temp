export interface ClerkUserRecordInput {
  clerkId: string;
  email: string | null;
  name: string | null;
  avatar: string | null;
}

export type ClerkUserChange =
  | { kind: "upsert-user"; user: ClerkUserRecordInput }
  | { kind: "delete-user"; clerkId: string }
  | { kind: "no-op" };

export interface ClerkWebhookTransaction {
  recordReceived(eventId: string, eventType: string): Promise<void>;
  upsertUser(user: ClerkUserRecordInput): Promise<void>;
  softDeleteUser(clerkId: string): Promise<void>;
  markProcessed(eventId: string): Promise<void>;
}

export interface ClerkWebhookStore {
  transaction<T>(work: (transaction: ClerkWebhookTransaction) => Promise<T>): Promise<T>;
  hasEvent(eventId: string): Promise<boolean>;
  isUniqueConstraintError(error: unknown): boolean;
}

export async function processClerkWebhook(
  store: ClerkWebhookStore,
  input: { eventId: string; eventType: string; change: ClerkUserChange },
): Promise<{ duplicate: boolean }> {
  try {
    await store.transaction(async (transaction) => {
      await transaction.recordReceived(input.eventId, input.eventType);

      if (input.change.kind === "upsert-user") {
        await transaction.upsertUser(input.change.user);
      } else if (input.change.kind === "delete-user") {
        await transaction.softDeleteUser(input.change.clerkId);
      }

      await transaction.markProcessed(input.eventId);
    });
    return { duplicate: false };
  } catch (error) {
    if (store.isUniqueConstraintError(error) && (await store.hasEvent(input.eventId))) {
      return { duplicate: true };
    }
    throw error;
  }
}
