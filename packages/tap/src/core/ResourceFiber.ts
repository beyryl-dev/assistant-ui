import { ResourceFiber, RenderResult, Resource } from "./types";
import { commitRender, cleanupAllEffects } from "./commit";
import { getDevStrictMode, withResourceFiber } from "./execution-context";
import { callResourceFn } from "./callResourceFn";
import { isDevelopment } from "./env";

export function createResourceFiber<R, P>(
  type: Resource<R, P>,
  dispatchUpdate: (callback: () => boolean) => void,
  strictMode: "root" | "child" | null = getDevStrictMode(false),
): ResourceFiber<R, P> {
  return {
    type,
    dispatchUpdate,
    devStrictMode: strictMode,
    cells: [],
    currentIndex: 0,
    renderContext: undefined,
    isFirstRender: true,
    isMounted: false,
    isNeverMounted: true,
  };
}

export function unmountResourceFiber<R, P>(fiber: ResourceFiber<R, P>): void {
  // A discarded render may leave an uncommitted child in a resource list.
  // React/StrictMode may also clean up a resource that was already released.
  // No effects are owned by an unmounted fiber: teardown must be idempotent.
  // Genuine effect-cleanup failures still propagate from cleanupAllEffects.
  if (!fiber.isMounted) return;

  fiber.isMounted = false;
  cleanupAllEffects(fiber);
}

export function renderResourceFiber<R, P>(
  fiber: ResourceFiber<R, P>,
  props: P,
): RenderResult {
  const result = {
    commitTasks: [],
    props,
    output: undefined as R | undefined,
  };

  withResourceFiber(fiber, () => {
    fiber.renderContext = result;
    try {
      result.output = callResourceFn(fiber.type, props);
    } finally {
      fiber.renderContext = undefined;
    }
  });

  return result;
}

export function commitResourceFiber<R, P>(
  fiber: ResourceFiber<R, P>,
  result: RenderResult,
): void {
  fiber.isMounted = true;

  if (isDevelopment && fiber.isNeverMounted && fiber.devStrictMode === "root") {
    commitRender(result);
    cleanupAllEffects(fiber);
  }

  fiber.isNeverMounted = false;
  commitRender(result);
}
