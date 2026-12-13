import { createCommand } from '../../evcrate/omp-command-runtime.ts';

export default () => createCommand({
  name: "evc-cmd-review-x-risk",
  canonicalName: "review/risk",
  description: "Assess merge risk with a visual summary and optional risk mitigation",
  template: "evc-cmd-review-x-risk.md"
}, import.meta.url);
