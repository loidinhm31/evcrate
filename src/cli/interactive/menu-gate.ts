export interface MenuGateInput {
  readonly stdin: { readonly isTTY?: boolean };
  readonly stdout: { readonly isTTY?: boolean };
  readonly stderr: { readonly isTTY?: boolean };
  readonly env: Readonly<Record<string, string | undefined>>;
}

const normalized = (value: string | undefined): string => (value ?? '').trim().toLowerCase();

/** The menu needs a person at a real terminal; in every other case bare `evcrate` stays a usage error. */
export function canOpenMenu({ stdin, stdout, stderr, env }: MenuGateInput): boolean {
  const isCI = !['', '0', 'false'].includes(normalized(env.CI));
  return Boolean(stdin.isTTY && stdout.isTTY && stderr.isTTY) && !isCI && normalized(env.TERM) !== 'dumb';
}
