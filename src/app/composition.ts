import { PreparedImageInterpreter } from "../application/services/prepared-interpreter";
import { WorkerForegroundExtractor } from "../adapters/processing/worker-foreground";
import { LocalStore } from "../adapters/storage/local-store";
import { BrowserImageSource } from "../adapters/images/browser-image-source";
import { WorkerImageInterpreter } from "../adapters/processing/worker-interpreter";
import { ToneComparator } from "../adapters/processing/tone-comparator";
import { BrowserAssetStore } from "../adapters/offline/browser-asset-store";
import { InterpretationService } from "../application/services/interpretation-service";
import { UpdateService } from "../application/services/update-service";
import { VerifiedModelStore } from "../adapters/offline/verified-model-store";
export function compose() {
  const store = new LocalStore();
  return {
    source: new BrowserImageSource(),
    repository: store,
    cache: store,
    models: new VerifiedModelStore(),
    interpretation: new InterpretationService(
      new PreparedImageInterpreter(
        new WorkerImageInterpreter(),
        new WorkerForegroundExtractor(),
        store,
      ),
      store,
    ),
    comparator: new ToneComparator(),
    updates: new UpdateService(new BrowserAssetStore()),
  };
}
