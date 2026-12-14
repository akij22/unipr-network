# T3 Code delegation protocol

1. Read the [role assignments](agent-personas.md). Identify the files, dependencies and acceptance checks for each task. Always delegate frontend work and delegate backend work to the assigned targets.
2. Before the first delegation in a thread, call `orchestrator_capabilities`. Resolve the exact provider, model ID and supported effort option. If the required target or setting is unavailable, report the blocker without substituting a model.
3. Use T3 Code's native `delegate_task` with settings in `target.options`. Give each child a self-contained brief covering the requested outcome, owned files, relevant references, boundaries, acceptance criteria and required checks. Children work without further delegation.
4. Parallelize independent edits in separate worktrees. Sequence dependent work. Account for uncommitted changes when selecting a base. Keep Playwright runs sequential when they share output, and verify that the server serves the intended checkout.
5. Review the returned diff and evidence, reconcile shared contracts and preserve unrelated edits. Run the relevant [checks](../testing.md) on the integrated result. Report unresolved findings and unavailable coverage.
