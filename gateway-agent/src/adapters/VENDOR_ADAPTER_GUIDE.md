# Adding a real controller adapter

Only start this when **all** of the following are true. CampusConnect's hardware discovery page shows them as readiness **"Ready for adapter"**:

1. The controller's **manufacturer and model are verified** from the label on the controller card, or from the supplier's invoice or documentation. Not only from the phone app.
2. The manufacturer provides a **documented** way for other software to send content: an SDK, a network API document, or a cloud API. You have that document, and permission to use it.
3. The communication method fits the network. For example, if the controller only creates its own Wi-Fi hotspot, the gateway computer must join that hotspot or the controller must join the campus Wi-Fi. The network administrator must agree.
4. You can test on the real board with someone responsible for it present.

**Never:** sniff or replay the traffic of a phone app, guess commands, brute-force passwords, scan the network, or open the controller cabinet. If the documentation does not describe a command, the adapter does not send it.

## Steps

1. Create `src/adapters/<Vendor>Adapter.js` extending `ControllerAdapter`:
   * `static id = '<vendor>'` (lowercase), `static label`, `static simulated = false`
   * `capabilities()` returns what the **document** says the controller supports: text, scrolling, colours, max length, and `displayConfirmation: true` **only** if the documentation describes a read-back that proves what is on the panel.
   * `connect()`, `healthCheck()` (a documented status query; return `reachable: null` if none exists), `send()`, `clear()`, `close()`.
   * `send()` returns `{ accepted: true }` only on the controller's documented success response. A temporary network error should be a thrown error or `{ accepted:false, retryable:true }`. A refusal is `{ accepted:false, retryable:false, code, detail }`.
   * Credentials: `this.secret(this.settings.secretEnv)`. Never log them, never put them in `detail`.
2. Register it in `src/adapters/registry.js`.
3. Add unit tests that use the vendor's documented examples (request/response samples). Never test against the live controller in automated tests.
4. In `controllers.json`, switch the screen to the new adapter, with its settings (IP address, port and so on) and `secretEnv`.
5. In CampusConnect, set the screen's capabilities (image/video/display confirmation) to match the documentation.
6. Do a supervised test on the real board, then record the result in `docs/PHASE9_HARDWARE_INFO_NEEDED.md`. Do not mark anything "physically verified" before that.
