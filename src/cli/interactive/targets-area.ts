import { selectOne } from './list-prompts.js';
import type { AreaOutcome, MenuArea, MenuContext } from './main-menu.js';
import { orcaModeFlow, orcaModeReason } from './orca-mode-flow.js';
import { publishFlow } from './publish-flow.js';
import { recoverFlow } from './recover-flow.js';

interface TargetAction {
  readonly label: string;
  /** Why the action cannot be used now; read again each time the menu shows. */
  disabledReason?(context: MenuContext): string | undefined;
  /** `back` shows this menu again. */
  run(context: MenuContext): Promise<AreaOutcome>;
}

const ACTIONS: readonly TargetAction[] = [
  { label: 'Publish', run: publishFlow },
  { label: 'Recover', run: recoverFlow },
  { label: 'Orca mode', disabledReason: orcaModeReason, run: orcaModeFlow }
];

/** Publish, Recover and Orca mode work on Linux and Windows only. */
export const targetsWork = ({ runtime }: MenuContext): boolean => (
  ['linux', 'win32'].includes(runtime.platform ?? process.platform)
);

export const targetsArea: MenuArea = {
  label: 'Targets',
  async open(context): Promise<AreaOutcome> {
    const available = targetsWork(context);
    for (;;) {
      const choices = ACTIONS.map((action) => ({
        label: action.label, value: action,
        disabledReason: available ? action.disabledReason?.(context) : 'supported on Linux and Windows only'
      }));
      const choice = await selectOne(context.terminal, { message: 'Targets', choices });
      if (choice.kind !== 'value') return choice.kind;
      const outcome = await choice.value.run(context);
      if (outcome === 'interrupt' || context.bridge.stopCode() !== undefined) return 'interrupt';
    }
  }
};
