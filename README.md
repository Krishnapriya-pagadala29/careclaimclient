# CareClaim client

React and Vite frontend for the CareClaim simulator.

Use Node.js 22.12 or newer in the Node 22 LTS line. Run `npm ci` and `npm run dev` for local development, or `npm run build` for a production bundle. Copy `.env.example` to `.env.local` to override the local API proxy address.

MUI supplies the shared navy and teal theme. RTK Query handles the health request and polling through the same-origin development proxy. The service status view reads the Spring Boot health endpoint.

## Build and deployment

Run `npm run lint`, `npm test`, and `npm run build` independently. Run `npm run test:e2e` against a fresh backend with synthetic demo data. The browser test uses `CARECLAIM_WEB_URL` and `DEMO_PASSWORD`.

The production container uses Nginx on port 8080. Set `CARECLAIM_API_UPSTREAM` to the backend host and port as seen from Nginx, such as `service:8080`. Nginx serves the SPA and proxies the same-origin API. Put the client behind HTTPS and run the backend with its production profile for secure session cookies.

The frontend CI workflow checks lint, runs unit tests, builds the production bundle, and builds the container image. Combined workflows use the sibling backend and the workspace Compose file. See the [workspace README](../README.md).

## Demo screenshot

![Member dashboard after simulated payment](docs/screenshots/member-dashboard.png)
