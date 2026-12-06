import { describe, expect, it, vi } from "vitest";
import {
  commitResourceFiber,
  renderResourceFiber,
  unmountResourceFiber,
} from "../../core/ResourceFiber";
import { resource } from "../../core/resource";
import { withKey } from "../../core/withKey";
import { tapEffect } from "../../hooks/tap-effect";
import { tapResources } from "../../hooks/tap-resources";
import { createTestResource } from "../test-utils";

describe("Idempotent TAP teardown", () => {
  it("does not clean up effects from a rendered but never committed resource", () => {
    const cleanup = vi.fn();
    const mount = vi.fn(() => cleanup);
    const fiber = createTestResource(() => {
      tapEffect(mount, []);
    });
    renderResourceFiber(fiber, undefined);
    expect(() => unmountResourceFiber(fiber)).not.toThrow();
    expect(fiber.isMounted).toBe(false);
    expect(mount).not.toHaveBeenCalled();
    expect(cleanup).not.toHaveBeenCalled();
  });

  it("cleans a committed resource once, and allows a later mount and cleanup", () => {
    const cleanup = vi.fn();
    const mount = vi.fn(() => cleanup);
    const fiber = createTestResource(() => {
      tapEffect(mount, []);
    });

    commitResourceFiber(fiber, renderResourceFiber(fiber, undefined));
    unmountResourceFiber(fiber);
    expect(() => unmountResourceFiber(fiber)).not.toThrow();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(fiber.isMounted).toBe(false);

    commitResourceFiber(fiber, renderResourceFiber(fiber, undefined));
    expect(fiber.isMounted).toBe(true);
    unmountResourceFiber(fiber);
    expect(mount).toHaveBeenCalledTimes(2);
    expect(cleanup).toHaveBeenCalledTimes(2);
  });

  it("tears down a mounted resource list after an abandoned render adds a child", () => {
    const mount = vi.fn();
    const cleanup = vi.fn();
    const Child = resource(({ id }: { id: string }) => {
      tapEffect(() => {
        mount(id);
        return () => { cleanup(id); };
      }, [id]);
      return id;
    });
    const parent = createTestResource((ids: string[]) =>
      tapResources(() => ids.map((id) => withKey(id, Child({ id }))), [ids]),
    );

    commitResourceFiber(parent, renderResourceFiber(parent, ["committed"]));
    // Prepare another child without committing. Then remove the parent.
    renderResourceFiber(parent, ["committed", "discarded"]);
    expect(() => unmountResourceFiber(parent)).not.toThrow();
    expect(mount.mock.calls).toEqual([["committed"]]);
    expect(cleanup.mock.calls).toEqual([["committed"]]);
    expect(parent.isMounted).toBe(false);
  });

  it("does not swallow real cleanup errors or execute a cleanup twice", () => {
    const error = new Error("cleanup failure");
    const failing = vi.fn(() => { throw error; });
    const other = vi.fn();
    const fiber = createTestResource(() => {
      tapEffect(() => failing, []);
      tapEffect(() => other, []);
    });
    commitResourceFiber(fiber, renderResourceFiber(fiber, undefined));
    expect(() => unmountResourceFiber(fiber)).toThrow(error);
    expect(() => unmountResourceFiber(fiber)).not.toThrow();
    expect(failing).toHaveBeenCalledTimes(1);
    expect(other).toHaveBeenCalledTimes(1);
  });
});
