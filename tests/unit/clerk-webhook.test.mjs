import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { processClerkWebhook } from "../../features/users/services/process-clerk-webhook.ts";

function createStore() {
  const events = new Set();
  const users = new Map();
  const processed = new Set();

  return {
    events,
    users,
    processed,
    isUniqueConstraintError: (error) => error?.unique === true,
    hasEvent: async (eventId) => events.has(eventId),
    transaction: async (work) => {
      const pendingEvents = new Set(events);
      const pendingUsers = new Map(users);
      const pendingProcessed = new Set(processed);
      const tx = {
        recordReceived: async (eventId) => {
          if (pendingEvents.has(eventId)) throw { unique: true };
          pendingEvents.add(eventId);
        },
        upsertUser: async (user) => pendingUsers.set(user.clerkId, user),
        softDeleteUser: async (clerkId) => {
          const current = pendingUsers.get(clerkId);
          if (current) pendingUsers.set(clerkId, { ...current, email: null, status: "DELETED" });
        },
        markProcessed: async (eventId) => pendingProcessed.add(eventId),
      };
      const result = await work(tx);
      events.clear();
      users.clear();
      processed.clear();
      for (const eventId of pendingEvents) events.add(eventId);
      for (const [userId, user] of pendingUsers) users.set(userId, user);
      for (const eventId of pendingProcessed) processed.add(eventId);
      return result;
    },
  };
}

describe("Clerk webhook processing", () => {
  it("records and applies a user event atomically", async () => {
    const store = createStore();
    const result = await processClerkWebhook(store, {
      eventId: "evt_user_1",
      eventType: "user.created",
      change: {
        kind: "upsert-user",
        user: { clerkId: "user_1", email: "one@example.test", name: "One", avatar: null },
      },
    });

    assert.deepEqual(result, { duplicate: false });
    assert.equal(store.users.get("user_1").email, "one@example.test");
    assert.equal(store.processed.has("evt_user_1"), true);
  });

  it("treats a repeated provider event ID as an idempotent duplicate", async () => {
    const store = createStore();
    const input = { eventId: "evt_same", eventType: "session.created", change: { kind: "no-op" } };
    await processClerkWebhook(store, input);
    assert.deepEqual(await processClerkWebhook(store, input), { duplicate: true });
    assert.equal(store.events.size, 1);
  });

  it("soft deletes a synced user", async () => {
    const store = createStore();
    store.users.set("user_2", {
      clerkId: "user_2",
      email: "two@example.test",
      name: "Two",
      avatar: null,
    });
    await processClerkWebhook(store, {
      eventId: "evt_delete",
      eventType: "user.deleted",
      change: { kind: "delete-user", clerkId: "user_2" },
    });
    assert.equal(store.users.get("user_2").status, "DELETED");
    assert.equal(store.users.get("user_2").email, null);
  });

  it("rethrows a different unique constraint error", async () => {
    const store = createStore();
    const error = { unique: true, reason: "user email conflict" };
    store.transaction = async () => {
      throw error;
    };
    await assert.rejects(
      processClerkWebhook(store, {
        eventId: "evt_not_saved",
        eventType: "user.updated",
        change: { kind: "no-op" },
      }),
      (received) => received === error,
    );
  });
});
