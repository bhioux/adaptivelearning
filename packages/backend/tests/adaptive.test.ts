import { describe, expect, it } from "vitest";
import { estimateAbility, mastery, probabilityCorrect, selectNextItem } from "../src/modules/adaptive/engine";

describe("adaptive engine (IRT)", () => {
  it("returns 0.5 when ability equals difficulty", () => {
    expect(probabilityCorrect(0, 0)).toBeCloseTo(0.5, 5);
  });

  it("is monotonic in ability", () => {
    expect(probabilityCorrect(2, 0)).toBeGreaterThan(probabilityCorrect(0, 0));
    expect(probabilityCorrect(-2, 0)).toBeLessThan(probabilityCorrect(0, 0));
  });

  it("maps score ratios to a −3..3 ability scale", () => {
    expect(estimateAbility([])).toBe(0);
    expect(estimateAbility([1, 1])).toBeCloseTo(3, 5);
    expect(estimateAbility([0, 0])).toBeCloseTo(-3, 5);
    expect(estimateAbility([0.5])).toBeCloseTo(0, 5);
  });

  it("computes mastery in 0..1", () => {
    expect(mastery(0)).toBeCloseTo(0.5, 5);
    expect(mastery(3)).toBeGreaterThan(0.9);
    expect(mastery(-3)).toBeLessThan(0.1);
  });

  it("selects the nearest unanswered item by difficulty", () => {
    const items = [
      { id: "a", difficulty: -2 },
      { id: "b", difficulty: 0 },
      { id: "c", difficulty: 2 },
    ];
    expect(selectNextItem(items, 0.1, new Set())?.id).toBe("b");
    expect(selectNextItem(items, 0.1, new Set(["a"]))?.id).toBe("b");
    expect(selectNextItem(items, 0, new Set(["a", "b", "c"]))).toBeNull();
  });
});