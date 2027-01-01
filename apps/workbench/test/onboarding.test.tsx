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

describe('First visit', () => {
  it('offers Google and Varial, and a five-step tutorial', async () => {
    const user = await openAt('#/');
    await screen.findByRole('heading', { level: 1 });
    expect(document.body.textContent).not.toMatch(/Instant free Stellar address|Free Stellar Address|PAGASA/i);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    const signIn = screen.getByRole('dialog', { name: 'Sign in to CoreFlow' });
    expect(within(signIn).getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(within(signIn).getByRole('button', { name: 'Continue with Varial' })).toBeInTheDocument();
    expect(within(signIn).getByText(/It cannot move funds/)).toBeInTheDocument();
    await user.click(within(signIn).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(
      within(screen.getByRole('navigation', { name: 'Site' })).getByRole('link', { name: 'Developers' }),
    );
    await user.click(await screen.findByRole('button', { name: 'Tutorial' }));
    const tutorial = screen.getByRole('dialog', { name: 'Tutorial' });
    const steps = [
      'What CoreFlow does',
      'Pick an example',
      'Sign and verify a claim',
      'Try to break it',
      'Start building',
    ];
    for (const [i, title] of steps.entries()) {
      expect(within(tutorial).getByRole('heading', { name: title })).toBeInTheDocument();
      expect(within(tutorial).getByText(`Step ${i + 1} of 5`)).toBeInTheDocument();
      await user.click(within(tutorial).getByRole('button', { name: i < 4 ? 'Next' : 'Finish' }));
    }
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('supports Guided/Pro Mode toggle, duration quick presets, and contextual HelpTips in Compose', async () => {
    const user = await openAt('#/compose');
    await screen.findByRole('heading', { level: 1, name: 'Compose & sign' });

    expect(screen.getByText(/signed with a temporary key that stays in this tab/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '1 hour' }));
    expect((screen.getByLabelText('Valid for (seconds)') as HTMLInputElement).value).toBe('3600');

    await user.click(screen.getByRole('button', { name: 'Explain Contract ID (C...)' }));
    expect(screen.getByText(/Every Soroban smart contract on Stellar/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pro Mode' }));
    expect(screen.queryByText(/signed with a temporary key that stays in this tab/)).not.toBeInTheDocument();
  });

  it('leads from Workspace to the post-quantum lab, which really signs and checks', async () => {
    const user = await openAt('#/workspace');
    await screen.findByRole('heading', { level: 1, name: 'Workspace' });
    expect(screen.getByRole('heading', { name: 'First steps' })).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: /Post-quantum lab/ }));
    await screen.findByRole('heading', { level: 1, name: 'Settings' });
    await user.click(screen.getByRole('button', { name: 'Create a key and test it' }));
    expect(await screen.findByText('Valid signature accepted')).toBeInTheDocument();
    expect(screen.getByText('Changed message refused')).toBeInTheDocument();
    expect(screen.getByText('Different context refused')).toBeInTheDocument();
    expect(screen.getByText('3,309 bytes')).toBeInTheDocument();
    expect(screen.getByText('1,952 bytes')).toBeInTheDocument();
  });
});
