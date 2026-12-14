# Workflow catalog

Use the user's explicit command definition when available. The labels below describe how to handle a request and do not install slash commands.

| Intent | Work | Completion |
| --- | --- | --- |
| `/explore` | Trace an observed behavior from the UI through the relevant code and tests. | Cite the responsible paths and separate findings from open questions. |
| `/plan` | Identify affected layers, invariants, dependencies and risks. | Give ordered changes and checkable acceptance criteria. |
| `/implement` | Make the scoped change and align tests, copy and references. | Verify the integrated diff and describe intentional behavior changes. |
| `/debug` | Reproduce the smallest failing case. Distinguish model, worker, storage and rendering failures. | Explain the cause and verify the fix with a regression case when fixing is requested. |
| `/review` | Inspect changes against the prior behavior and relevant contracts. | Report concrete findings with locations, impact and remaining coverage gaps. |
| `/test` | Select checks from [testing](../testing.md) and reproduce the affected workflow. | Record actual outcomes, environment and blockers. |
| `/ship` | Check scope, integrated verification and requested release action. | Report the verified revision and actual publication status. Only publish when authorized. |

For documentation-only tasks, the coordinator can inspect sources and validate references directly. Route frontend and backend tasks through the [assigned roles](agent-personas.md) and [delegation protocol](delegation-protocol.md). For mixed changes, agree on the shared message or data shape before dependent edits.
