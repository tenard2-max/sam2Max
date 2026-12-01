import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setJsonReader } from '../assets/scripts/data/JsonRepository';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_DIR = path.join(ROOT, 'assets', 'resources', 'data');

export function installNodeJsonReader(): void {
  setJsonReader(async (relativePath: string) => {
    const full = path.join(DATA_DIR, relativePath);
    const text = await readFile(full, 'utf8');
    return JSON.parse(text);
  });
}
