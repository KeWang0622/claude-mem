import { afterEach, beforeEach, describe, expect, it, spyOn } from 'bun:test';
import { ClaudeMemPlugin } from '../../src/integrations/opencode-plugin/index.js';

type PluginInstance = Awaited<ReturnType<typeof ClaudeMemPlugin>>;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function buildPlugin(): Promise<PluginInstance> {
  return ClaudeMemPlugin({
    client: null,
    project: { name: 'test-project' },
    directory: '/tmp/test',
    worktree: '/tmp/test',
    serverUrl: new URL('http://127.0.0.1'),
    $: null,
  });
}

describe('OpenCode plugin claude_mem_search', () => {
  let fetchSpy: ReturnType<typeof spyOn>;

  beforeEach(() => {
    fetchSpy = spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it('returns the API content[].text payload when the worker reports matches', async () => {
    fetchSpy.mockResolvedValue(
      jsonResponse({
        content: [
          {
            type: 'text',
            text: 'Found 2 observation(s) matching "auth"\n\n| ID | Title |\n|---|---|\n| 1 | Login flow |',
          },
        ],
      }),
    );

    const plugin = await buildPlugin();
    const result = await plugin.tool.claude_mem_search.execute({ query: 'auth' }, null);

    expect(result).toContain('Found 2 observation(s) matching "auth"');
    expect(result).toContain('Login flow');
  });

  it('surfaces the worker\'s own "no results" message instead of swallowing it', async () => {
    fetchSpy.mockResolvedValue(
      jsonResponse({
        content: [{ type: 'text', text: 'No observations found matching "xyz"' }],
      }),
    );

    const plugin = await buildPlugin();
    const result = await plugin.tool.claude_mem_search.execute({ query: 'xyz' }, null);

    expect(result).toBe('No observations found matching "xyz"');
  });

  it('falls back to a local "no results" message when content is missing', async () => {
    fetchSpy.mockResolvedValue(jsonResponse({}));

    const plugin = await buildPlugin();
    const result = await plugin.tool.claude_mem_search.execute({ query: 'foo' }, null);

    expect(result).toBe('No results found for "foo".');
  });

  it('ignores non-text blocks and joins multiple text blocks', async () => {
    fetchSpy.mockResolvedValue(
      jsonResponse({
        content: [
          { type: 'image', data: 'ignored' },
          { type: 'text', text: 'first block' },
          { type: 'text', text: 'second block' },
        ],
      }),
    );

    const plugin = await buildPlugin();
    const result = await plugin.tool.claude_mem_search.execute({ query: 'q' }, null);

    expect(result).toBe('first block\nsecond block');
  });
});
