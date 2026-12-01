import { resources, SpriteFrame } from 'cc';
import {
  PORTRAIT_UNKNOWN_RESOURCE_PATH,
  portraitResourcePath,
} from '../../data/GeneralBio';

/**
 * 무장 초상 SpriteFrame 로더.
 *
 * - 같은 경로는 한 번만 읽고(성공/실패 모두) 결과를 캐시한다.
 * - 실패해도 예외를 던지지 않고 null 을 돌려준다. 화면은 null 이면 원본 프로젝트식 실루엣을 그린다.
 * - Cocos Creator 에디터가 PNG 를 임포트(.meta 생성)하기 전에는 로드가 실패할 수 있다.
 */
const loadedByPath = new Map<string, Promise<SpriteFrame | null>>();

function loadSpriteFrame(resourcePath: string): Promise<SpriteFrame | null> {
  const cached = loadedByPath.get(resourcePath);
  if (cached) {
    return cached;
  }
  const pending = new Promise<SpriteFrame | null>((resolve) => {
    resources.load(`${resourcePath}/spriteFrame`, SpriteFrame, (subAssetError, subAsset) => {
      if (!subAssetError && subAsset) {
        resolve(subAsset);
        return;
      }
      resources.load(resourcePath, SpriteFrame, (directError, directAsset) => {
        if (directError || !directAsset) {
          console.warn(`[GeneralPortraitLoader] load failed ${resourcePath}`, subAssetError ?? directError);
          resolve(null);
          return;
        }
        resolve(directAsset);
      });
    });
  });
  loadedByPath.set(resourcePath, pending);
  return pending;
}

/**
 * 초상 SpriteFrame. portraitCode 가 없거나 파일이 없으면 폴백(portrait.unknown) 을, 폴백도 없으면 null.
 */
export async function loadGeneralPortrait(portraitCode: number | null): Promise<SpriteFrame | null> {
  if (portraitCode !== null) {
    const portrait = await loadSpriteFrame(portraitResourcePath(portraitCode));
    if (portrait) {
      return portrait;
    }
  }
  return loadSpriteFrame(PORTRAIT_UNKNOWN_RESOURCE_PATH);
}
