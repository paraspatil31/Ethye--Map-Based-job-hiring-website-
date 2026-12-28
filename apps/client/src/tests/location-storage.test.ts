import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  saveLastLocation,
  getLastLocation,
  clearLastLocation,
  formatShareUrlCoords,
} from "../lib/locationStorage.js";

class MockLocalStorage {
  private store = new Map<string, string>();
  getItem(k: string): string | null {
    return this.store.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.store.set(k, String(v));
  }
  removeItem(k: string): void {
    this.store.delete(k);
  }
  clear(): void {
    this.store.clear();
  }
}

describe("SEC: Location Storage Privacy", () => {
  const origWindow = (globalThis as any).window;
  const origLocalStorage = globalThis.localStorage;
  let mockStorage: MockLocalStorage;

  beforeEach(() => {
    mockStorage = new MockLocalStorage();
    Object.defineProperty(globalThis, "localStorage", {
      value: mockStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    });
    clearLastLocation();
  });

  afterEach(() => {
    clearLastLocation();
    Object.defineProperty(globalThis, "localStorage", {
      value: origLocalStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: origWindow,
      configurable: true,
      writable: true,
    });
  });

  it("keeps exact coordinates in memory while persisting only coarse rounded coords", () => {
    saveLastLocation({
      lat: 18.5074123,
      lng: 73.8077891,
      label: "Kothrud",
      source: "gps",
    });

    // In-memory session retains exact coordinates for the live map
    const current = getLastLocation();
    assert.ok(current);
    assert.equal(current.lat, 18.5074123);
    assert.equal(current.lng, 73.8077891);

    // Persisted localStorage stores only coarse (~1.1 km) rounded coordinates
    const persisted = JSON.parse(mockStorage.getItem("jobnearby_last_location") || "{}");
    assert.equal(persisted.lat, 18.51);
    assert.equal(persisted.lng, 73.81);
    assert.equal(persisted.label, "Kothrud");
  });

  it("purges expired persisted locations older than 7 days", () => {
    const eightDaysAgo = Date.now() - 8 * 24 * 60 * 60 * 1000;
    mockStorage.setItem(
      "jobnearby_last_location",
      JSON.stringify({
        lat: 18.51,
        lng: 73.81,
        label: "Old Area",
        source: "search",
        timestamp: eightDaysAgo,
      })
    );

    assert.equal(getLastLocation(), null);
    assert.equal(mockStorage.getItem("jobnearby_last_location"), null);
  });

  it("clears both in-memory and localStorage on clearLastLocation", () => {
    saveLastLocation({
      lat: 18.5074,
      lng: 73.8077,
      label: "Kothrud",
      source: "gps",
    });
    clearLastLocation();
    assert.equal(getLastLocation(), null);
    assert.equal(mockStorage.getItem("jobnearby_last_location"), null);
  });

  it("rounds live GPS coordinates to 2 decimals in shareable URLs while keeping hub precision", () => {
    const gps = { lat: 18.5074123, lng: 73.8077891 };
    assert.deepEqual(formatShareUrlCoords(gps, gps), {
      lat: "18.51",
      lng: "73.81",
    });

    // Chosen neighborhood / city hub away from live GPS keeps 4 decimals
    const hub = { lat: 18.559, lng: 73.7868 };
    assert.deepEqual(formatShareUrlCoords(hub, gps), {
      lat: "18.5590",
      lng: "73.7868",
    });

    // When no GPS position is active, map center keeps 4 decimals
    assert.deepEqual(formatShareUrlCoords(hub, null), {
      lat: "18.5590",
      lng: "73.7868",
    });
  });

  it("rounds restored in-memory GPS coordinates to 2 decimals when navigating to /explore", () => {
    saveLastLocation({
      lat: 18.5204312,
      lng: 73.8567431,
      label: "Current GPS Location",
      source: "gps",
    });

    const restored = getLastLocation();
    assert.ok(restored);
    assert.equal(restored.source, "gps");
    // Exact coords remain in memory for map queries
    assert.equal(restored.lat, 18.5204312);
    assert.equal(restored.lng, 73.8567431);

    // When MapExplorer initializes userPos from savedLocation (source === "gps"),
    // shareable URL coords are rounded to 2 decimals (~1.1 km)
    const userPos = restored.source === "gps" ? { lat: restored.lat, lng: restored.lng } : null;
    assert.deepEqual(formatShareUrlCoords(restored, userPos), {
      lat: "18.52",
      lng: "73.86",
    });
  });
});
