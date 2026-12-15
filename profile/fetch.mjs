// Reads my public GitHub data with the GraphQL API and saves profile/data/github.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set: skipping the fetch. The cards will use sample data.');
  process.exit(0);
}
const cfg = JSON.parse(await readFile(path.join(here, 'config.json'), 'utf8'));
const login = cfg.username;

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(`GitHub API: ${res.status} ${JSON.stringify(body.errors ?? body)}`);
  return body.data;
}

const USER = `query($login: String!) {
  user(login: $login) {
    login
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

// Public repos only, so local runs and the daily Action show the same numbers.
const REPOS = `query($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
      }
    }
  }
}`;

const { user } = await gql(USER, { login });
if (!user) throw new Error(`No GitHub user called ${login}`);

let after = null, repoCount = 0, stars = 0;
const sizes = new Map();
do {
  const { user: u } = await gql(REPOS, { login, after });
  const r = u.repositories;
  repoCount = r.totalCount;
  for (const repo of r.nodes) {
    stars += repo.stargazerCount;
    for (const e of repo.languages.edges) sizes.set(e.node.name, (sizes.get(e.node.name) ?? 0) + e.size);
  }
  after = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
} while (after);

const cc = user.contributionsCollection;
const calendar = cc.contributionCalendar.weeks
  .flatMap((w) => w.contributionDays)
  .map((d) => ({ date: d.date, count: d.contributionCount, level: d.contributionLevel }));

const out = {
  login: user.login,
  fetchedAt: new Date().toISOString().slice(0, 10),
  stats: {
    commits: cc.totalCommitContributions,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars,
    repos: repoCount,
    followers: user.followers.totalCount,
  },
  languages: [...sizes].map(([name, size]) => ({ name, size })),
  totalContributions: cc.contributionCalendar.totalContributions,
  calendar,
};

await mkdir(path.join(here, 'data'), { recursive: true });
await writeFile(path.join(here, 'data', 'github.json'), JSON.stringify(out, null, 2));
console.log(
  `Saved profile/data/github.json: ${out.totalContributions} contributions, ${out.stats.commits} commits, ${repoCount} public repos, ${sizes.size} languages`
);
