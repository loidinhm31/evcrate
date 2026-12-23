import type { PersistedTarget } from '../../protocol/validation.js';

type Paths = readonly string[];

const same = (...paths: Paths): { readonly home: Paths; readonly project: Paths } => ({ home: paths, project: paths });

/**
 * Settings files that a publish writes as a whole, so the user's own content in them is lost. Files that evcrate
 * merges into, such as Copilot's `settings.json`, are not here. Neither is Codex's `.evcrate.json` in the home folder,
 * which a publish keeps, or one for VS Code, which gets none.
 */
export const REPLACED_SETTINGS: Readonly<Record<PersistedTarget, { readonly home: Paths; readonly project: Paths }>> = {
  claude: same('.claude/settings.json', '.claude/.evcrate.json', '.claude/.evcrateignore'),
  codex: {
    home: ['.codex/config.toml', '.codex/hooks.json', '.codex/.evcrateignore'],
    project: ['.codex/config.toml', '.codex/hooks.json', '.codex/.evcrate.json', '.codex/.evcrateignore']
  },
  antigravity: {
    home: ['.gemini/config/hooks.json', '.gemini/config/.evcrate.json', '.gemini/config/.evcrateignore'],
    project: [
      '.antigravity/hooks.json', '.agents/hooks.json', '.antigravity/.evcrate.json', '.antigravity/.evcrateignore'
    ]
  },
  omp: {
    home: ['.omp/agent/.evcrate.json', '.omp/agent/.evcrateignore', '.omp/agent/evcrate/.evcrateignore'],
    project: ['.omp/.evcrate.json', '.omp/.evcrateignore', '.omp/evcrate/.evcrateignore']
  },
  pi: same('.pi/.evcrate.json', '.pi/.evcrateignore', '.pi/agent/evcrate/.evcrateignore'),
  copilot: same('.copilot/.evcrate.json', '.copilot/.evcrateignore', '.copilot/evcrate/.evcrateignore'),
  vscode: same('.evcrate-vscode/.evcrateignore', '.evcrate-vscode/evcrate/.evcrateignore')
};
