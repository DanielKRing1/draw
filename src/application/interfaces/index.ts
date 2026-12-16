import type {
  LineDrawing,
  ForegroundMask,
  ImageFrame,
  EncodedImage,
  SourceImage,
  ReductionRequest,
  Interpretation,
  CacheStats,
  Study,
  ComparisonRequest,
  ComparisonResult,
  ReleaseStatus,
  ReleaseInfo,
  ModelResource,
} from "../../domain/models";
export interface ImageSource {
  read(input: EncodedImage): Promise<SourceImage>;
}
export interface ModelResourceStore {
  read(resource: ModelResource, signal: AbortSignal): Promise<Uint8Array>;
  storedBytes(): Promise<number>;
  clear(): Promise<void>;
}
export interface ImageInterpreter {
  readonly id: string;
  readonly version: string;
  reduce(
    request: ReductionRequest,
    signal: AbortSignal,
  ): Promise<Interpretation>;
  dispose(): void;
}
export interface ForegroundExtractor {
  readonly id: string;
  readonly version: string;
  extract(frame: ImageFrame, signal: AbortSignal): Promise<ForegroundMask>;
}
export interface ProcessingCache {
  getMask(key: string): Promise<ForegroundMask | null>;
  putMask(key: string, mask: ForegroundMask): Promise<boolean>;
  get(key: string): Promise<Interpretation | null>;
  put(result: Interpretation): Promise<boolean>;
  stats(): Promise<CacheStats>;
  setLimit(bytes: number): Promise<CacheStats>;
  clear(): Promise<void>;
}
export interface StudyRepository {
  saveSource(source: SourceImage): Promise<void>;
  sources(): Promise<SourceImage[]>;
  saveStudy(study: Study): Promise<void>;
  study(sourceId: string): Promise<Study | null>;
}
export interface DrawingComparator {
  compare(request: ComparisonRequest): ComparisonResult;
}
export interface AssetStore {
  status(): Promise<ReleaseStatus>;
  install(version: string): Promise<ReleaseStatus>;
  check(): Promise<ReleaseInfo>;
  apply(version: string): Promise<void>;
}

/** Scores correspond to contour indices; higher means show earlier. Runs inside a worker. */
export interface LineRanker {
  rank(drawing: LineDrawing, source: ImageFrame): Promise<Float32Array>;
}
