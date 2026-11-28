import { describe, expect, it } from 'vitest';
import { parseRepoInput } from './githubService.ts';

describe('parseRepoInput', () => {
  it('parses owner/repo shorthand', () => {
    expect(parseRepoInput('Suats7/sanal-ofis')).toEqual({
      owner: 'Suats7',
      repo: 'sanal-ofis',
      fullName: 'Suats7/sanal-ofis',
    });
  });

  it('parses full HTTPS GitHub URLs including .git and tree paths', () => {
    expect(parseRepoInput('https://github.com/vitejs/vite.git')).toEqual({
      owner: 'vitejs',
      repo: 'vite',
      fullName: 'vitejs/vite',
    });
    expect(
      parseRepoInput('https://github.com/Suats7/sanal-ofis/tree/main/src?tab=readme')
    ).toEqual({
      owner: 'Suats7',
      repo: 'sanal-ofis',
      fullName: 'Suats7/sanal-ofis',
    });
  });

  it('parses git@github.com SSH syntax', () => {
    expect(parseRepoInput('git@github.com:Suats7/repoguard.git')).toEqual({
      owner: 'Suats7',
      repo: 'repoguard',
      fullName: 'Suats7/repoguard',
    });
  });

  it('rejects empty, single-segment, or traversal inputs', () => {
    expect(parseRepoInput('')).toBeNull();
    expect(parseRepoInput('just-one-word')).toBeNull();
    expect(parseRepoInput('../secret/repo')).toBeNull();
    expect(parseRepoInput('owner/repo..evil')).toBeNull();
  });
});
