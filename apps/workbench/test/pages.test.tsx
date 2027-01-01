import { existsSync } from 'node:fs';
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

const LANDING_TITLE = 'Let your contract trust the real world.';

describe('navigation', () => {
  it('marks the current page in the sidebar, and Developers in the phone tabs', async () => {
    const user = await openAt('#/programs');
    await page('Programs');
    const main = screen.getByRole('navigation', { name: 'Main' });
    expect(within(main).getByRole('link', { name: 'Programs' })).toHaveAttribute('aria-current', 'page');
    await user.click(within(main).getByRole('link', { name: 'Developers' }));
    await page('Developers');
    await user.click(within(main).getByRole('link', { name: 'Error codes' }));
    await page('Error codes');
    const current = (nav: string) =>
      within(screen.getByRole('navigation', { name: nav }))
        .getAllByRole('link')
        .filter((a) => a.getAttribute('aria-current') === 'page')
        .map((a) => a.textContent);
    expect(current('Main')).toEqual(['Error codes']);
    expect(current('Developer tools')).toEqual(['Error codes']);
    expect(current('Main tabs')).toEqual(['Developers']);
  });

  it('tells Inspect and Compare apart, although they share a page', async () => {
    const user = await openAt('#/developers');
    await page('Developers');
    const main = screen.getByRole('navigation', { name: 'Main' });
    await user.click(within(main).getByRole('link', { name: 'Compare' }));
    await page(/Inspect/);
    expect(within(main).getByRole('link', { name: 'Compare' })).toHaveAttribute('aria-current', 'page');
    expect(within(main).getByRole('link', { name: 'Inspect' })).not.toHaveAttribute('aria-current');
  });

  it('falls back to the home page for an unknown route', async () => {
    await openAt('#/nope');
    await page(LANDING_TITLE);
  });
});

