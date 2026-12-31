import { CLI_FROM_REPO_URL } from '../lib/cli';

/** Shown next to `npx @coreflow/cli` commands. Remove once the package is on npm. */
export function CliNpmNote({ className = '' }: { className?: string }) {
  return (
    <p className={`text-xs leading-relaxed ${className}`}>
      <code className="font-mono">@coreflow/cli</code> is not on npm yet (planned for v0.2.0-alpha). Until then,{' '}
      <a href={CLI_FROM_REPO_URL} target="_blank" rel="noreferrer" className="font-semibold underline">
        run it from the repository
      </a>
      .
    </p>
  );
}
