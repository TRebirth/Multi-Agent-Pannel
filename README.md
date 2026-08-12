# Virtual Office SaaS (Multi-Agent-Pannel)

3D virtual office front-end for the [Multi-Agent](https://github.com/TRebirth/Multi-Agent) multi-agent orchestrator (ai-clinic).

## Related Projects

| Project | Role | Repository |
|---------|------|------------|
| **Multi-Agent** | Backend: Gateway, Orchestrator, Agents, MCP/RAG, HITL | https://github.com/TRebirth/Multi-Agent |
| **Multi-Agent-Pannel** (this repo) | Front-end: 3D virtual office + live pipeline board | https://github.com/TRebirth/Multi-Agent-Pannel |

This UI talks to the Multi-Agent Gateway (default `http://localhost:8080`) for pipeline runs, agent cards, and SSE progress.

## Screenshots

Virtual office overview with live pipeline board:

![Virtual office overview](docs/images/virtual-office-overview.png)

Pipeline running (orchestrator + agent progress):

![Virtual office pipeline](docs/images/virtual-office-pipeline.png)

LCD true-color result panel (agent outputs):

![LCD result panel](docs/images/lcd-result-panel.png)

## Run Locally

**Prerequisites:** Node.js, and a running [Multi-Agent](https://github.com/TRebirth/Multi-Agent) stack (Gateway on port 8080).

1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` if you need to override the gateway URL
3. Ensure Multi-Agent Gateway is running (default `http://localhost:8080`)
4. Run the app:
   `npm run dev`
