import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const WEB_TSCONFIG = path.join(REPO_ROOT, 'apps/web/tsconfig.json');
const TSX_BIN = path.join(REPO_ROOT, 'node_modules/.bin/tsx');

interface BudgetCheckResult {
  budget: number;
  stopArtifactIds: string[];
  unfitMustSeeIds: string[];
  unfitMustSeeNames: string[];
  mustSeeIds: string[];
  missingMustSees: string[];
  totalMinutes: number;
  walkMinutes: number;
  lookMinutes: number;
}

interface ReplanCheckResult {
  tutInStops: boolean;
  tutMustSeeFlag: boolean;
  tutInUnfit: boolean;
  changeCount: number;
}

function runWebRoutingCheck<T>(script: string): T {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'gem-mustsee-'));
  const filePath = path.join(dir, 'check.ts');
  try {
    writeFileSync(filePath, script, 'utf8');
    const stdout = execFileSync(
      TSX_BIN,
      ['--tsconfig', WEB_TSCONFIG, filePath],
      {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      },
    );
    return JSON.parse(stdout.trim()) as T;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('Web engine must-see invariant (never silently dropped)', () => {
  it('keeps every must-see artifact either in the route or named in unfitMustSees across 30, 45, 60, 90, and 120 minute budgets', () => {
    const script = `
      import { generateScenicRoute } from '${REPO_ROOT}/apps/web/src/lib/routing';
      import { resolveCrowdSnapshot } from '${REPO_ROOT}/apps/web/src/lib/crowd';
      import { SEED_ARTIFACTS } from '${REPO_ROOT}/apps/web/src/data/seed';

      async function run() {
        const crowd = await resolveCrowdSnapshot({
          useMock: true,
          simulateCongestion: false,
          simulateLive503: false,
        });
        const mustSeeIds = SEED_ARTIFACTS.filter((a) => a.mustSee).map((a) => a.id);
        const budgets = [30, 45, 60, 90, 120];
        const results = budgets.map((budget) => {
          const visitor = {
            id: 'vis-mustsee-' + budget,
            theme: 'limestone',
            engagement: 'curious',
            interests: ['royalty', 'highlights'],
            needs: [],
            timeAvailableMinutes: budget,
            groupType: 'solo',
            isReturning: false,
            points: 0,
            level: 'old-kingdom',
            createdAt: '2026-12-10T10:30:00.000Z',
          };
          const { route } = generateScenicRoute({
            visitor,
            crowd,
            startTimeMinutes: 10 * 60 + 30,
          });
          const stopArtifactIds = route.stops.map((s) => s.artifactId);
          const unfitMustSeeIds = (route.unfitMustSees ?? []).map((u) => u.artifactId);
          const unfitMustSeeNames = (route.unfitMustSees ?? []).map((u) => u.artifactName);
          const accounted = new Set([...stopArtifactIds, ...unfitMustSeeIds]);
          const missingMustSees = mustSeeIds.filter((id) => !accounted.has(id));
          return {
            budget,
            stopArtifactIds,
            unfitMustSeeIds,
            unfitMustSeeNames,
            mustSeeIds,
            missingMustSees,
            totalMinutes: route.totalMinutes,
            walkMinutes: route.walkMinutes ?? 0,
            lookMinutes: route.lookMinutes ?? 0,
          };
        });
        console.log(JSON.stringify(results));
      }
      run();
    `;

    const results = runWebRoutingCheck<BudgetCheckResult[]>(script);
    assert.equal(results.length, 5);

    for (const row of results) {
      assert.ok(row.mustSeeIds.length > 0, 'Seed must define at least one must-see artifact');
      assert.deepEqual(
        row.missingMustSees,
        [],
        `Budget ${row.budget}m silently dropped must-see artifacts: ${row.missingMustSees.join(', ')}`,
      );
      assert.equal(
        row.walkMinutes + row.lookMinutes,
        row.totalMinutes,
        `Budget ${row.budget}m walk + look must equal total minutes`,
      );
    }
  });

  it('explicitly protects or reports Tutankhamun during a 30-minute replan', () => {
    const script = `
      import { generateScenicRoute, replanRouteFromPrompt } from '${REPO_ROOT}/apps/web/src/lib/routing';
      import { resolveCrowdSnapshot } from '${REPO_ROOT}/apps/web/src/lib/crowd';

      async function run() {
        const crowd = await resolveCrowdSnapshot({
          useMock: true,
          simulateCongestion: false,
          simulateLive503: false,
        });
        const visitor = {
          id: 'vis-replan-30',
          theme: 'limestone',
          engagement: 'curious',
          interests: ['royalty', 'highlights'],
          needs: [],
          timeAvailableMinutes: 120,
          groupType: 'solo',
          isReturning: false,
          points: 0,
          level: 'old-kingdom',
          createdAt: '2026-12-10T10:30:00.000Z',
        };
        const { route: initial } = generateScenicRoute({
          visitor,
          crowd,
          startTimeMinutes: 10 * 60 + 30,
        });
        const replanned = replanRouteFromPrompt({
          visitor,
          currentRoute: initial,
          crowd,
          prompt: 'I only have 30 minutes left',
          completedArtifactIds: [],
        });
        const tutStop = replanned.route.stops.find((s) => s.artifactId === 'art-tut-mask');
        const tutInUnfit = (replanned.route.unfitMustSees ?? []).some(
          (u) => u.artifactId === 'art-tut-mask',
        );
        console.log(JSON.stringify({
          tutInStops: Boolean(tutStop),
          tutMustSeeFlag: Boolean(tutStop?.mustSee),
          tutInUnfit,
          changeCount: replanned.replan.changes.length,
        }));
      }
      run();
    `;

    const res = runWebRoutingCheck<ReplanCheckResult>(script);
    assert.ok(
      (res.tutInStops && res.tutMustSeeFlag) || res.tutInUnfit,
      'Tutankhamun must either stay locked in the 30-minute replan or be explicitly reported as unable to fit',
    );
    assert.ok(res.changeCount > 0, 'Replan must emit an explicit per-stop change log');
  });
});
