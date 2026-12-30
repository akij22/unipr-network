# Model built-in Labs as immutable in-memory activities and verify Challenges via isolated worker runs with structural invariants

Built-in **Labs** (**Presets** and **Challenges**) live in a read-only **Lab Library** bundled with the app and open as in-memory working copies on the canvas, separate from user-saved networks in `My networks`. Editing during a **Challenge** stays completely free without node or link locks; **Check solution** runs deterministic verification operations on an isolated copy of the current configuration in the simulation worker and checks both protocol outcomes and structural invariants (for example, that target hosts still exist and traffic traverses the intended router or NAT boundary).

## Considered Options

- **Device and link locking in Challenges**: rejected because introducing per-element edit locks across the canvas, inspector, and keyboard shortcuts adds significant editor complexity and restricts exploratory debugging; structural invariants during verification prevent shortcuts while keeping editing free.
- **Passive verification on the live canvas simulation**: rejected because multi-step Challenges (such as DHCP followed by ping) and historical step inspection conflict with running checks directly on the active trace; isolated worker verification always evaluates the current configuration in one click without disturbing the learner's active simulation history.
- **Auto-saving per-Lab progress inside `My networks`**: rejected to keep built-in Labs immutable and preserve clear ownership of user saves; only Challenge completion flags are persisted locally in the browser.

## Consequences

- `Reset network` continues to clear only simulation trace and learned state while keeping edits and the active Lab; `Reset lab` restores the Lab's original topology after confirming unsaved changes.
- `Save network` saves the current topology as a plain personal network in `My networks` and detaches the active Lab session so saved documents carry no Challenge metadata.
- The active Lab brief (objective, progressive hints, explanation, `Check solution`, and `Reset lab` for Challenges; description, suggested explorations, and `Reset lab` for Presets) lives in the **Contextual Rail**, recalled via a compact status button in the **Top Chrome**, preserving the five-surface model of [ADR-0002](0002-ui-design-system-and-surface-model.md).

## Attempt state and progress

The controller keeps revealed hints and the explanation with the active attempt. Closing the brief, switching panels, editing the network or choosing **Reset network** preserves that help. **Reset lab** restores the original fault and hides the help again. Opening another Lab or a personal network, or successfully saving the working copy as a personal network, ends the attempt.

Only an explicit **Check solution** can mark the current configuration **Solved**. A network configuration change invalidates that result. The browser keeps a separate set of solved Challenge IDs so that **Solved previously** can survive a new attempt or a failed check. The set contains no topology, hint history or simulation trace.

If progress storage is unavailable or unreadable, new completions remain in memory until the page closes or reloads. If the worker cannot initialize its IndexedDB journal at startup, it uses bounded in-memory history. Reaching that bound raises a history error without silently dropping steps. This fallback does not provide storage for personal networks.
