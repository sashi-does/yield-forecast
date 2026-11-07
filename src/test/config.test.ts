import {
  normalizeAllowedHosts,
  normalizeBase,
  normalizeHost,
  normalizePort,
} from "../../vite.security";

describe("vite security helpers", () => {
  it("falls back to the root base path for empty input", () => {
    expect(normalizeBase()).toBe("/");
    expect(normalizeBase("/")).toBe("/");
  });

  it("normalizes a safe base path", () => {
    expect(normalizeBase("//portal//v1//")).toBe("/portal/v1");
    expect(normalizeBase("///")).toBe("/");
  });

  it("rejects unsafe base path input", () => {
    expect(() => normalizeBase("../../admin")).toThrow("Invalid VITE_CONTEXT.");
  });

  it("restricts the dev host to loopback values", () => {
    expect(normalizeHost("localhost")).toBe("localhost");
    expect(normalizeHost("0.0.0.0")).toBe("127.0.0.1");
  });

  it("validates ports with a fallback", () => {
    expect(normalizePort("4173", 5173)).toBe(4173);
    expect(normalizePort("4173-dev", 5173)).toBe(5173);
    expect(normalizePort(undefined, 5173)).toBe(5173);
    expect(normalizePort("0", 5173)).toBe(5173);
  });

  it("filters allowed hosts to loopback-safe entries", () => {
    expect(normalizeAllowedHosts("localhost,evil.example.com,127.0.0.1")).toEqual([
      "localhost",
      "127.0.0.1",
    ]);
    expect(normalizeAllowedHosts("evil.example.com")).toEqual([
      "127.0.0.1",
      "localhost",
    ]);
  });

  it("defaults host values to loopback-safe entries", () => {
    expect(normalizeHost()).toBe("127.0.0.1");
    expect(normalizeHost("   ")).toBe("127.0.0.1");
  });

  it("defaults allowed hosts when no input is provided", () => {
    expect(normalizeAllowedHosts()).toEqual(["127.0.0.1", "localhost"]);
  });
});
