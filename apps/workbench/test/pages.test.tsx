import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { HandoffProvider } from '../src/state';

beforeEach(() => localStorage.clear());

async function openAt(route: string) {
  window.location.hash = route;
  const user = userEvent.setup();
  render(
    <HandoffProvider>
      <App />
    </HandoffProvider>,
  );
  return user;
}

/** Wait until the page whose title is `title` is shown. */
const page = (title: string | RegExp) => screen.findByRole('heading', { level: 1, name: title });

const LANDING_TITLE = /Hold the money\. Pay when the work is approved\./;

describe('navigation', () => {
  it('marks the current place, and keeps Developers marked inside its tools', async () => {
    const user = await openAt('#/payments');
    await page('Payments');
    const main = screen.getByRole('navigation', { name: 'Main' });
    expect(within(main).getByRole('link', { name: 'Payments' })).toHaveAttribute('aria-current', 'page');
    await user.click(within(main).getByRole('link', { name: 'Developers' }));
    await page('Developers');
    const tools = screen.getByRole('navigation', { name: 'Developer tools' });
    await user.click(within(tools).getByRole('link', { name: 'Error codes' }));
    await page('Error codes');
    expect(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Developers' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(screen.getByRole('navigation', { name: 'Developer tools' })).getByRole('link', { name: 'Error codes' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('falls back to the home page for an unknown route', async () => {
    await openAt('#/nope');
    await page(LANDING_TITLE);
  });
});

describe('Home page', () => {
  it('lets a visitor approve every stage of the example, and says no money moves', async () => {
    const user = await openAt('#/');
    await page(LANDING_TITLE);
    expect(screen.getByText(/no money moves/)).toBeInTheDocument();
    for (const amount of ['400', '600', '200']) {
      await user.click(screen.getByRole('button', { name: `Approve and pay ${amount} USDC` }));
    }
    expect(screen.getByText('All done. Jomar Cruz was paid 1,200 USDC.')).toBeInTheDocument();
    expect(screen.getAllByText('Paid')).toHaveLength(3);
  });

  it('states what does not work yet', async () => {
    await openAt('#/');
    await page(LANDING_TITLE);
    expect(screen.getByText(/independent security audit, which has not been done/)).toBeInTheDocument();
    expect(screen.getByText(/unaudited and runs on Stellar Testnet only/)).toBeInTheDocument();
  });
});

describe('Payments', () => {
  it('goes from a new payment to an approval, a checked proof and an activity entry', async () => {
    const user = await openAt('#/payments/new');
    await page('New payment');
    await user.click(screen.getByRole('button', { name: 'Set aside' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Fix the marked fields');

    await user.type(screen.getByLabelText('What is it for?'), 'Logo');
    await user.type(screen.getByLabelText('Who gets paid?'), 'Mia');
    await user.type(screen.getByLabelText('Who approves the work?'), 'mia');
    expect(screen.getByText('The person being paid cannot approve their own work.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Who approves the work?'));
    await user.type(screen.getByLabelText('Who approves the work?'), 'Leo');
    await user.type(screen.getByLabelText('USDC'), '250.50');
    await user.click(screen.getByRole('button', { name: 'Set aside' }));

    await page('Logo');
    expect(screen.getByText('Waiting for approval')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'See what Leo sees' }));

    await page('Approvals');
    await user.click(screen.getByRole('button', { name: 'Approve and pay 250.50 USDC' }));
    expect(screen.getByText('Mia was paid 250.50 USDC.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve and pay/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Check this proof yourself', hidden: true }));
    await page('Verify');
    expect(screen.getByText('Passes every check that can run off-chain')).toBeInTheDocument();

    act(() => {
      window.location.hash = '#/activity';
    });
    await page('Activity');
    expect(screen.getByText(/approved by Leo, Mia paid/)).toBeInTheDocument();
  });

  it('keeps payments after a reload', async () => {
    const user = await openAt('#/payments');
    await page('Payments');
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    await page('Website redesign');
    cleanup();
    await openAt('#/payments');
    await page('Payments');
    expect(screen.getByRole('link', { name: /Website redesign/ })).toBeInTheDocument();
  });

  it('explains a payment that is not in this browser', async () => {
    await openAt('#/payments/missing');
    await page('Payment not found');
  });
});

describe('Developers', () => {
  it('shows real commands and says the CLI is not on npm yet', async () => {
    const user = await openAt('#/developers');
    await page('Developers');
    expect(screen.getByText(/The CLI has 9 commands/)).toBeInTheDocument();
    expect(screen.getByText('npx @coreflow/cli create my-app --replay unique-id')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'run it from the repository' })).toHaveAttribute(
      'href',
      'https://github.com/r-json/CoreFlow/tree/main/packages/cli#run-from-the-repository',
    );
    expect(screen.getByText('Exit 0')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try an expired claim' }));
    expect(screen.getByText('Exit 1')).toBeInTheDocument();
    expect(screen.getByText(/ClaimExpired \(#1103\)/)).toBeInTheDocument();
  });
});

describe('Compose & sign', () => {
  it('signs the default claim with a throwaway key and passes the off-chain checks', async () => {
    await openAt('#/compose');
    await page('Compose & sign');
    expect(screen.getByText('Passes the off-chain checks now')).toBeInTheDocument();
    expect(screen.getByLabelText('Preimage (256 bytes)').textContent).toMatch(/^4346434c0001cee0 /);
    expect(screen.getByLabelText('Claim JSON').textContent).toContain('"claim_type": "e7a325a9');
  });

  it('shows the contract error a zero lifetime would cause', async () => {
    const user = await openAt('#/compose');
    await page('Compose & sign');
    const lifetime = screen.getByLabelText('Valid for (seconds)');
    await user.clear(lifetime);
    await user.type(lifetime, '0');
    expect(await screen.findByText('Fails InvalidWindow')).toBeInTheDocument();
  });

  it('validates fields inline and never asks for a secret key', async () => {
    const user = await openAt('#/compose');
    await page('Compose & sign');
    const contract = screen.getByLabelText('Verifying contract ID');
    await user.clear(contract);
    await user.type(contract, 'CNOTACONTRACT');
    expect(contract).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getAllByText(/Enter a valid contract address/).length).toBeGreaterThan(0);
    await user.click(screen.getByLabelText(/My own issuer/));
    expect(screen.getByLabelText('Issuer public key')).toBeInTheDocument();
    expect(screen.queryByLabelText(/secret/i)).toBeNull();
  });

  it('runs all 1-click Break It on Purpose attack simulations and updates the live pipeline & CLI output', async () => {
    const user = await openAt('#/compose');
    await page('Compose & sign');

    await user.click(screen.getByRole('button', { name: 'Simulate Replay (1106)' }));
    expect(screen.getByTestId('pipeline-step-replay')).toHaveAttribute('data-state', 'fail');
    expect(screen.getByText(/Blocked at Step 4: 1106 · ClaimAlreadyUsed/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tamper 1 Byte' }));
    expect(screen.getByTestId('pipeline-step-signature')).toHaveAttribute('data-state', 'fail');
    expect(screen.getByText(/Byte 150 Tampered/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Wrong Contract Binding' }));
    expect(screen.getByTestId('pipeline-step-binding')).toHaveAttribute('data-state', 'fail');
    expect(screen.getByText(/Cross-Contract Replay Prevented/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Expire Window' }));
    expect(screen.getByTestId('pipeline-step-window')).toHaveAttribute('data-state', 'fail');
    expect(screen.getByText(/Blocked at Step 3: 1103 · ClaimExpired/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'CLI Equivalent' }));
    expect(screen.getByLabelText('@coreflow/cli · explain').textContent).toContain('npx @coreflow/cli explain 1103');

    await user.click(screen.getByRole('button', { name: 'Copy inspect' }));
    const copied = await navigator.clipboard.readText();
    expect(copied).toMatch(/^npx @coreflow\/cli inspect \\\n {2}[0-9a-f]{512} \\\n/);
    expect(copied).toBe(screen.getByLabelText('@coreflow/cli · inspect').textContent);

    await user.click(screen.getByRole('tab', { name: 'JSON Output' }));
    expect(screen.getByLabelText('coreflow verify --json output').textContent).toContain('"ClaimExpired"');

    await user.click(screen.getByRole('button', { name: 'Verify Clean Claim' }));
    expect(screen.getByText('Passes the off-chain checks now')).toBeInTheDocument();
  });

  it('hands the signed claim to Verify, which passes it', async () => {
    const user = await openAt('#/compose');
    await page('Compose & sign');
    await user.click(screen.getByRole('button', { name: 'Open in Verify' }));
    await page('Verify');
    expect(screen.getByText('Loaded from Compose & sign')).toBeInTheDocument();
    expect(screen.getByText('Passes every check that can run off-chain')).toBeInTheDocument();
  });
});

describe('Verify', () => {
  it('stops an expired vector at step 3 with contract error 1103', async () => {
    const user = await openAt('#/verify');
    await page('Verify');
    await user.selectOptions(screen.getByLabelText('Load an example'), 'expired');
    await user.click(screen.getByRole('button', { name: 'Load' }));
    expect(await screen.findByText('Fails at step 3: ClaimExpired')).toBeInTheDocument();
    expect(screen.getByText(/On-chain this is error 1103/)).toBeInTheDocument();
  });

  it('reports a bad signature as an aborted transaction once re-run', async () => {
    const user = await openAt('#/verify');
    await page('Verify');
    const sig = screen.getByLabelText('Signature');
    const original = (sig as HTMLTextAreaElement).value;
    await user.clear(sig);
    await user.type(sig, `${original.slice(0, -2)}${original.endsWith('00') ? 'ff' : '00'}`);
    expect(screen.getByText(/Inputs changed/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Fails at step 6: InvalidSignature')).toBeInTheDocument();
    expect(screen.getByText(/no error number: the host aborts the whole transaction/)).toBeInTheDocument();
  });

  it('points at the field when the claim JSON is malformed', async () => {
    const user = await openAt('#/verify');
    await page('Verify');
    const box = screen.getByLabelText('Claim JSON');
    await user.clear(box);
    await user.type(box, '{{"claimType": 1}');
    await user.click(screen.getByRole('button', { name: 'Verify' }));
    expect(await screen.findByText('Fix the input before it can be verified')).toBeInTheDocument();
    expect(box).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Inspect & diff', () => {
  it('shows a matching signature, then pinpoints a flipped bit', async () => {
    const user = await openAt('#/inspect');
    await page('Inspect & diff');
    expect(screen.getByText('The signature matches these bytes')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Flip one bit in the subject' }));
    expect(await screen.findByText('The signature does not match these bytes')).toBeInTheDocument();
    expect(screen.getByText('1 field differ')).toBeInTheDocument();
    const differences = screen.getByRole('table', { name: 'Fields that differ between the two preimages' });
    expect(within(differences).getByText('subject')).toBeInTheDocument();
  });

  it('rejects input that is not 256 bytes', async () => {
    const user = await openAt('#/inspect');
    await page('Inspect & diff');
    const box = screen.getByLabelText('Preimage (hex)');
    await user.clear(box);
    await user.type(box, 'abcd');
    expect(screen.getByText(/must be 256 bytes/)).toBeInTheDocument();
  });
});

describe('reference pages', () => {
  it('runs all test vectors in the browser', async () => {
    await openAt('#/vectors');
    await page('Test vectors');
    expect(screen.getByRole('heading', { name: '16 of 16 vectors pass' })).toBeInTheDocument();
  });

  it('checks another implementation against a vector', async () => {
    const user = await openAt('#/vectors');
    await page('Test vectors');
    const theirs = screen.getByLabelText('Your preimage (hex)');
    await user.click(theirs);
    await user.paste('00'.repeat(256));
    expect(await screen.findByText(/Your preimage differs in \d+ fields/)).toBeInTheDocument();
  });

  it('looks up an error pasted from stellar-cli', async () => {
    const user = await openAt('#/errors');
    await page('Error codes');
    await user.click(screen.getByLabelText('Error text or code'));
    await user.paste('error: transaction simulation failed: HostError: Error(Contract, #1106)');
    expect(await screen.findByText('1106 ClaimAlreadyUsed')).toBeInTheDocument();
  });

  it('re-verifies each recorded Testnet run offline', async () => {
    await openAt('#/evidence');
    await page('Testnet evidence');
    expect(screen.getAllByText('Rebuilt preimage is byte-identical to the recorded one')).toHaveLength(3);
    expect(screen.getAllByText(/Signature verifies for this contract on Testnet/)).toHaveLength(3);
    expect(screen.getAllByText(/Refused with 1106 ClaimAlreadyUsed/)).toHaveLength(3);
  });
});

describe('theme', () => {
  it('applies an explicit theme, then follows the device again', async () => {
    const user = await openAt('#/');
    await page(LANDING_TITLE);
    await user.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await user.click(screen.getByRole('button', { name: 'System' }));
    await act(async () => {});
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
