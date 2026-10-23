import { createCommand } from '../../evcrate/omp-command-runtime.ts';

export default () => createCommand({
  name: "evc-cmd-test-x-ui",
  canonicalName: "test/ui",
  description: "Validate a scoped website flow in a browser and report evidence without fixes.",
  template: "evc-cmd-test-x-ui.md"
}, import.meta.url);
