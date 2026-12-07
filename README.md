# AML Aura demo

Interactive AML company profile, documents and products prototype built with Angular 21 and Aura components.

Live demo: https://lapeishestvo.github.io/aml-aura-demo/

## Development

Use Node 22.12+ and pnpm 10.33.4. Aura packages require access to the company package registry; use your own authorized registry configuration. Do not commit credentials.

```sh
pnpm install --frozen-lockfile
pnpm start
```

Local preview: http://127.0.0.1:4400. Dependencies are installed locally for this project.

```sh
pnpm typecheck
pnpm build
```

## GitHub Pages

GitHub Pages publishes the committed `docs` directory from `main`. Rebuild it locally with authorized Aura dependencies before pushing changes:

```sh
npm run build:pages
```

The build uses `/aml-aura-demo/` as its base URL and includes local icons and fonts. No package registry credentials are required by the deployment.

## Prototype scope

- Five independent analyst cases (Initial review, Documents check EDD-1 and EDD-3, plus two cases received from Customer Care) with a left case switcher and status-based action panels. Closed, escalated and awaiting-client cases leave the analyst queue; active document requests stay visible.
- Manager role with a dedicated review case; either confirmed handoff clears the manager queue and shows the empty state.
- Compliance officer has two independent cases: officer review and Documents review EDD-3. The review has four decisions; EDD-3 keeps the same case in Documents request, other decisions clear the queue.
- CCC role with a dedicated case, two closure decisions and report fields; either closure clears the CCC queue.
- Customer Care document checks distinguish relevant and irrelevant documents. Irrelevant documents open an Aura transfer menu for Customer Care or Anti-fraud; confirmation records the recipient and problem comment and removes the task from the analyst queue.
- Company profile with people and Lexis Nexis detail modals.
- Documents page; actual document files are not attached.
- Products with collapsible groups, additional account rows and ID copying.
- All account information is demo data; no live financial services are connected.

Design reference: https://www.figma.com/design/EKjBlyuxlJ0LmZhU3CvNQ8/AML

Workflow checks: `node --test tests/case-flow.test.mjs`. Review selections are kept per case while the demo is open. Document requests use searchable Aura selectors with the 36 document types and descriptions from Confluence [2.2] Document Types. Search supports English and Spanish; requests can contain multiple distinct document types. Rows can be removed while more than one remains; the last row has no delete button. Confirming a request records the selection and follow-up and removes the awaiting-client case from the active queue. CRM messages are not sent by this demo.
