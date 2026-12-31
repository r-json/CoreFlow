import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { HandoffProvider } from '../src/state';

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

describe('CoreFlow user onboarding, dual Google/Varial auth, guided UX & Protocol 30 Post-Quantum lab', () => {
  it('renders clean dual Google + Varial auth funnel, sign-in modal, and interactive 5-step walkthrough', async () => {
    const user = await openAt('#/');
    await screen.findByRole('heading', { level: 1 });
    expect(document.body.textContent).not.toMatch(/Instant free Stellar address|Free Stellar Address|PAGASA/i);

    // One sign-in button opens a dialog with both the Google and the Varial paths
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const signInDialog = screen.getByRole('dialog');
    expect(signInDialog).toBeInTheDocument();
    expect(screen.getByText(/Sign in to CoreFlow/)).toBeInTheDocument();
    expect(screen.getByText(/single-use SEP-53 message challenge/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Close sign in dialog/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // The 5-step walkthrough lives with the developer tools
    await user.click(
      within(screen.getByRole('navigation', { name: 'Site' })).getByRole('link', { name: 'Developers' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Tutorial' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Account & Stellar Registration/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText(/Select an Application Pattern/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText(/Sign & Verify in Guided Mode/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByRole('heading', { name: /Verify Failure Modes: Break It on Purpose/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(screen.getByText(/Data Authority & Protocol 30 Post-Quantum Lab/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Finish Walkthrough/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('supports Guided/Pro Mode toggle, duration quick presets, and contextual HelpTips in Compose', async () => {
    const user = await openAt('#/compose');
    await screen.findByRole('heading', { level: 1, name: 'Compose & sign' });

    expect(screen.getByText(/Pre-populated with a realistic Soroban attestation pattern/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '1 hour' }));
    expect((screen.getByLabelText('Valid for (seconds)') as HTMLInputElement).value).toBe('3600');

    await user.click(screen.getByRole('button', { name: 'Explain Contract ID (C...)' }));
    expect(screen.getByText(/Every Soroban smart contract on Stellar/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pro Mode' }));
    expect(screen.queryByText(/Pre-populated with a realistic Soroban attestation pattern/)).not.toBeInTheDocument();
  });

  it('renders Workspace with Setup Checklist and runs live in-browser ML-DSA-65 Post-Quantum verification in Account', async () => {
    const user = await openAt('#/workspace');
    await screen.findByRole('heading', { level: 1, name: /Workspace/ });
    expect(screen.getByText(/Setup Checklist/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open Interactive ML-DSA-65 Lab/i }));
    await screen.findByRole('heading', { level: 1, name: 'Settings' });

    await user.click(screen.getByRole('tab', { name: /Post-Quantum \(Protocol 30\)/i }));
    await user.click(screen.getByRole('button', { name: /Generate ML-DSA-65 Keypair & Run Live Verification/i }));

    expect(await screen.findByText(/PASSED \(3309 bytes/)).toBeInTheDocument();
    expect(screen.getAllByText(/REJECTED \(PASS\)/)).toHaveLength(2);
    expect(screen.getByText(/Public Key \(1952 B\)/)).toBeInTheDocument();
  });
});
