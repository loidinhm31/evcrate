import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { win32 } from 'node:path';
import { WINDOWS_DRIVE_ROOT } from '../protocol/validation.js';

/** The part of a lock that names its owner. `processStart` has a different form on each system. */
export type ProcessIdentity = { pid: number; processStart: string | null };

const QUERY_TIMEOUT_MS = 15_000;
/** How much later than its recorded start Windows may report the creation of the same process. */
const START_TOLERANCE_MS = 1000;

function linuxProcessStart(pid: number): string | null {
  if (process.platform !== 'linux') return null;
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const end = stat.lastIndexOf(')');
    return end < 0 ? null : (stat.slice(end + 2).trim().split(/\s+/u)[19] ?? null);
  } catch { return null; }
}

/** The start of this process as a new lock records it; null where the system has no rule to compare it. */
export function ownProcessStart(): string | null {
  // Windows reports a creation time some milliseconds before this one. Reading it here starts no process.
  if (process.platform === 'win32') return String(Math.floor(performance.timeOrigin));
  return linuxProcessStart(process.pid);
}

/** Epoch milliseconds of a WMI time, `yyyyMMddHHmmss.ffffff` and its UTC offset in minutes; null for other text. */
function parseWmiTime(text: string): number | null {
  const match = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\.(\d{3})\d{3}([+-]\d{3})$/u.exec(text.trim());
  if (match === null) return null;
  const [, year, month, day, hour, minute, second, millisecond, offset] = match;
  const local = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}.${millisecond}Z`);
  return Number.isNaN(local) ? null : local - Number(offset) * 60_000;
}

/**
 * The Windows folder, which decides which PowerShell runs. Only a full path on a named drive counts: the current
 * folder or drive would complete a shorter one, and a network path leads to another computer.
 */
function windowsRoot(): string {
  const named = [process.env.SystemRoot, process.env.WINDIR].map((value) => value?.trim() ?? '');
  const usable = (value: string) => WINDOWS_DRIVE_ROOT.test(value) && !value.split(/[/\\]/u).includes('..');
  return named.find(usable) ?? 'C:\\Windows';
}

/** Asks Windows when a process was created. WMI also answers for protected processes; null when it does not answer. */
function windowsCreationTime(pid: number): number | null {
  const systemRoot = windowsRoot();
  // PowerShell needs both folders, even when this process lost them. Modules of another PowerShell must not load.
  const inherited = Object.entries(process.env).filter(([name]) => !/^(?:SystemRoot|WINDIR|PSModulePath)$/iu.test(name));
  const result = spawnSync(win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
    `(Get-WmiObject Win32_Process -Filter 'ProcessId=${pid}').CreationDate`
  ], {
    encoding: 'utf8', env: { ...Object.fromEntries(inherited), SystemRoot: systemRoot, WINDIR: systemRoot },
    stdio: ['ignore', 'pipe', 'ignore'], timeout: QUERY_TIMEOUT_MS, windowsHide: true
  });
  return result.error === undefined && result.status === 0 ? parseWmiTime(result.stdout) : null;
}

/** A real owner was created before it recorded its start, so only a clearly later creation is another process. */
function windowsOwnerAlive(owner: ProcessIdentity): boolean {
  if (owner.processStart === null || !/^\d+$/u.test(owner.processStart)) return true;
  const created = windowsCreationTime(owner.pid);
  return created === null || created <= Number(owner.processStart) + START_TOLERANCE_MS;
}

/** Whether the owner of a lock may still run. Any doubt means yes, so a live owner never loses its lock. */
export function ownerAlive(owner: ProcessIdentity): boolean {
  if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0) return true;
  const windows = process.platform === 'win32';
  try { process.kill(owner.pid, 0); } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ESRCH') return false;
    // Windows denies access to a protected process, which may have taken over the ID of the owner.
    if (!windows || code !== 'EPERM') return true;
  }
  if (windows) return windowsOwnerAlive(owner);
  if (process.platform === 'linux' && owner.processStart === null) return true;
  const current = linuxProcessStart(owner.pid);
  return current === null || current === owner.processStart;
}