describe('Home page', () => {
  it('presents the developer toolkit first, and the payout app as an example of it', async () => {
    await openAt('#/');
    await page(LANDING_TITLE);
    expect(screen.getByText(/open-source toolkit for Stellar developers/)).toBeInTheDocument();
    for (const a of screen.getAllByRole('link', { name: 'Start building' }))
      expect(a).toHaveAttribute('href', '#/developers');
    expect(screen.getByRole('heading', { name: 'See it in a scholarship fund.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See when not to use CoreFlow' })).toBeInTheDocument();
  });

  it('pays the people a visitor confirms, once, and says no real money moves', async () => {
    const user = await openAt('#/');
    await page(LANDING_TITLE);
    expect(screen.getByText(/moves no real money/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm 2 and pay 300 USDC' }));
    expect(screen.getByText('Maria Santos, Paolo Reyes were each paid 150 USDC.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try to pay Maria Santos again' }));
    expect(screen.getByText(/Refused\. Maria Santos was already paid in this program/)).toBeInTheDocument();
    expect(screen.getByText('300 USDC waiting, 300 USDC paid')).toBeInTheDocument();
  });

  it('lets a visitor try to fool the contract, and says why each try fails', async () => {
    const user = await openAt('#/');
    await page(LANDING_TITLE);
    const contract = within(screen.getByRole('region', { name: 'What your contract answers' }));
    const answer = contract.getByRole('status');
    expect(answer).toHaveTextContent('Accepted');
    for (const [button, code] of [
      ['Use it again', '1106 ClaimAlreadyUsed'],
      ['Change the order', 'Error(Crypto, InvalidInput)'],
      ['Send it elsewhere', 'Error(Crypto, InvalidInput)'],
      ['Send it late', '1103 ClaimExpired'],
    ] as const) {
      await user.click(contract.getByRole('button', { name: button }));
      expect(answer).toHaveTextContent('Refused');
      expect(answer).toHaveTextContent(code);
      expect(contract.getByRole('button', { name: button })).toHaveAttribute('aria-pressed', 'true');
    }
    await user.click(contract.getByRole('button', { name: 'Use it' }));
    expect(answer).toHaveTextContent('Accepted');
  });

  it('states what does not work yet', async () => {
    await openAt('#/');
    await page(LANDING_TITLE);
    expect(screen.getByText(/needs an independent security audit first, and none has been done/)).toBeInTheDocument();
    // In the status section, and at the foot of every page.
    expect(screen.getAllByText(/unaudited and runs on Stellar Testnet only/)).toHaveLength(2);
  });
});

describe('Programs', () => {
  it('offers the example on every empty page', async () => {
    const user = await openAt('#/report');
    await page('Report');
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    await page('Confirm');
    expect(screen.getByRole('checkbox', { name: /Maria Santos/ })).toBeInTheDocument();
  });

  it('goes from a pasted list to a confirmation, a checked proof and a report', async () => {
    const user = await openAt('#/programs/new');
    await page('New program');
    await user.click(screen.getByRole('button', { name: 'Set aside' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Fix the marked fields');

    await user.type(screen.getByLabelText('Program name'), 'Tuition');
    await user.type(screen.getByLabelText('Who confirms?'), 'San Isidro College');
    await user.type(screen.getByLabelText('What do they confirm? Each person…'), 'is enrolled');
    await user.type(screen.getByLabelText('USDC for each person'), '250.50');
    await user.click(screen.getByLabelText('People'));
    await user.paste('Name\tID\nMia Lim\t2024-01\nLeo Tan\t2024-02\nMia L. Lim\t2024 01');
    expect(screen.getByText(/Mia L\. Lim \(2024 01\)/)).toBeInTheDocument();
    expect(screen.getByText('501 USDC')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Set aside' }));

    await page('Tuition');
    expect(screen.getAllByText('Waiting for proof')).toHaveLength(2);
    await user.click(screen.getByRole('link', { name: 'See what San Isidro College sees' }));

    await page('Confirm');
    await user.click(screen.getByRole('checkbox', { name: /Mia Lim/ }));
    await user.click(screen.getByRole('button', { name: 'Confirm 1 and pay 250.50 USDC' }));
    expect(screen.getByText('Mia Lim was paid 250.50 USDC.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try to pay Mia Lim again' }));
    expect(screen.getByText(/Refused\. Mia Lim was already paid/)).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Open the report' }));
    await page('Report');
    expect(screen.getByText('1 of 2 paid')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Check this proof yourself', hidden: true }));
    await page('Verify');
    expect(screen.getByText('Passes every check that can run off-chain')).toBeInTheDocument();
  });

  it('keeps programs after a reload', async () => {
    const user = await openAt('#/programs');
    await page('Programs');
    await user.click(screen.getByRole('button', { name: 'Try an example' }));
    await page('Tuition support, second semester');
    cleanup();
    await openAt('#/programs');
    await page('Programs');
    expect(screen.getByRole('link', { name: /Tuition support/ })).toBeInTheDocument();
  });

  it('explains a program that is not in this browser, and still opens old links', async () => {
    await openAt('#/programs/missing');
    await page('Program not found');
    cleanup();
    await openAt('#/payments?welcome=1');
    await page('Programs');
  });
});

describe('Research', () => {
  it('says who wrote it, what is unknown, and links the exact code it describes', async () => {
    await openAt('#/research');
    await page(/Who confirms the payment/);
    expect(screen.getByText('Arjay Rosel, independent author')).toBeInTheDocument();
    expect(screen.getByText(/is the founder of CoreFlow/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Limitations' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'GigPay' })).toHaveAttribute(
      'href',
      'https://github.com/MarkAngelGuevarra/gigpay/tree/d2b4c61',
    );
  });
});

describe('Brand', () => {
  it('offers every version as SVG and PNG, and each file exists', async () => {
    await openAt('#/brand');
    await page('CoreFlow brand kit');
    const files = screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => h.startsWith('./brand/'));
    expect(files).toHaveLength(25);
    for (const f of files) expect(existsSync(`public/${f.slice(2)}`), f).toBe(true);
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
