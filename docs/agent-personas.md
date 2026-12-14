# T3 Code roles and model settings

These are the project's requested settings. Resolve availability in the current T3 environment before delegation.

| Responsibility | Provider and model | Effort |
| --- | --- | --- |
| Main coordinator, integration and final verification | Codex subscription, Sol (`gpt-6.3-astra`) | User's coordinator setting |
| Backend implementation | Codex subscription, Sol (`gpt-6.3-astra`), excluding OpenCode | `target.options.reasoningEffort` set to `medium` |
| All frontend work, including UI fixes, redesigns, pages and new elements | Antigravity 4 Neon | Medium thinking, using the exact option returned by capabilities |

A browser worker runs locally. Its existence does not imply a deployed backend or authorize adding one. Keep the requested model assignments under user control. Follow the [delegation protocol](delegation-protocol.md) if a requested target is unavailable.
