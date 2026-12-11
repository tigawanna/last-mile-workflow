import { describe, expect, it } from "vite-plus/test";

import { initialsFor } from "./utils";

describe("initialsFor", () => {
  it("uses the first letter of the first two words", () => {
    expect(initialsFor("Test User")).toBe("TU");
    expect(initialsFor("amina.njoroge@example.com")).toBe("AN");
  });

  it("falls back to the first two characters of a single word", () => {
    expect(initialsFor("admin")).toBe("AD");
    expect(initialsFor("")).toBe("?");
  });
});
