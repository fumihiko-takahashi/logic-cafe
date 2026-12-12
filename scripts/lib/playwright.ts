// Playwright はプロジェクトに入れず、端末に入っているものを使う（なければグローバルのものを探す）
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

const require = createRequire(import.meta.url);

export function loadPlaywright(): typeof import('playwright') {
  try {
    return require('playwright');
  } catch {
    return require(execSync('npm root -g').toString().trim() + '/playwright');
  }
}
