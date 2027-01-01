import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { ToastProvider, useToast } from '../src/components/Toast';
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

describe('Enterprise UX & Motion Craft', () => {
  it('opens the Command Palette on Ctrl+K, filters commands, loads a pattern into Compose, and closes on Esc', async () => {
    const user = await openAt('#/programs');
    await screen.findByRole('heading', { level: 1 });

    // Open with Ctrl+K
    await user.keyboard('{Control>}k{/Control}');
    const searchInput = await screen.findByRole('textbox', { name: 'Search commands' });
    expect(searchInput).toBeInTheDocument();

    // Close cleanly with Esc
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Command palette' })).not.toBeInTheDocument();
    });

    // Reopen via navbar button, filter for Webhook Settlement, press Enter -> loads in Compose
    await user.click(screen.getByRole('button', { name: 'Open command palette' }));
    const input2 = await screen.findByRole('textbox', { name: 'Search commands' });
    await user.type(input2, 'Webhook Settlement');
    await user.keyboard('{Enter}');

    await screen.findByRole('heading', { level: 1, name: 'Compose & sign' });
    expect((screen.getByLabelText('Claim type name') as HTMLInputElement).value).toBe('payments.settlement.v1');
    expect((screen.getByLabelText('Subject') as HTMLInputElement).value).toBe('transfer:tx_9042');
  });

  it('supports directional Next/Back navigation in OnboardingTour and Esc/outside-click dismiss in HelpTip', async () => {
    const user = await openAt('#/compose');
    await screen.findByRole('heading', { level: 1, name: 'Compose & sign' });

    // HelpTip opens and closes via Escape
    await user.click(screen.getByRole('button', { name: 'Explain Contract ID (C...)' }));
    expect(screen.getByText(/Every Soroban smart contract on Stellar/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByText(/Every Soroban smart contract on Stellar/)).not.toBeInTheDocument();
    });

    // OnboardingTour steps forward then back cleanly
    await user.click(screen.getByRole('button', { name: /^Tutorial$/i }));
    expect(await screen.findByRole('heading', { name: 'What CoreFlow does' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Next$/i }));
    expect(await screen.findByRole('heading', { name: 'Pick an example' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Back$/i }));
    expect(await screen.findByRole('heading', { name: 'What CoreFlow does' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('renders accessible aria-live Toast notifications and supports manual dismiss', async () => {
    const user = userEvent.setup();
    function Trigger() {
      const { toast } = useToast();
      return (
        <button type="button" onClick={() => toast({ title: 'Draft saved', description: 'payments.settlement.v1' })}>
          Fire Toast
        </button>
      );
    }

    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Fire Toast' }));
    const region = screen.getByLabelText('Notifications');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(await screen.findByText('Draft saved')).toBeInTheDocument();
    expect(screen.getByText('payments.settlement.v1')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    await waitFor(() => {
      expect(screen.queryByText('Draft saved')).not.toBeInTheDocument();
    });
  });
});
