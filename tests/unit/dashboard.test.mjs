import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculateUsagePercent } from "../../features/dashboard/services/dashboard-service.ts";

describe("dashboard usage summary", () => {
  it("calculates bounded percentage values and safely handles empty plans", () => {
    assert.equal(calculateUsagePercent(1, 2), 50);
    assert.equal(calculateUsagePercent(3, 2), 100);
    assert.equal(calculateUsagePercent(0, 0), 0);
    assert.equal(calculateUsagePercent(-1, 2), 0);
  });
});
