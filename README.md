# Dominion X v4.0

**Patience over impulse.** Private market analysis workspace with member approval.

- [Implementation checklist](docs/IMPLEMENTATION_CHECKLIST.md) · [Feature parity](docs/FEATURE_PARITY.md) · [Progress](docs/DEVELOPMENT_PROGRESS.md)
- [Script editor, strategy tests and paper trading](docs/SCRIPTING.md) · [Software licenses](docs/THIRD_PARTY.md)
- [Test results](docs/TEST_RESULTS.md) · [Limitations](docs/KNOWN_LIMITATIONS.md)
- [Deployment](docs/DEPLOYMENT.md) · [Environment](docs/ENVIRONMENT_VARIABLES.md) · [Security](docs/SECURITY.md)

- [Production application](https://dominion-x-gules.vercel.app/)
- [User guide](docs/USER.md)
- [Administration, configuration, release and rollback](docs/OPERATIONS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Original scope](docs/SPECIFICATION.md)

## Development

Use Python 3.12 and Node 24. Install the backend inside a clean virtual environment. Build the frontend with the values for an isolated Supabase test project and its separate test backend. The CI workflow uses intercepted test requests. Do not put credentials in source or local development files. Keep live market access off in development. The service runs without broker credentials.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r backend/requirements.txt pytest ruff pip-audit
ruff check backend
(cd backend && python -m pytest -q)
python -m pip_audit -r backend/requirements.txt
npm ci --prefix frontend
npm run lint --prefix frontend
npm run typecheck --prefix frontend
npm test --prefix frontend
npm install --no-save --prefix supabase @electric-sql/pglite@0.6.4
node supabase/tests/security.mjs
```

For the isolated Chromium suite set the three public variables to the exact test origins and non-secret fixture identifier in .github/workflows/quality.yml, before building. Inside frontend run `npm run build`, `npx playwright install --with-deps chromium` and `npm run e2e`. Production secrets are never required. For development run `npm run dev` from frontend and `uvicorn main:app --port 8080` from backend. Export development environment variables into the API process before starting it. Use only a separate sandbox Supabase project for manual development.
