import { ControlPlaneError } from '../../errors/control-plane-error.js';
import { restoreIndexedTokens } from '../uri-restoration.js';
import { normalizeLf } from './frontmatter.js';

const URL = /(?<![A-Za-z0-9_./])(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)[^\s<>"']+/giu;
const PATH_TRANSLATIONS: readonly [RegExp, string][] = [
  [/(?<![~A-Za-z0-9_./\\-])(?:(?:~|\$HOME|\$\{HOME\})\/|\.\/)?\.claude\/workflows\/([^\s)`\]"'<>]+)/gu, '{{evcrate:workflows/$1}}'],
  [/(?<![~A-Za-z0-9_./\\-])(?:(?:~|\$HOME|\$\{HOME\})\/|\.\/)?\.claude\/scripts\/([^\s)`\]"'<>]+)/gu, '{{evcrate:scripts/$1}}'],
  [/(?<![~A-Za-z0-9_./\\-])(?:(?:~|\$HOME|\$\{HOME\})\/|\.\/)?\.claude\/hooks\/([^\s)`\]"'<>]+)/gu, '{{evcrate:hooks/$1}}'],
];
const LOCAL_PATHS: readonly [string, string][] = [
  ['.claude/commands', '.pi/agent/evcrate/commands'], ['.claude/agents', '.pi/agent/agents'],
  ['.claude/skills', '.pi/agent/skills'], ['.claude/workflows', '.pi/agent/evcrate/workflows'],
  ['.claude/scripts', '.pi/agent/evcrate/scripts'], ['.claude/hooks', '.pi/agent/evcrate/hooks'],
  ['.claude/output-styles', '.pi/agent/evcrate/output-styles'], ['.claude/.evcrate.json', '.pi/.evcrate.json'],
  ['.claude/.mcp.json', '.pi/.mcp.json'], ['.claude/.env', '.pi/.env'],
];
// pi keeps user settings in its agent folder; project settings stay in .pi/.env.
const USER_ENV = /(?<home>~|\$HOME|\$\{HOME\})\/\.claude\/\.env(?!\.?[A-Za-z0-9_-])/gu;
const COMMAND_NAME = 'evc-cmd-[a-z0-9]+(?:-[a-z0-9]+)*';
const QUOTED_COMMAND = new RegExp(`\`/(?<name>${COMMAND_NAME})(?<args>[^\`\\n]*)\``, 'giu');
const BARE_COMMAND = new RegExp(`(?<![\\w/:<])/(?<name>${COMMAND_NAME})(?![a-z0-9_-]|\\*)`, 'giu');
const DIRECTIVE = /\b(?:trigger|invoke|execute|run|dispatch|call)\b/iu;
const SLASH_PHRASE = /\bslash\s*[- ]?commands?\b/iu;
const USE = /\buse\b/iu;
const NON_DIRECTIVE = /\b(?:command\s*[- ]?path|discover(?:y|ing)?|available|examples?)\b/iu;
const FENCE = /^\s*(?:`{3,}|~{3,})/u;
const GENERIC_WORKFLOW_LOOKUP =
  /Resolve required workflow resources from `(?:\.\/)?\.claude\/workflows\/<name>` when present; otherwise use the published `~\/\.claude\/workflows\/<name>`\./gu;

function translateGenericWorkflowLookup(value: string): string {
  return value.replace(
    GENERIC_WORKFLOW_LOOKUP,
    'Resolve required workflow resources from `{{evcrate:workflows}}/<name>` in the active Pi installation.',
  );
}
function translateAgentsReferences(value: string, installedMarkers = false): string {
  if (installedMarkers) value = value.replace(
    /(?<![~A-Za-z0-9_./\\-])(?:(?:~|\$HOME|\$\{HOME\})\/|\.\/)?\.claude\/rules\/AGENTS\.md(?![A-Za-z0-9_./-])/gu,
    '{{evcrate:AGENTS.md}}',
  );
  let translated = value;
  for (const prefix of ['~', '$HOME', '${HOME}']) {
    translated = translated.replaceAll(`${prefix}/.claude/rules/AGENTS.md`, `${prefix}/.pi/agent/evcrate/AGENTS.md`);
  }
  translated = translated.replaceAll('./.claude/rules/AGENTS.md', './.pi/agent/evcrate/AGENTS.md');
  return translated.replaceAll('.claude/rules/AGENTS.md', '.pi/agent/evcrate/AGENTS.md');
}


function translateResourcePatterns(value: string): string {
  return value.replace(
    /(?<![~A-Za-z0-9_./\\-])(?:(?:~|\$HOME|\$\{HOME\})\/|\.\/)?\.claude\/(workflows|scripts|hooks)\/\*/gu,
    (_match, kind: string) => `{{evcrate:${kind}}}/*`,
  );
}

function translateDirectiveLine(line: string, commands: ReadonlySet<string>): string {
  if (commands.size === 0 || NON_DIRECTIVE.test(line) || (!DIRECTIVE.test(line) && !(USE.test(line) && SLASH_PHRASE.test(line)))) return line;
  const markdownReference = (value: string, position: number): boolean => {
    const opening = value.lastIndexOf('[', position);
    return opening >= 0 && value.indexOf(']', opening) >= position;
  };
  let translated = line.replace(QUOTED_COMMAND, (all, name: string, args: string, offset: number) => {
    const lower = name.toLowerCase();
    return !commands.has(lower) || markdownReference(line, offset) ? all : `{{evcrate:commands/${lower}}}${args}`;
  });
  translated = translated.replace(BARE_COMMAND, (all, name: string, offset: number) => {
    const lower = name.toLowerCase();
    return !commands.has(lower) || markdownReference(translated, offset) || (offset > 0 && '[('.includes(translated[offset - 1]))
      ? all : `{{evcrate:commands/${lower}}}`;
  });
  return translated;
}

function translateNestedCommands(value: string, commands: readonly string[]): string {
  const known: ReadonlySet<string> = new Set(commands.map((command) => command.toLowerCase()));
  let fenced = false;
  return value.split('\n').map((line, index, lines) => {
    const suffix = index + 1 < lines.length ? '\n' : '';
    if (FENCE.test(line)) fenced = !fenced;
    return `${fenced ? line : translateDirectiveLine(line, known)}${suffix}`;
  }).join('');
}

export function translatePrompt(value: string, commands: readonly string[] = []): string {
  const urls: string[] = [];
  let translated = normalizeLf(value).replace(URL, (match) => { const token = `__PI_URL_${urls.length}__`; urls.push(match); return token; });
  translated = translateAgentsReferences(translateResourcePatterns(translateGenericWorkflowLookup(translated)), true);
  for (const [pattern, replacement] of PATH_TRANSLATIONS) translated = translated.replace(pattern, replacement);
  const component = /(?<base>home|Path\.home\(\)|os\.homedir\(\))\s*\/\s*(?<quote>['"])\.claude\k<quote>\s*\/\s*\k<quote>(?<suffix>skills|scripts|hooks|workflows|output-styles|\.env|\.evcrate\.json|\.mcp\.json)\k<quote>/gu;
  translated = translated.replace(component, (all, base: string, quote: string, suffix: string) => {
    const parts = suffix === 'skills' ? ['.pi', 'agent', 'skills'] : ['scripts', 'hooks', 'workflows', 'output-styles'].includes(suffix) ? ['.pi', 'agent', 'evcrate', suffix] : suffix === '.env' ? ['.pi', 'agent', suffix] : ['.pi', suffix];
    return base + parts.map((part) => ` / ${quote}${part}${quote}`).join('');
  });
  translated = translated.replace(USER_ENV, '$<home>/.pi/agent/.env');
  for (const [source, replacement] of LOCAL_PATHS) translated = translated.replaceAll(source, replacement).replaceAll(source.replaceAll('/', '\\'), replacement.replaceAll('/', '\\'));
  translated = translated.replace(/(?<![A-Za-z0-9_])\.claude(?=(?:[/\\'"`)\}]|\s|$))/gu, '.pi');
  translated = translateNestedCommands(translated, commands);
  for (const [pattern, replacement] of [[/\bAskUserQuestion\b/gu, 'ask_user_question'], [/\bTask\b(?=`?\s+tool\b|\()/gu, 'evcrate_subagent'], [/\bWebSearch\b|\bWebFetch\b/gu, 'web research'], [/\bSkill tool\b/gu, 'Pi skill']] as const) translated = translated.replace(pattern, replacement);
  return restoreIndexedTokens(translated, '__PI_URL_', urls);
}

export function translatePiSkill(value: string): string {
  const component = /(?<base>[A-Za-z_][A-Za-z0-9_.]*)\s*\/\s*(?<quote>['"])\.claude\k<quote>\s*\/\s*\k<quote>(?<suffix>skills|scripts|hooks|workflows|output-styles|\.env|\.evcrate\.json|\.mcp\.json)\k<quote>/gu;
  let translated = value.replace(component, (all, base: string, quote: string, suffix: string) => {
    const parts = suffix === 'skills' ? ['.pi', 'agent', 'skills'] : ['scripts', 'hooks', 'workflows', 'output-styles'].includes(suffix) ? ['.pi', 'agent', 'evcrate', suffix] : suffix === '.env' && base === 'home' ? ['.pi', 'agent', suffix] : ['.pi', suffix];
    return base + parts.map((part) => ` / ${quote}${part}${quote}`).join('');
  });
  translated = translated.replace(/path\.resolve\(skillsDir, ['"]\.\.['"]\)/gu, "path.resolve(skillsDir, '../..')");
  translated = translated.replace(/script_dir\.parent\.parent\.parent\s*\/\s*['"]\.env['"]/gu, "script_dir.parent.parent.parent.parent / '.env'");
  translated = translated.replace(/claude_dir\s*=\s*skills_dir\.parent/gu, 'claude_dir = skills_dir.parent.parent');
  return translatePrompt(translated);
}

export function renderHarnessScriptReferences(value: string): string {
  const urls: string[] = [];
  const uri = /(?<![A-Za-z0-9_./])(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)[^\s<>"']+/giu;
  let rendered = normalizeLf(value).replace(uri, (match) => {
    const token = `__EVCRATE_HARNESS_URL_${urls.length}__`; urls.push(match); return token;
  });
  rendered = translateAgentsReferences(rendered);
  const suffixes = ['output-styles', 'workflows', 'scripts', 'hooks', 'skills', '.evcrate.json', '.mcp.json', '.env'];
  const targetPath = (scope: 'global' | 'local', suffix: string): string => {
    if (suffix === 'skills') return '.pi/agent/skills';
    if (['scripts', 'hooks', 'workflows', 'output-styles'].includes(suffix)) return `.pi/agent/evcrate/${suffix}`;
    return scope === 'global' && suffix === '.env' ? '.pi/agent/.env' : `.pi/${suffix}`;
  };
  for (const prefix of ['~', '$HOME', '${HOME}']) for (const suffix of suffixes) {
    const target = targetPath('global', suffix);
    rendered = rendered.replaceAll(`${prefix}/.claude/${suffix}`, `${prefix}/${target}`);
    rendered = rendered.replaceAll(`${prefix}/.claude`, `${prefix}/.pi/agent`);
  }
  for (const suffix of suffixes) rendered = rendered.replaceAll(`.claude/${suffix}`, targetPath('local', suffix));
  const suffixPattern = suffixes.map((suffix) => suffix.replaceAll('.', '\\.')).join('|');
  const joinPattern = new RegExp(`path\\.join\\(\\s*(?<base>os\\.homedir\\(\\)|process\\.cwd\\(\\))\\s*,\\s*(?<quote>['\"])\\.claude\\k<quote>\\s*,\\s*\\k<quote>(?<suffix>${suffixPattern})\\k<quote>`, 'gu');
  rendered = rendered.replace(joinPattern, (all, base: string, quote: string, suffix: string) => {
    const parts = targetPath(base === 'os.homedir()' ? 'global' : 'local', suffix).split('/');
    return `path.join(${base}${parts.map((part) => `, ${quote}${part}${quote}`).join('')}`;
  });
  const componentPattern = new RegExp(`(?<base>home|Path\\.home\\(\\)|os\\.homedir\\(\\)|process\\.cwd\\(\\)|project_root|directory|current|[A-Za-z_][A-Za-z0-9_]*(?:\\.[A-Za-z_][A-Za-z0-9_]*)*)\\s*\\/\\s*(?<quote>['\"])\\.claude\\k<quote>\\s*\\/\\s*\\k<quote>(?<suffix>${suffixPattern})\\k<quote>`, 'gu');
  rendered = rendered.replace(componentPattern, (all, base: string, quote: string, suffix: string) => {
    const global = ['home', 'Path.home()', 'os.homedir()'].includes(base);
    return base + targetPath(global ? 'global' : 'local', suffix).split('/').map((part) => ` / ${quote}${part}${quote}`).join('');
  });
  rendered = rendered.replace(/(?<![A-Za-z0-9_])\.claude(?=(?:[/\\'"`)\}]|\s|$))/gu, '.pi');
  return restoreIndexedTokens(rendered, '__EVCRATE_HARNESS_URL_', urls);
}

type LineEdit = readonly [readonly string[], readonly string[]];

/** Replaces whole lines. The anchor must occur exactly once, so a canonical edit to it stops the build. */
function rewriteLines(value: string, edits: readonly LineEdit[]): string {
  return edits.reduce((text, [anchor, replacement]) => {
    const parts = text.split(`${anchor.join('\n')}\n`);
    if (parts.length !== 2) throw new ControlPlaneError('VALIDATION_INVALID');
    return parts.join(`${replacement.join('\n')}\n`);
  }, value);
}

// These scripts load .env files themselves. Below the files beside the install they read, highest first:
// a project install's .pi/.env, the user's agent/.env, then the older user file, which is also the
// .pi/.env of a home install. Keys are skill-relative paths.
// The Python copies compare os.path.realpath: Path.resolve raises on a symlink loop before Python 3.13.
const PI_LOADER_EDITS: Readonly<Record<string, readonly LineEdit[]>> = {
  'ai-multimodal/scripts/document_converter.py': [
    [['    4. .pi/.env (Claude global config)'], [
      '    4. .pi/.env of a project install',
      '    5. ~/.pi/agent/.env (user global)',
      '    6. .env directly in ~/.pi (older user file)',
    ]],
    [[
      '        # Priority 4: Claude global .env',
      "        env_file = claude_dir / '.env'",
      '        if env_file.exists():',
      '            load_dotenv(env_file)',
      "            api_key = os.getenv('GEMINI_API_KEY')",
      '            if api_key:',
      '                return api_key',
    ], [
      "        # Priority 4: a project install's .pi/.env, then the user's agent/.env and older file",
      "        user_env = Path.home() / '.pi' / '.env'",
      "        env_files = [Path.home() / '.pi' / 'agent' / '.env', user_env]",
      "        if Path(os.path.realpath(claude_dir / '.env')) != Path(os.path.realpath(user_env)):",
      "            env_files.insert(0, claude_dir / '.env')",
      '',
      '        for env_file in env_files:',
      '            if env_file.exists():',
      '                load_dotenv(env_file)',
      "                api_key = os.getenv('GEMINI_API_KEY')",
      '                if api_key:',
      '                    return api_key',
    ]],
  ],
  'ai-multimodal/scripts/media_optimizer.py': [
    [['    4. .pi/.env (Claude global config)'], [
      '    4. .pi/.env of a project install',
      '    5. ~/.pi/agent/.env (user global)',
      '    6. .env directly in ~/.pi (older user file)',
    ]],
    [[
      '    # Priority 4: Claude global .env',
      "    env_file = claude_dir / '.env'",
      '    if env_file.exists():',
      '        load_dotenv(env_file)',
    ], [
      "    # Priority 4: a project install's .pi/.env, then the user's agent/.env and older file",
      "    user_env = Path.home() / '.pi' / '.env'",
      "    env_files = [Path.home() / '.pi' / 'agent' / '.env', user_env]",
      "    if Path(os.path.realpath(claude_dir / '.env')) != Path(os.path.realpath(user_env)):",
      "        env_files.insert(0, claude_dir / '.env')",
      '',
      '    for env_file in env_files:',
      '        if env_file.exists():',
      '            load_dotenv(env_file)',
    ]],
  ],
  'ai-multimodal/scripts/gemini_batch_process.py': [
    [[
      '        env_files = [',
      "            claude_dir / '.env',",
      "            skills_dir / '.env',",
      "            skill_dir / '.env',",
      '        ]',
      '',
      '        for env_file in env_files:',
      '            if env_file.exists():',
      '                load_dotenv(env_file, override=True)',
    ], [
      "        user_env = Path.home() / '.pi' / '.env'",
      '        env_files = [',
      "            skills_dir / '.env',",
      "            skill_dir / '.env',",
      '        ]',
      "        if Path(os.path.realpath(claude_dir / '.env')) != Path(os.path.realpath(user_env)):",
      "            env_files.insert(0, claude_dir / '.env')  # a project install's .pi/.env",
      '',
      '        for env_file in env_files:',
      '            if env_file.exists():',
      '                load_dotenv(env_file, override=True)',
      '',
      '        # User files only fill names that are still unset: agent/.env before the older file.',
      "        for env_file in (Path.home() / '.pi' / 'agent' / '.env', user_env):",
      '            if env_file.exists():',
      '                load_dotenv(env_file)',
    ]],
  ],
  'repomix/scripts/repomix_batch.py': [
    [['        Order: process.env > skill/.env > skills/.env > .pi/.env'], [
      '        Order: process.env > skill/.env > skills/.env > project install .pi/.env > user agent/.env > older user file',
    ]],
    [[
      '        search_paths = [',
      "            script_dir.parent.parent.parent.parent / '.env',  # .pi/.env",
      '            script_dir.parent.parent / ".env",          # skills/.env',
      '            script_dir.parent / ".env",                 # skill/.env (repomix/.env)',
      '        ]',
    ], [
      "        user_env = Path.home() / '.pi' / '.env'",
      "        install_env = script_dir.parent.parent.parent.parent / '.env'  # .pi/.env",
      '        search_paths = [',
      '            user_env,                                   # older user file',
      "            Path.home() / '.pi' / 'agent' / '.env',     # user agent/.env",
      '            script_dir.parent.parent / ".env",          # skills/.env',
      '            script_dir.parent / ".env",                 # skill/.env (repomix/.env)',
      '        ]',
      '        if Path(os.path.realpath(install_env)) != Path(os.path.realpath(user_env)):',
      "            search_paths.insert(2, install_env)         # a project install's .pi/.env",
    ]],
  ],
  'docs-seeker/scripts/utils/env-loader.js': [
    [[' * Respects order: process.env > skill/.env > skills/.env > .pi/.env'], [
      ' * Respects order: process.env > skill/.env > skills/.env > project install .pi/.env > user agent/.env > older user file',
    ]],
    [[' * Priority: process.env > skill/.env > skills/.env > .pi/.env'], [
      ' * Priority: process.env > skill/.env > skills/.env > project install .pi/.env > user agent/.env > older user file',
    ]],
    [[
      "const path = require('path');",
    ], [
      "const path = require('path');",
      "const os = require('os');",
    ]],
    [[
      '  const envPaths = [',
      "    path.join(claudeDir, '.env'),      // Lowest priority",
      "    path.join(skillsDir, '.env'),",
    ], [
      "  const userEnv = path.join(os.homedir(), '.pi', '.env');",
      "  const installEnv = path.join(claudeDir, '.env');",
      '  const resolved = (file) => {',
      '    try {',
      '      return fs.realpathSync.native(file);',
      '    } catch {',
      '      return path.resolve(file); // missing or unreadable: compare the path as written',
      '    }',
      '  };',
      '',
      '  const envPaths = [',
      '    userEnv,                           // Lowest priority: older user file',
      "    path.join(os.homedir(), '.pi', 'agent', '.env'),",
      "    // A project install's .pi/.env; in a home install it is the older user file above.",
      '    ...(resolved(installEnv) === resolved(userEnv) ? [] : [installEnv]),',
      "    path.join(skillsDir, '.env'),",
    ]],
  ],
};

export function rewritePiLoader(name: string, value: string): string {
  return Object.hasOwn(PI_LOADER_EDITS, name) ? rewriteLines(value, PI_LOADER_EDITS[name]) : value;
}

// The older global file stays readable below the agent one. A project root at HOME is not a project.
const PI_RESOLVER_EDITS: readonly LineEdit[] = [
  [
    ['7. ~/.pi/agent/.env                 - User global (LOWEST)'],
    ['7. ~/.pi/agent/.env                 - User global', '8. ~/.pi/.env                       - User global, older location (LOWEST)'],
  ],
  [['    if project_root:'], ['    if project_root and project_root.resolve() != home.resolve():']],
  [
    ["        home / '.pi' / 'agent' / '.env'", '    ))'],
    ["        home / '.pi' / 'agent' / '.env'", '    ))', '', '    paths.append((', '        "User global (older location)",', "        home / '.pi' / '.env'", '    ))'],
  ],
];

export function rewritePiResolver(value: string): string { return rewriteLines(value, PI_RESOLVER_EDITS); }
