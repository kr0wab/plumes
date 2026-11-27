import { describe, expect, it } from "vitest";

import { BADGES } from "@/lib/badges";
import { classifyNonBird, SECRET_BADGES } from "@/lib/nonBirds";

describe("badge catalogue", () => {
  it("has unique ids across regular and secret badges", () => {
    const ids = [...BADGES, ...SECRET_BADGES].map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("classifyNonBird", () => {
  it("lets real birds through", () => {
    expect(classifyNonBird("Eurasian Blackbird", "Turdus merula")).toBeNull();
  });
});
