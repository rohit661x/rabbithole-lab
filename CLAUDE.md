@AGENTS.md

## Frontend work

Use the existing React components and CSS first. The homepage form lives in `src/Home.tsx`, the connection flow in `src/Connect.tsx`, request validation in `src/Request.tsx`, and the evidence report in `src/RunPage.tsx`. The shared design uses Bricolage Grotesque and Instrument Sans, the existing soil and carrot colors, native form controls, and the rabbit illustration. Carry those conventions into new screens.

Check the changed journey on a phone and desktop. Exercise keyboard input, a failed request and the next available action. Use the development report fixtures or mocked services for launch-related QA. The deployed pre-launch check validates a request and discovers agent tools without starting research.

Keep each product change in a reversible commit. The release plan includes the acceptance checks and restore procedure. [Prototype release plan](docs/superpowers/plans/2026-12-11-prototype-release.md)
