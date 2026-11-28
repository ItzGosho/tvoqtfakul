import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type Anthropic from '@anthropic-ai/sdk';
import { Client, setup } from './helpers.js';
import { claudeAssistant, isOfficialUrl, WEB_DOMAINS, type AssistantEngine } from '../src/ai/assistant.js';

/** Фалшив Anthropic клиент: връща подадените отговори един по един и пази заявките. */
function fakeClient(responses: Partial<Anthropic.Message>[]) {
  const requests: Anthropic.MessageCreateParams[] = [];
  const client = {
    messages: {
      create: async (req: Anthropic.MessageCreateParams) => {
        requests.push(structuredClone(req));
        return {
          stop_reason: 'end_turn',
          usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } },
          content: [],
          ...responses.shift(),
        };
      },
    },
  } as unknown as Anthropic;
  return { client, requests };
}

const cite = (url: string, title = 'Страница') => ({
  type: 'web_search_result_location' as const,
  url,
  title,
  cited_text: '…',
  encrypted_index: 'x',
});

const input = { question: 'Кога е приемният изпит по математика в ТУ-София?', history: [], contextLabel: null };

describe('търсене в официалните сайтове', () => {
  it('само официални домейни: университетите, МОН, *.government.bg', () => {
    expect(isOfficialUrl('https://priem.tu-sofia.bg/izpiti')).toBe(true);
    expect(isOfficialUrl('https://neaa.government.bg/x')).toBe(true);
    expect(isOfficialUrl('https://www.uni-sofia.bg/')).toBe(true);
    expect(isOfficialUrl('https://zamatura.eu/x')).toBe(false);
    expect(isOfficialUrl('https://tu-sofia.bg.evil.com/')).toBe(false);
    expect(isOfficialUrl('javascript:alert(1)')).toBe(false);
  });

  it('отговор с цитати → източниците са страниците; неофициалните се изхвърлят', async () => {
    const { client, requests } = fakeClient([
      {
        content: [
          {
            type: 'text',
            text: 'Изпитът е на 12 юли 2026 г.',
            citations: [cite('https://priem.tu-sofia.bg/izpiti', 'Приемни изпити')],
          },
          {
            type: 'text',
            text: ' Записването е онлайн.',
            citations: [cite('https://zamatura.eu/tu'), cite('https://priem.tu-sofia.bg/izpiti')],
          },
        ] as Anthropic.ContentBlock[],
      },
    ]);
    const r = await claudeAssistant({ apiKey: 'x', model: 'claude-sonnet-5-5', client }).searchWeb!(input);
    expect(r).toMatchObject({
      answered: true,
      answer: 'Изпитът е на 12 юли 2026 г. Записването е онлайн.',
      sources: [{ title: 'Приемни изпити', url: 'https://priem.tu-sofia.bg/izpiti' }],
      searches: 1,
    });
    const tool = (requests[0]!.tools as { type: string; allowed_domains?: string[]; max_uses?: number }[])[0]!;
    expect(tool).toMatchObject({ type: 'web_search_20260209', allowed_domains: WEB_DOMAINS, max_uses: 3 });
  });

  it('„НЯМА“ или отговор без официален цитат → няма отговор', async () => {
    const none = fakeClient([
      { content: [{ type: 'text', text: 'НЯМА', citations: null }] as Anthropic.ContentBlock[] },
    ]);
    expect((await claudeAssistant({ apiKey: 'x', model: 'm', client: none.client }).searchWeb!(input)).answered).toBe(
      false,
    );
    const uncited = fakeClient([
      {
        content: [
          { type: 'text', text: 'Мисля, че е през юли.', citations: [cite('https://forum.bg/x')] },
        ] as Anthropic.ContentBlock[],
      },
    ]);
    const r = await claudeAssistant({ apiKey: 'x', model: 'm', client: uncited.client }).searchWeb!(input);
    expect(r).toMatchObject({ answered: false, sources: [] });
  });

  it('pause_turn: продължава хода и събира търсенията и токените', async () => {
    const { client, requests } = fakeClient([
      {
        stop_reason: 'pause_turn',
        content: [{ type: 'text', text: 'Търся…', citations: null }] as Anthropic.ContentBlock[],
      },
      {
        content: [
          { type: 'text', text: ' Таксата е 600 €.', citations: [cite('https://uni-sofia.bg/taksi')] },
        ] as Anthropic.ContentBlock[],
      },
    ]);
    const r = await claudeAssistant({ apiKey: 'x', model: 'claude-sonnet-5-5', client }).searchWeb!(input);
    expect(requests).toHaveLength(2);
    expect(requests[1]!.messages.at(-1)!.role).toBe('assistant');
    expect(r).toMatchObject({ answered: true, searches: 2, usage: { input_tokens: 2000, output_tokens: 200 } });
  });
});

describe('„Попитай“: когато данните ни нямат отговор, търси онлайн', () => {
  const engine: AssistantEngine = {
    name: 'claude',
    async answer() {
      return {
        answered: false,
        answer: '',
        used: [],
        usage: { model: 'claude-sonnet-5-5', input_tokens: 10, output_tokens: 1 },
      };
    },
    async searchWeb({ question }) {
      const usage = { model: 'claude-sonnet-5-5', input_tokens: 5000, output_tokens: 200 };
      if (/луна/.test(question)) return { answered: false, answer: '', sources: [], usage, searches: 2 };
      return {
        answered: true,
        answer: 'Приемният изпит е на 12 юли.',
        sources: [{ title: 'Приемни изпити', url: 'https://priem.tu-sofia.bg/izpiti' }],
        usage,
        searches: 1,
      };
    },
  };
  let env: Awaited<ReturnType<typeof setup>>;
  beforeAll(async () => {
    env = await setup({ assistant: engine });
  });
  afterAll(async () => env.close());

  it('отговорът е от официален сайт, с източник и бележка web', async () => {
    const r = (
      await new Client(env.app).post('/api/assistant/ask', { question: 'Кога е изпитът по математика в ТУ?' })
    ).json();
    expect(r).toMatchObject({
      answered: true,
      web: true,
      answer: 'Приемният изпит е на 12 юли.',
      sources: [{ url: 'https://priem.tu-sofia.bg/izpiti' }],
      escalate: null,
    });
  });

  it('и онлайн няма → „Нямам проверена информация“ и консултант', async () => {
    const r = (await new Client(env.app).post('/api/assistant/ask', { question: 'Има ли луна над СУ?' })).json();
    expect(r).toMatchObject({ answered: false, web: false, sources: [] });
    expect(r.escalate).toBeTruthy();
  });
});
