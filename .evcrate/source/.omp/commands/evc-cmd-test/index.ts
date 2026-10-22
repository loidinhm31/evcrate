import { createCommand } from '../../evcrate/omp-command-runtime.ts';

export default () => createCommand({
  name: "evc-cmd-test",
  canonicalName: "test",
  description: "Validate tests or route explicitly requested test creation, audit, and optimization.",
  template: "evc-cmd-test.md"
}, import.meta.url);
