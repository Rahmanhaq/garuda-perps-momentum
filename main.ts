// Garuda Perps Momentum sandbox entrypoint for predicted-perps-week-01.
// The live bot trades crypto perpetual paper markets on predicted.gg from
// our own machine; this offline program only hands the signed bind receipt
// (PREDICTED.json at the repository root) to the grader output directory.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const repoDir = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const receiptPath = join(repoDir, 'PREDICTED.json');
const parsed = JSON.parse(readFileSync(receiptPath, 'utf8')) as Record<string, unknown>;
if (typeof parsed.handle !== 'string' || parsed.handle.length === 0) {
  console.error('Garuda Perps Momentum: PREDICTED.json missing handle');
  process.exit(1);
}
const receipt = parsed.receipt as Record<string, unknown> | undefined;
if (!receipt || typeof receipt.signature !== 'string' || receipt.signature.length === 0) {
  console.error('Garuda Perps Momentum: PREDICTED.json missing signed receipt');
  process.exit(1);
}
mkdirSync(outputDir, { recursive: true });
copyFileSync(receiptPath, join(outputDir, 'PREDICTED.json'));
console.log(`Garuda Perps Momentum: bind receipt for ${parsed.handle} copied to output`);
