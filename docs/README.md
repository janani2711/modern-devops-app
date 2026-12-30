# CI/CD System Architecture & Pipeline Flow

Architecture and workflow documentation for the **Modern DevOps Task Manager** (`modern-ci_cd-app`):
- [ci.yml](../.github/workflows/ci.yml): React CI Pipeline
- [codeql.yml](../.github/workflows/codeql.yml): CodeQL Security Analysis
- [dependabot.yml](../.github/dependabot.yml): Automated Dependency Updates
- [CODEOWNERS](../.github/CODEOWNERS): Repository Code Ownership

---

## 1. System Architecture Diagrams

Refer to the diagram images stored in `docs/`:
- [cicd-system-architecture.jpg](./cicd-system-architecture.jpg): End-to-end pipeline topology (triggers, matrix build, security scans, fail-closed gate, production build, QA validation, and summary)
- [security-permissions-flow.jpg](./security-permissions-flow.jpg): Defense-in-depth hardening, least-privilege `GITHUB_TOKEN` scopes, and artifact verification flow

---

## 2. Detailed Pipeline Execution Flow

The pipeline follows a **fail-closed promotion model**: every commit and pull request must pass cross-platform build validation, dependency auditing, and secret scanning before a centralized security gate allows production packaging on `main`.

### Stage 1: Triggers, Concurrency & Governance

1. **Workflow Triggers ([ci.yml](../.github/workflows/ci.yml))**:
   - `push` on `main` and `develop`: runs validation, security scans, and (on `main`) production build + QA artifact verification.
   - `pull_request` targeting `main`: runs validation and security gates without triggering production artifact packaging.
   - `workflow_dispatch`: allows manual runs with custom inputs:
     - `build_production` (`boolean`, default `true`): controls whether `production-build` runs on `main`.
     - `log_level` (`choice`: `info`, `debug`, `warning`): logged in execution details.
     - `release_version` (`string`, default `Manual excuetion`): tagged in execution details.
2. **Concurrency Control**:
   - Uses `group: ${{github.workflow}}-${{github.ref}}` with `cancel-in-progress: true`, automatically cancelling outdated runs when a new commit is pushed to the same branch or PR.
3. **Repository Governance**:
   - [CODEOWNERS](../.github/CODEOWNERS) assigns `@janani2711` as required owner for `*`, `/src/*`, `/.github/workflows/*`, `/package.json`, `/package-lock.json`, and `/.github/CODEOWNERS`.
   - [dependabot.yml](../.github/dependabot.yml) schedules weekly grouped minor/patch PRs for `npm` (up to `5` open PRs) and `github-actions` (up to `3` open PRs).

---

### Stage 2: Matrix Build & Validation (`build-and-validate`)

Runs across a **4-job OS x Node.js matrix** (`ubuntu-latest` and `windows-latest` x Node `22` and `24`), throttled to `max-parallel: 2` with `fail-fast: true` and a `10`-minute job timeout:

1. **Execution Metadata Logging**: Prints `APP_NAME`, trigger type, branch ref, `LOG_LEVEL`, `RELEASE_VERSION`, commit SHA, actor, and run number.
2. **Hardened Checkout**: Uses `actions/checkout@v7` with `persist-credentials: false` so Git credentials are not retained on disk.
3. **Node & Cache Setup**: Configures Node.js via `actions/setup-node@v7` with built-in `cache: npm` and prints `node` / `npm` versions.
4. **Clean Dependency Install**: Runs `npm ci` (`5`-minute timeout) to install exact locked versions from `package-lock.json`.
5. **Separated Lint & Build Steps**:
   - `Run lint validation`: runs `npm run lint` (`2`-minute timeout).
   - `Build application`: runs `npm run build` (`4`-minute timeout).
   - Keeping these in separate steps ensures an ESLint error on Windows runners cannot be masked by a subsequent build command.
