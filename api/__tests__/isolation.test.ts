import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as account from '../account/index.js';
import * as session from '../auth/session.js';
import * as drafts from '../drafts/index.js';
import type { PlatformDb } from '../_lib/db/client.js';
import { platformClaimDrafts, platformWallets } from '../_lib/db/schema.js';
import { send, signUp, startPlatform } from './_harness.js';

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

describe('One account cannot reach another', () => {
  let db: PlatformDb;
  let stop: () => Promise<void>;
  beforeAll(async () => {
    ({ db, stop } = await startPlatform());
  });
  beforeEach(() => void vi.spyOn(console, 'info').mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());
  afterAll(() => stop());

  const draft = {
    title: 'Owner only',
    claimTypeName: 'demo.kyc',
    subject: 'subject',
    payload: 'owner-payload',
    contractId: `C${'A'.repeat(55)}`,
  };
  async function ownerWithDraft() {
    const owner = await signUp();
    const res = await drafts.POST(send('POST', '/api/drafts', draft, { cookie: owner.cookie }));
    return { owner, id: ((await res.json()) as { draft: { id: string } }).draft.id };
  }

  it('hides drafts, and answers as if they did not exist', async () => {
    const { id } = await ownerWithDraft();
    const other = { cookie: (await signUp()).cookie };

    const list = await drafts.GET(send('GET', '/api/drafts', undefined, other));
    expect(((await list.json()) as { drafts: unknown[] }).drafts).toEqual([]);

    const missing = await drafts.PATCH(send('PATCH', '/api/drafts', { id: 'drf_missing', title: 'Taken' }, other));
    const answers = [
      await drafts.PATCH(send('PATCH', '/api/drafts', { id, title: 'Taken' }, other)),
      await drafts.DELETE(send('DELETE', '/api/drafts', { id }, other)),
      await drafts.DELETE(send('DELETE', `/api/drafts?id=${id}`, undefined, other)),
    ];
    const notFound = await missing.json();
    for (const res of answers) {
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual(notFound);
    }
    const [kept] = await db.select().from(platformClaimDrafts).where(eq(platformClaimDrafts.id, id));
    expect(kept!.title).toBe('Owner only');
  });

  it('keeps them out of the session reply and the data export', async () => {
    const { owner, id } = await ownerWithDraft();
    const cookie = (await signUp()).cookie;
    const replies = [
      await session.GET(send('GET', '/api/auth/session', undefined, { cookie })),
      await account.GET(send('GET', '/api/account', undefined, { cookie })),
      await account.GET(send('GET', '/api/account?export=1', undefined, { cookie })),
    ];
    for (const res of replies) {
      expect(res.status).toBe(200);
      const text = await res.text();
      for (const secret of [id, owner.user.id, owner.user.email!, owner.wallet.publicKey]) expect(text).not.toContain(secret);
    }
  });

  it('cannot remove a linked wallet that belongs to someone else', async () => {
    const owner = await signUp();
    const linked = { ...owner.wallet, id: 'wal_linked', publicKey: `G${'B'.repeat(55)}`, isPrimary: false, signupTxHash: null };
    await db.insert(platformWallets).values(linked);
    const body = { unlinkExternalWalletId: linked.id };

    await account.PATCH(send('PATCH', '/api/account', body, { cookie: (await signUp()).cookie }));
    expect(await db.select().from(platformWallets).where(eq(platformWallets.id, linked.id))).toHaveLength(1);

    await account.PATCH(send('PATCH', '/api/account', body, { cookie: owner.cookie }));
    expect(await db.select().from(platformWallets).where(eq(platformWallets.id, linked.id))).toHaveLength(0);
  });

  it('erases only the person who asked', async () => {
    const { owner, id } = await ownerWithDraft();
    const { cookie } = await signUp();
    const erase = (body: object) => account.DELETE(send('DELETE', '/api/account', body, { cookie }));
    expect((await erase({ confirmation: 'DELETE', userId: owner.user.id })).status).toBe(400);
    expect((await erase({ confirmation: 'DELETE' })).status).toBe(200);
    expect(await session.GET(send('GET', '/api/auth/session', undefined, { cookie: owner.cookie })).then((r) => r.text())).toContain(
      owner.user.id,
    );
    expect(await db.select().from(platformClaimDrafts).where(eq(platformClaimDrafts.id, id))).toHaveLength(1);
  });
});
