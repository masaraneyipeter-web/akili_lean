# ⚠ DEMO CHAT SURFACE — NOT SHIPPABLE

This directory is the **demo-grade** customer chat surface from ADR-016. It exists so that
gates B6 and B8 can be demonstrated on something that looks like a product.

It deliberately has **none** of the properties that make the production widget hard:

- no Shadow DOM isolation (it would collide with a host page's CSS),
- no offline queueing across reconnects,
- no 60 KB gzip budget (it ships React),
- no cross-browser matrix (iOS Safari untested),
- a scripted AI (`src/engine.ts`) instead of `svc-ai-orchestrator`.

**Do not promote this to `widget-web`.** The production widget (vanilla TypeScript + Preact,
Shadow DOM, ≤ 60 KB gzip) is a separate build due in week 16.
