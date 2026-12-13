/**
 * Minimal GitHub REST client for the data repository: refs, trees, blobs, commits.
 * Uses plain fetch with a fine-grained token stored on this device only.
 */

export interface TreeEntry {
  path: string;
  sha: string;
  type: 'blob' | 'tree' | 'commit';
  mode: string;
}

export interface NewTreeEntry {
  path: string;
  mode: '100644';
  type: 'blob';
  sha: string;
}

/** The operations sync needs; a fake implements the same interface in tests. */
export interface GitHubApi {
  headSha(): Promise<string>;
  commitTree(commitSha: string): Promise<string>;
  tree(treeSha: string): Promise<TreeEntry[]>;
  blobText(sha: string): Promise<string>;
  createBlob(text: string): Promise<string>;
  createTree(baseTree: string, entries: NewTreeEntry[]): Promise<string>;
  createCommit(message: string, tree: string, parent: string): Promise<string>;
  /** Move the branch to `sha` without force. Returns false when the branch moved meanwhile. */
  updateHead(sha: string): Promise<boolean>;
}

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'GitHubError';
  }
}

export interface RepoConfig {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

/** "owner/name" → parts; tolerates a pasted github.com URL. */
export function parseRepo(s: string): { owner: string; repo: string } | null {
  const m = s
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '')
    .match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  return m ? { owner: m[1]!, repo: m[2]! } : null;
}

function b64ToText(b64: string): string {
  const bin = atob(b64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export class RestGitHub implements GitHubApi {
  private readonly base: string;

  constructor(
    private readonly cfg: RepoConfig,
    private readonly fetchImpl: typeof fetch = (...a) => fetch(...a),
  ) {
    this.base = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  }

  private async call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
    const res = await this.fetchImpl(`${this.base}${path}`, {
      method: init?.method ?? 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.cfg.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
    });
    if (!res.ok) {
      let detail = '';
      try {
        detail = ((await res.json()) as { message?: string }).message ?? '';
      } catch {
        /* no body */
      }
      throw new GitHubError(explain(res.status, detail, this.cfg), res.status);
    }
    return (await res.json()) as T;
  }

  async headSha(): Promise<string> {
    const r = await this.call<{ object: { sha: string } }>(`/git/ref/heads/${encodeURIComponent(this.cfg.branch)}`);
    return r.object.sha;
  }

  async commitTree(commitSha: string): Promise<string> {
    const r = await this.call<{ tree: { sha: string } }>(`/git/commits/${commitSha}`);
    return r.tree.sha;
  }

  async tree(treeSha: string): Promise<TreeEntry[]> {
    const r = await this.call<{ tree: TreeEntry[]; truncated: boolean }>(`/git/trees/${treeSha}?recursive=1`);
    if (r.truncated) throw new GitHubError('The data repository is too large to list in one request.', 0);
    return r.tree;
  }

  async blobText(sha: string): Promise<string> {
    const r = await this.call<{ content: string; encoding: string }>(`/git/blobs/${sha}`);
    return r.encoding === 'base64' ? b64ToText(r.content) : r.content;
  }

  async createBlob(text: string): Promise<string> {
    const r = await this.call<{ sha: string }>('/git/blobs', { method: 'POST', body: { content: text, encoding: 'utf-8' } });
    return r.sha;
  }

  async createTree(baseTree: string, entries: NewTreeEntry[]): Promise<string> {
    const r = await this.call<{ sha: string }>('/git/trees', { method: 'POST', body: { base_tree: baseTree, tree: entries } });
    return r.sha;
  }

  async createCommit(message: string, tree: string, parent: string): Promise<string> {
    const r = await this.call<{ sha: string }>('/git/commits', { method: 'POST', body: { message, tree, parents: [parent] } });
    return r.sha;
  }

  async updateHead(sha: string): Promise<boolean> {
    try {
      await this.call(`/git/refs/heads/${encodeURIComponent(this.cfg.branch)}`, { method: 'PATCH', body: { sha, force: false } });
      return true;
    } catch (e) {
      // 422 "Update is not a fast forward": main moved since we read it.
      if (e instanceof GitHubError && (e.status === 422 || e.status === 409)) return false;
      throw e;
    }
  }
}

function explain(status: number, detail: string, cfg: RepoConfig): string {
  if (status === 401) return 'GitHub rejected the token. It may have expired or been revoked; paste a new one in Settings.';
  if (status === 403 && /rate limit/i.test(detail)) return 'GitHub rate limit reached. Try again in a few minutes.';
  if (status === 403) return `The token cannot write to ${cfg.owner}/${cfg.repo}. Give it Contents: read and write on that repository.`;
  if (status === 404) return `Repository ${cfg.owner}/${cfg.repo} (branch ${cfg.branch}) was not found, or the token has no access to it.`;
  if (status === 409 && /empty/i.test(detail)) return `${cfg.owner}/${cfg.repo} is empty. Add a README on GitHub first.`;
  return `GitHub error ${status}${detail ? `: ${detail}` : ''}`;
}
