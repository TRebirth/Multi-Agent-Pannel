# Virtual Office SaaS

3D virtual office front-end for the ai-clinic multi-agent orchestrator.

## Screenshots

Virtual office overview with live pipeline board:

![Virtual office overview](docs/images/virtual-office-overview.png)

Pipeline running (orchestrator + agent progress):

![Virtual office pipeline](docs/images/virtual-office-pipeline.png)

LCD true-color result panel (agent outputs):

![LCD result panel](docs/images/lcd-result-panel.png)

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` if you need to override the gateway URL
3. Ensure ai-clinic Gateway is running (default `http://localhost:8080`)
4. Run the app:
   `npm run dev`
