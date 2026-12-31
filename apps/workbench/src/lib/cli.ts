import { REPO_URL } from './data';

/**
 * One-off CLI invocation. Always the scoped package name: the unscoped npm name
 * `coreflow` belongs to an unrelated project that ships its own `coreflow` binary.
 */
export const CLI_NPX = 'npx @coreflow/cli';

/** `create` requires --replay, so the short form without it exits with code 2. */
export const SCAFFOLD_CMD = `${CLI_NPX} create my-app --replay unique-id`;

/** Steps to build and run the CLI from a clone, for as long as it is not on npm. */
export const CLI_FROM_REPO_URL = `${REPO_URL}/tree/main/packages/cli#run-from-the-repository`;
