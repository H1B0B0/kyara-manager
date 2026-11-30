import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  kyaraApi: vi.fn(),
  appendJournal: vi.fn().mockResolvedValue(undefined),
  getCardAvailability: vi.fn()
}));

vi.mock('../src/content/api', () => ({ kyaraApi: mocks.kyaraApi }));
vi.mock('../src/content/journal', () => ({ appendJournal: mocks.appendJournal }));
vi.mock('../src/content/safety', () => ({
  getCardAvailability: mocks.getCardAvailability,
  positiveInteger: (val: unknown, label: string) => {
    const n = Number(val);
    if (!Number.isInteger(n) || n <= 0) throw new Error(`${label} invalide`);
  }
}));

import { handleTradeCommand } from '../src/content/trade-commands';

describe('handleTradeCommand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends POST /trades for a valid direct trade when spare >= 1 and enforces >= 1 Chakra on empty want', async () => {
    mocks.getCardAvailability.mockResolvedValue({ spare: 2 });
    mocks.kyaraApi.mockResolvedValue({ trade: { id: 'tr-123', status: 'pending' } });

    const sendResponse = vi.fn();
    await expect(
      handleTradeCommand(
        {
          type: 'km:cmd:trade-create',
          toUserId: 'user-b',
          give: { cards: [{ characterId: 22894, qty: 1 }], chakra: 0 },
          want: { cards: [], chakra: 0 }
        },
        sendResponse
      )
    ).rejects.toThrow('Contre-offre obligatoire');

    const handled = await handleTradeCommand(
      {
        type: 'km:cmd:trade-create',
        toUserId: 'user-b',
        give: { cards: [{ characterId: 22894, qty: 1 }], chakra: 0 },
        want: { cards: [], chakra: 1 },
        label: 'Test'
      },
      sendResponse
    );

    expect(handled).toBe(true);
    expect(mocks.kyaraApi).toHaveBeenCalledWith('/trades', {
      method: 'POST',
      priority: 'high',
      body: {
        toUserId: 'user-b',
        give: { cards: [{ characterId: 22894, qty: 1 }], chakra: 0 },
        want: { cards: [], chakra: 1 }
      }
    });
    expect(sendResponse).toHaveBeenCalledWith({
      ok: true,
      trade: { id: 'tr-123', status: 'pending' },
      tradeId: 'tr-123'
    });
  });

  it('blocks trade creation if card has no free duplicate', async () => {
    mocks.getCardAvailability.mockResolvedValue({ spare: 0 });
    await expect(
      handleTradeCommand(
        {
          type: 'km:cmd:trade-create',
          toUserId: 'user-b',
          give: { cards: [{ characterId: 22894, qty: 1 }], chakra: 0 },
          want: { cards: [{ characterId: 41004, qty: 1 }], chakra: 0 }
        },
        vi.fn()
      )
    ).rejects.toThrow('Aucun doublon libre');
  });

  it('accepts and cancels trades via POST /trades/:id/accept and /cancel', async () => {
    mocks.kyaraApi.mockResolvedValue({ trade: { id: 'tr-123', status: 'accepted' } });
    const res1 = vi.fn();
    await handleTradeCommand({ type: 'km:cmd:trade-accept', tradeId: 'tr-123' }, res1);
    expect(mocks.kyaraApi).toHaveBeenCalledWith('/trades/tr-123/accept', { method: 'POST', priority: 'high' });
    expect(res1).toHaveBeenCalledWith({ ok: true, trade: { id: 'tr-123', status: 'accepted' } });

    const res2 = vi.fn();
    await handleTradeCommand({ type: 'km:cmd:trade-cancel', tradeId: 'tr-123' }, res2);
    expect(mocks.kyaraApi).toHaveBeenCalledWith('/trades/tr-123/cancel', { method: 'POST', priority: 'high' });
    expect(res2).toHaveBeenCalledWith({ ok: true });
  });
});
