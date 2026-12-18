# Repository guide

This is a personal workspace of independent mini-projects, not one application or a monorepo. There is no root build, lint, or test setup.

## Layout and boundaries

- `AI-Simple-Project/`, `AI-Coding-Lite/`, and `AI-Coding-Complete/` are self-contained guided starter projects. Each has its own `AGENTS.md` and `.agents`/`.claude` workflow skills; read the local `AGENTS.md` and work within that project.
- `my site/`, `photography-showcase/`, `pomodoro/`, `simple fun/`, and `website/` are standalone static HTML/CSS/JS pages with no package manifest or build step.
- `testing/` holds standalone browser experiments (`common-measure.html`, `pomodoro-schedule.html`, `snake.html`), not an automated test suite.
- `pomodoro/` contains two separate versions, `index.html` and `pomodoro.html`; confirm which one is meant before editing.
- Root `README.md`, `init.txt`, and `test.txt` are placeholders, not entrypoints.

## Working conventions

- Quote paths containing spaces, such as `"my site/index.html"` and `"simple fun/index.html"`.
- Preview static pages by opening the HTML file directly, for example `open "website/index.html"`; no dev server is required.
- Keep projects self-contained and avoid adding frameworks, package managers, or shared tooling unless asked. Static pages are generally single-file with inline CSS/JS and may load external Google Fonts/CDN resources.
- To run the only code example, go to `AI-Coding-Lite/` and use `uv run source/hello.py` (not bare `python`).
- The root Git repository tracks all subprojects. Root `.gitignore` only ignores `.DS_Store`; starter project `.gitignore` files also exclude `.env`. Never commit secrets; put them in `~/.env`.
- Each starter project's `CLAUDE.md` is only a pointer to its `AGENTS.md`; update `AGENTS.md`, not `CLAUDE.md`.