6. **Output Check**: Verifies `BUILD_DIR` (`dist`) is non-empty and `dist/index.html` was generated.
7. **PR Source Classification**: On `pull_request` events, classifies the PR as `Dependabot Pull Request`, `External Fork Pull Request`, or `Internal Pull Request`.

---

### Stage 3: Parallel Security Scans & Independent CodeQL SAST

Once `build-and-validate` succeeds, two security jobs run in parallel on `ubuntu-latest`, while CodeQL runs in its own dedicated workflow:

1. **Dependency Vulnerability Scan (`Security-scans`)**:
   - Runs on `ubuntu-latest` (`5`-minute timeout) when `build-and-validate` succeeds (`if: ${{ success() }}`).
   - Checks out with `persist-credentials: false` and sets up Node `vars.PROD_NODE_VERSION` with `cache: npm`.
   - Validates `AUDIT_LEVEL` (`vars.AUDIT_LEVEL || 'high'`) against `low | moderate | high | critical` and fails immediately if misconfigured.
   - Executes `npm audit --audit-level="$AUDIT_LEVEL"`.
2. **Secret Detection (`secret-scans`)**:
   - Runs on `ubuntu-latest` (`5`-minute timeout) after `build-and-validate`.
   - Checks out full commit history (`fetch-depth: 0`, `persist-credentials: false`).
   - Scans commits for leaked credentials using `gitleaks/gitleaks-action@v3` with `GITLEAKS_ENABLE_COMMENTS: "false"`.
3. **CodeQL Static Analysis ([codeql.yml](../.github/workflows/codeql.yml))**:
   - Runs independently on `push` (`main`, `develop`), `pull_request` (`main`), `workflow_dispatch`, and weekly schedule (`cron: '0 2 * * 1'`), with a `15`-minute timeout.
   - Uses `contents: read` + `security-events: write`, checks out with `fetch-depth: 0` and `persist-credentials: false`, initializes `github/codeql-action/init@v4` (`javascript-typescript`, `build-mode: none`, `queries: security-extended`), and uploads SARIF alerts via `github/codeql-action/analyze@v4`.

---

### Stage 4: Centralized Fail-Closed Security Gate (`security-gate`)

1. Runs with `needs: [build-and-validate, Security-scans, secret-scans]`, `if: ${{ always() }}`, `permissions: {}`, and a `2`-minute timeout.
2. Evaluates all three upstream job statuses (`BUILD_RES`, `SECURITY_RES`, `SECRET_RES`).
3. Emits `::error::` workflow annotations for any job that did not return `success`.
4. **Fail-Closed Decision**:
   - If all three checks are `success`, emits `::notice::All security checks passed` and exits `0`.
   - Otherwise, emits `::error::Security gate rejected the build` and exits `1`, blocking downstream production promotion.

---

### Stage 5: Main-Branch Production Build & QA Artifact Validation

1. **Production Build (`production-build`)**:
   - Runs on `ubuntu-latest` (`10`-minute timeout) only when:
     - `security-gate` succeeded (`success()`),
     - branch is `refs/heads/main`, and
     - trigger is `push` or (`workflow_dispatch` with `inputs.build_production == true`).
   - Checks out with `persist-credentials: false`, sets up Node `vars.PROD_NODE_VERSION` with `cache: npm`, and runs `npm ci` (`5m`), `npm run lint` (`2m`), and `npm run build` (`4m`).
   - **Secret Validation**: Verifies `secrets.DEMO_API_TOKEN` is configured and non-empty (`1m` timeout), failing if missing.
   - **Artifact Upload**: Verifies `dist/index.html` and uploads `dist/` via `actions/upload-artifact@v7` as `React-production` with `retention-days: vars.RETENTION_DAYS` and `if-no-files-found: error` (`2m` timeout).
