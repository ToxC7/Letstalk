# Contributing to LetsTalk

Thank you for taking the time to contribute! 🎉

## Ground Rules

- Be respectful and constructive
- One feature / fix per pull request
- Write clear commit messages (see below)
- Test your changes before submitting

## Development Setup

```bash
git clone https://github.com/ToxC7/letstalk.git
cd letstalk
npm install
cp .env.example .env   # fill in your Supabase + TURN keys
npm run dev
```

## Commit Message Convention

We follow **Conventional Commits**:

```
<type>(<scope>): <short description>

[optional body]
[optional footer]
```

| Type | When to use |
|---|---|
| `feat` | New feature |
| `fix` | Bug fix |
| `refactor` | Code change without feature/fix |
| `style` | Formatting, no logic change |
| `docs` | Documentation only |
| `chore` | Build process, deps, config |
| `perf` | Performance improvement |

**Examples:**
```
feat(calls): add group video call support
fix(chat): prevent duplicate messages on reconnect
docs: update TURN server setup instructions
chore: bump supabase-js to v2.102
```

## Pull Request Process

1. Fork → branch from `main`
2. Name your branch: `feat/feature-name` or `fix/bug-description`
3. Keep PRs focused — one concern per PR
4. Update `README.md` if you add new env vars or change setup steps
5. Ensure `npm run lint` passes with zero errors

## Reporting Bugs

Open an issue with:
- Steps to reproduce
- Expected vs. actual behavior
- Browser + OS info
- Screenshot or console output (if applicable)

## Suggesting Features

Open an issue tagged `enhancement` describing:
- The problem you're solving
- Your proposed solution
- Any alternatives you considered

since it is created using vibe coding it can be buggy or unstable
