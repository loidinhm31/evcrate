import { createCommand } from '../../evcrate/omp-command-runtime.ts';

export default () => createCommand({
  name: "evc-cmd-plan-x-fast",
  canonicalName: "plan/fast",
  description: "Plan familiar local work; escalate consequential unknowns",
  template: "evc-cmd-plan-x-fast.md"
}, import.meta.url);