2. **QA Artifact Verification (`qa-validation-build`)**:
   - Runs with `needs: production-build`, `permissions: {}`, and a `5`-minute timeout.
   - Downloads `React-production` into `qa-build/` using `actions/download-artifact@v8` (`2m` timeout).
   - Verifies `qa-build/index.html` exists to confirm the uploaded artifact is intact.

---

### Stage 6: Centralized Pipeline Summary (`pipeline-summary`)

1. Runs on `ubuntu-latest` (`2`-minute timeout) with `if: ${{ always() }}`, `permissions: {}`, and `needs` on all 6 upstream jobs (`build-and-validate`, `production-build`, `qa-validation-build`, `Security-scans`, `secret-scans`, `security-gate`).
2. Maps each job result (`success` -> `Passed`, `failure` -> `Failed`, `skipped` -> `Skipped`, `cancelled` -> `Cancelled`), calculates `PASSED_SCANS/2`, and sets `Security Gate Decision` (`Approved` or `Rejected`).
3. Writes 4 structured Markdown tables to `$GITHUB_STEP_SUMMARY`:
   - **Execution Information** (Application, Branch, Commit SHA, Trigger Type, Triggered By, Run Number)
   - **Security Policy** (Configured Audit Threshold, Fail Closed policy, Security Scans Passed)
   - **Security Validation Results** (Matrix Build, Dependency Scan, Gitleaks Scan, Centralized Security Gate)
   - **Production Promotion** (Security Gate Decision, Production Build, QA Validation, Artifact Name)

---

## 3. Least-Privilege Token Permissions Matrix

Workflow top-level permissions default to `contents: read`, while jobs that do not interact with the repository API drop all permissions (`permissions: {}`):

| Workflow / Job | `GITHUB_TOKEN` Scope | Checkout Credentials |
|---|---|---|
| `ci.yml` -> `build-and-validate` | `contents: read` | `persist-credentials: false` |
| `ci.yml` -> `Security-scans` | `contents: read` | `persist-credentials: false` |
| `ci.yml` -> `secret-scans` | `contents: read` | `persist-credentials: false` (`fetch-depth: 0`) |
| `ci.yml` -> `security-gate` | `permissions: {}` (none) | No checkout |
| `ci.yml` -> `production-build` | `contents: read` | `persist-credentials: false` |
| `ci.yml` -> `qa-validation-build` | `permissions: {}` (none) | No checkout (artifact only) |
| `ci.yml` -> `pipeline-summary` | `permissions: {}` (none) | No checkout (summary only) |
| `codeql.yml` -> `codeql-analysis` | `contents: read`, `security-events: write` | `persist-credentials: false` (`fetch-depth: 0`) |

---

## 4. Required GitHub Configuration

### Repository Variables (`vars`) & Secrets (`secrets`)

| Type | Name | Used In | Purpose |
|---|---|---|---|
| Variable (`vars`) | `PROD_NODE_VERSION` | `Security-scans`, `production-build` | Node.js version for security audit and production build |
| Variable (`vars`) | `AUDIT_LEVEL` | `Security-scans`, `pipeline-summary` | `npm audit` threshold (`low \| moderate \| high \| critical`, default `'high'`) |
| Variable (`vars`) | `RETENTION_DAYS` | `production-build` | Artifact retention days for `React-production` |
| Secret (`secrets`) | `DEMO_API_TOKEN` | `production-build` | Validated as non-empty before uploading `dist/` |
| Secret (`secrets`) | `GITHUB_TOKEN` | `secret-scans`, `codeql-analysis` | Built-in token scoped by workflow/job `permissions` |

### Workflow Environment Constants (`env`)

| Key | Value | Purpose |
|---|---|---|
| `APP_NAME` | `React app` | Display label in logs and step summary |
| `ARTIFACT_NAME` | `React-production` | Uploaded production artifact name |
| `BUILD_DIR` | `dist` | Vite build output directory |
| `QA_BUILD_DIR` | `qa-build` | Target folder for QA artifact download |
