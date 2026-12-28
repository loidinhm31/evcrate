import { restoreIndexedTokens } from '../uri-restoration.js';
const URI = /(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)[^\s<>"']+/gu;

export function renderHarness(value: string): string {
  const saved: string[] = [];
  let rendered = value.replace(URI, (url) => { const token = `__EVCRATE_HARNESS_URL_${saved.length}__`; saved.push(url); return token; });
  for (const prefix of ['~', '$HOME', '${HOME}']) {
    for (const suffix of ['workflows', 'scripts', 'hooks', 'output-styles', 'skills']) {
      const target = suffix === 'skills' ? `${prefix}/.copilot/skills` : `${prefix}/.copilot/evcrate/${suffix}`;
      rendered = rendered.replaceAll(`${prefix}/.claude/${suffix}`, target);
    }
    rendered = rendered.replaceAll(`${prefix}/.claude`, `${prefix}/.copilot`);
  }
  for (const suffix of ['workflows', 'scripts', 'hooks', 'output-styles', 'skills']) {
    const target = suffix === 'skills' ? '.copilot/skills' : `.copilot/evcrate/${suffix}`;
    rendered = rendered.replaceAll(`.claude/${suffix}`, target);
  }
  // Publication puts the shared scripts under evcrate/, which the generic rename below would miss.
  rendered = rendered.replace(/Path\.home\(\) \/ (['"])\.claude\1 \/ (['"])scripts\2/gu, 'Path.home() / $1.copilot$1 / $1evcrate$1 / $2scripts$2');
  // The skill installs as evc-ai-multimodal, so its scripts must ask the resolver for that folder.
  if (/^def find_api_key\(/mu.test(rendered)) {
    rendered = rendered.replaceAll("resolve_env('GEMINI_API_KEY', skill='ai-multimodal')", "resolve_env('GEMINI_API_KEY', skill='evc-ai-multimodal')");
  }
  rendered = rendered.replace(/(?<![A-Za-z0-9_])\.claude(?=(?:[/\\'"`\)\]\}]|\s|$))/gu, '.copilot');
  return restoreIndexedTokens(rendered, '__EVCRATE_HARNESS_URL_', saved);
}


