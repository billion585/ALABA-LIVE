# GOLDX web deployment

To deploy pushes from the existing repository, use [New Project](https://vercel.com/new), select **Import Git Repository**, and select **billion585/ALABA-LIVE**.

Keep the root directory at **./**, choose **Other**, and leave the build and output overrides disabled. Use Node.js 24.x. Deploy once and confirm the production branch is **main**. If the project exists, connect the repository under Settings → Git. Avoid adding a second GitHub Actions deployment.

Vercel builds the Vite app under `alaba-market` and publishes only `dist-vercel`. The Git integration deploys production pushes and creates previews for other eligible branches. Check the commit SHA under Deployments and open `/api/health` to verify the function. A stale market feed returns zero available feeds. A POST to `/api/paper/desk` must return 404.

Use `npm --prefix alaba-market run build:vercel` and `node --test vercel.test.cjs` to check locally after installing dependencies. The hosted market view uses Swissquote only. Browser access to the Windows journal, broker execution, local AI, and watchdog is unavailable. Keep all MT5 keys, demo pins, SQLite files and trading records on Windows. No trading secrets are required in Vercel.
