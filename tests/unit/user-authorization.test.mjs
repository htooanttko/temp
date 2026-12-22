import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertProjectOwner, ProjectNotFoundError } from "../../features/projects/services/assert-project-owner.ts";
import { ClerkIdentityMismatchError, syncCurrentUser } from "../../features/users/services/sync-current-user.ts";

describe("server-side user and project identity", () => {
  it("syncs only a Clerk profile matching the verified session", async () => {
    let stored;
    const profile = {
      id: "clerk-user-1",
      emailAddresses: [
        { id: "email-alt", emailAddress: "other@example.test" },
        { id: "email-primary", emailAddress: "primary@example.test" },
      ],
      primaryEmailAddressId: "email-primary",
      firstName: "Ari",
      lastName: "Example",
      imageUrl: "https://images.example.test/avatar.png",
    };

    const user = await syncCurrentUser("clerk-user-1", profile, {
      async upsertByClerkId(input) {
        stored = input;
        return { id: "db-user-1", ...input };
      },
    });

    assert.equal(stored.clerkId, "clerk-user-1");
    assert.equal(stored.email, "primary@example.test");
    assert.equal(stored.name, "Ari Example");
    assert.equal(user.id, "db-user-1");
  });

  it("rejects a profile that does not match the verified session", async () => {
    let repositoryCalled = false;
    await assert.rejects(
      syncCurrentUser("session-user", {
        id: "different-user",
        emailAddresses: [],
        primaryEmailAddressId: null,
        firstName: null,
        lastName: null,
        imageUrl: null,
      }, {
        async upsertByClerkId() {
          repositoryCalled = true;
          return {};
        },
      }),
      ClerkIdentityMismatchError,
    );
    assert.equal(repositoryCalled, false);
  });

  it("returns an owned project and hides missing or foreign projects", () => {
    const project = { id: "project-1", userId: "user-1", title: "Private" };
    assert.equal(assertProjectOwner(project, "user-1"), project);
    assert.throws(() => assertProjectOwner(project, "user-2"), ProjectNotFoundError);
    assert.throws(() => assertProjectOwner(null, "user-1"), ProjectNotFoundError);
  });
});
