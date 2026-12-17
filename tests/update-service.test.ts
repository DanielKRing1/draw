import { describe, expect, it, vi } from "vitest";
import type { AssetStore } from "../src/application/interfaces";
import type { ReleaseStatus } from "../src/domain/models";
import { UpdateService } from "../src/application/services/update-service";

function fixture(version: string) {
  let state: ReleaseStatus = { selected: "old", pending: null, ready: true };
  const assets = {
    check: vi.fn(async () => ({
      version,
      manifestUrl: `/releases/${version}.json`,
    })),
    status: vi.fn(async () => state),
    install: vi.fn(async (pending: string) => (state = { ...state, pending })),
    apply: vi.fn(async (selected: string) => {
      state = { selected, pending: null, ready: true };
    }),
  } satisfies AssetStore;
  return { assets, service: new UpdateService(assets) };
}

describe("automatic offline update", () => {
  it("does not download an unchanged release", async () => {
    const { assets, service } = fixture("old");
    expect((await service.stageUpdate()).selected).toBe("old");
    expect(assets.install).not.toHaveBeenCalled();
    expect(assets.apply).not.toHaveBeenCalled();
  });

  it("downloads before selecting a release for the next navigation", async () => {
    const { assets, service } = fixture("new");
    expect((await service.stageUpdate()).selected).toBe("new");
    expect(assets.install).toHaveBeenCalledWith("new");
    expect(assets.apply).toHaveBeenCalledWith("new");
    expect(assets.install.mock.invocationCallOrder[0]).toBeLessThan(
      assets.apply.mock.invocationCallOrder[0]!,
    );
  });

  it("leaves the old release available after a failed verification", async () => {
    const { assets, service } = fixture("new");
    assets.install.mockRejectedValueOnce(new Error("Bad hash"));
    await expect(service.stageUpdate()).rejects.toThrow("Bad hash");
    expect(assets.apply).not.toHaveBeenCalled();
    expect(await service.status()).toEqual({
      selected: "old",
      pending: null,
      ready: true,
    });
  });
});
