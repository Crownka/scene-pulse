import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DEMO_SCENARIO_PATH = fileURLToPath(
  new URL('../../../docs/examples/operacao-corte-de-sinal.md', import.meta.url),
);

export async function loadDemoScenarioMarkdown(): Promise<string> {
  return readFile(DEMO_SCENARIO_PATH, 'utf8');
}
