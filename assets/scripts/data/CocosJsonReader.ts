import { resources, JsonAsset } from 'cc';
import { setJsonReader } from './JsonRepository';

/**
 * Wire JsonRepository to Cocos resources under assets/resources/data/.
 * Call once at app boot before any loadJson.
 */
export function installCocosJsonReader(): void {
  setJsonReader(async (relativePath: string) => {
    const path = `data/${relativePath.replace(/\.json$/i, '')}`;
    return await new Promise((resolve, reject) => {
      resources.load(path, JsonAsset, (err, asset) => {
        if (err || !asset) {
          reject(err ?? new Error(`failed to load ${path}`));
          return;
        }
        resolve(asset.json);
      });
    });
  });
}
