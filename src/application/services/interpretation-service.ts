import type { ImageInterpreter, ProcessingCache } from "../interfaces";
import type { ReductionRequest, Interpretation } from "../../domain/models";
import { cacheKey, effectiveRequest } from "../../domain/modes";
/** Service: owns supersession, cache lookup and result provenance. */
export class InterpretationService {
  private controller: AbortController | null = null;
  constructor(
    private interpreter: ImageInterpreter,
    private cache: ProcessingCache,
  ) {}
  async reduce(input: ReductionRequest): Promise<{
    result: Interpretation;
    cached: boolean;
    stored: boolean;
    cacheError?: string;
  }> {
    this.cancel();
    const controller = new AbortController();
    this.controller = controller;
    const request = effectiveRequest(input),
      key = cacheKey(request, this.interpreter.id, this.interpreter.version);
    let cacheError: string | undefined;
    let existing: Interpretation | null = null;
    try {
      existing = await this.cache.get(key);
    } catch {
      cacheError = "Local cache could not be read.";
    }
    controller.signal.throwIfAborted();
    if (existing) return { result: existing, cached: true, stored: true };
    const result = await this.interpreter.reduce(request, controller.signal);
    controller.signal.throwIfAborted();
    let stored = false;
    try {
      stored = await this.cache.put(result);
    } catch {
      cacheError =
        "Result is displayed, but browser storage could not save it.";
    }
    controller.signal.throwIfAborted();
    return { result, cached: false, stored, cacheError };
  }
  cancel() {
    this.controller?.abort();
  }
  dispose() {
    this.cancel();
    this.interpreter.dispose();
  }
}
