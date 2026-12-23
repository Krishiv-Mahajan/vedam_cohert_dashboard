/**
 * Keeps repository classification history requests from overwriting newer state.
 *
 * Each repository has its own counter. A request takes a token when it starts,
 * and may only write state while its token is still the repository's current
 * one. A page-zero reload or a reclassification takes a new token, which makes
 * every request already in flight for that repository stale, and a response
 * that arrives after a newer one is dropped instead of being applied.
 *
 * Counters are per repository, so one repository's reload never discards
 * another repository's in-flight page (Issue #19).
 */
export interface HistoryRequestGuard {
  /** Starts a request for this repository and returns the token it owns. */
  begin(repositoryId: string): number;
  /** True while this token is the repository's current request. */
  isCurrent(repositoryId: string, token: number): boolean;
  /** The token a repository is on, for diagnostics and tests. */
  current(repositoryId: string): number;
}

export function createHistoryRequestGuard(): HistoryRequestGuard {
  const tokens = new Map<string, number>();

  return {
    begin(repositoryId) {
      const token = (tokens.get(repositoryId) ?? 0) + 1;
      tokens.set(repositoryId, token);
      return token;
    },
    isCurrent(repositoryId, token) {
      return tokens.get(repositoryId) === token;
    },
    current(repositoryId) {
      return tokens.get(repositoryId) ?? 0;
    },
  };
}
