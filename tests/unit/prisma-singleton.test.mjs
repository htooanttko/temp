import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLazySingleton } from "../../lib/prisma/lazy-singleton.ts";

describe("lazy Prisma client singleton", () => {
  it("does not construct a client until requested and reuses it afterward", () => {
    let constructions = 0;
    const expected = { connection: "database" };
    const getClient = createLazySingleton(() => {
      constructions += 1;
      return expected;
    });

    assert.equal(constructions, 0);
    assert.equal(getClient(), expected);
    assert.equal(getClient(), expected);
    assert.equal(constructions, 1);
  });
});
