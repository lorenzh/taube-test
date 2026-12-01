# What the dispatcher needs

Flugbuch was built in two concurrent dispatches. The caller selected the same Codex harness for both and chose different models. These observations apply to the development CLI used for this experiment.

| Decision for the parent agent | Observation | Proposed change to Taube |
| --- | --- | --- |
| Which job should receive a follow-up? | Two jobs with the same dispatcher, target and working directory have distinct Taube IDs, but the live list does not associate either ID with the originating call. The dispatch JSON supplies the ID at completion. | Let the caller set a unique request ID before launch and return it in session records and watch events. |
| Which model and effort did the adapter select? | Model discovery returns model IDs. The effort field names the option. Neither the dispatch result nor the live session record contains the confirmed selection. | Discover allowed effort values for a specific model. Record requested and adapter-reported selections separately. Leave unreported values unknown. |
| Have all jobs finished since the parent last ran? | A single-ID wait can recover an already-finished job. A fresh unscoped one-shot watch waits for a new event, even if a sibling finished between waits. | Accept a group of known IDs in a wait command and return each terminal state exactly once within that call, including jobs already finished. |

acpx supports named workstreams. Its watcher can replay retained events from a resume position. Agent Deck links child jobs to a parent and exposes the relationship in JSON. The Emacs ACP client agent-shell displays the selected model and the thought level when the adapter exposes it. For the two-job experiment, an explicit job identity and a group wait would address the immediate coordination problem with fewer moving parts than a new event journal. [acpx sessions](https://acpx.sh/sessions.html) · [acpx watch](https://acpx.sh/session-watch.html) · [Agent Deck CLI](https://github.com/asheshgoplani/agent-deck/blob/main/skills/agent-deck/references/cli-reference.md) · [agent-shell session configuration](https://github.com/xenodium/agent-shell#session-configuration)
