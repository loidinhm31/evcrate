import { printable } from './terminal-text.js';

/** How a command can be shown to a person who may paste it. `lines` is what gets printed, without a prompt sign. */
export interface CommandLines {
  /** `one`: a line for every shell. `shells`: a labelled line for each shell. `none`: a sentence that says why not. */
  readonly kind: 'one' | 'shells' | 'none';
  readonly lines: readonly string[];
}

const posixQuoted = (argument: string): string => (
  /^[\w./:=@%+,-]+$/u.test(argument) ? argument : `'${argument.replaceAll("'", "'\\''")}'`
);

/*
 * The installed evcrate.cmd hands its arguments on as `%*`, so on Windows cmd.exe reads them a second time, also
 * when PowerShell starts it. PowerShell adds double quotes only around an argument with whitespace, and doubles no
 * backslash. Node then reads a backslash before a closing double quote as an escape.
 */

/**
 * Safe without quotes in both shells. PowerShell splits a single-dash argument at its first dot, and refuses a command
 * whose last argument is a single-dash one that ends in a colon.
 */
const isBare = (argument: string): boolean => (
  /^[A-Za-z0-9_.\\/:=+-]+$/u.test(argument) && !/^-(?!-).*(?:\.|:$)/u.test(argument)
);
/** The characters PowerShell quotes an argument for. Control characters never get this far. */
const hasWhitespace = (argument: string): boolean => /\p{Z}/u.test(argument);
const doubleTrailingBackslashes = (argument: string): string => argument.replace(/\\+$/u, '$&$&');
const doubleQuoted = (argument: string): string => `"${doubleTrailingBackslashes(argument)}"`;

/** PowerShell passes these on without quotes: cmd.exe would act on an operator, and PowerShell drops a lone `--%`. */
const needsInnerQuotes = (argument: string): boolean => (
  argument === '--%' || (/[&|<>^]/u.test(argument) && !hasWhitespace(argument))
);

/** Whether PowerShell would change the double-quoted form. It also reads curly double quotes as quotes. */
const differsInPowerShell = (argument: string): boolean => !isBare(argument) && (
  /[$`\u201c-\u201e]/u.test(argument) || needsInnerQuotes(argument)
  || (argument.endsWith('\\') && !hasWhitespace(argument))
);

function powerShellQuoted(argument: string): string {
  if (isBare(argument)) return argument;
  let value = argument;
  if (needsInnerQuotes(argument)) value = doubleQuoted(argument);
  else if (hasWhitespace(argument)) value = doubleTrailingBackslashes(argument);
  // PowerShell ends a single-quoted text at any of these quotes, and reads two of them as one.
  return `'${value.replace(/['\u2018-\u201b]/gu, '$&$&')}'`;
}

/** Why no line can carry the arguments, or undefined when one can. */
function obstacle(argv: readonly string[]): string | undefined {
  if (argv.includes('')) return 'a value is empty';
  if (argv.some((argument) => argument.includes('"'))) return 'a value contains a double quote';
  // The terminal shows such a character as `?`, so the pasted text would be another value.
  if (argv.some((argument) => printable(argument) !== argument)) return 'a value contains a control character';
  // cmd.exe replaces `%NAME%` even inside quotes, and the two signs may be in different arguments.
  if (argv.join('').split('%').length > 2) return 'its values contain more than one percent sign';
  return undefined;
}

/** The command a person can paste to run evcrate with exactly these arguments on `platform`. */
export function commandLines(argv: readonly string[], platform: NodeJS.Platform): CommandLines {
  const command = (quote: (argument: string) => string): string => ['evcrate', ...argv].map(quote).join(' ');
  if (platform !== 'win32') return { kind: 'one', lines: [command(posixQuoted)] };

  const reason = obstacle(argv);
  if (reason !== undefined) {
    return { kind: 'none', lines: [`This command cannot be written for PowerShell or cmd.exe because ${reason}.`] };
  }
  const forCmd = command((argument) => (isBare(argument) ? argument : doubleQuoted(argument)));
  if (!argv.some(differsInPowerShell)) return { kind: 'one', lines: [forCmd] };
  return { kind: 'shells', lines: [`PowerShell: ${command(powerShellQuoted)}`, `cmd.exe: ${forCmd}`] };
}
