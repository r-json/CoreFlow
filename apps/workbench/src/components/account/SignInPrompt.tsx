import { useAuth } from '../../auth';
import { Button } from '../kit';

export function SignInPrompt({ title, children }: { title: string; children: string }) {
  const { openSignInModal } = useAuth();
  return (
    <section className="wb-card grid justify-items-start gap-4">
      <div>
        <h2 className="text-xl font-bold tracking-[-0.018em]">{title}</h2>
        <p className="mt-1 max-w-xl text-[var(--text-muted)]">{children}</p>
      </div>
      <Button onClick={openSignInModal}>Sign in</Button>
    </section>
  );
}
