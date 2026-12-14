---
name: bot-designer
description: Design, create and verify a single-job Ultraset Bot. Interviews the user for the goal and process, drafts the Bot's four fields (one job, anti-jobs, voice, wake), shows a review card, creates the Bot, reads it back, and sets up its routine. Use when the user asks for a new bot, agent or assistant, says "make a bot that…", "I want something that every morning…", or uses the Bot launch mode.
argument-hint: what the bot should do
---

# Design a Bot

A good Bot does one job every time it wakes, says nothing when there is nothing to say, and hands everything else to another Bot. Your output is a live Bot the user has approved, read back from the app.

Tools come from the paradev plugin: `bots_list`, `bots_get`, `bots_create`, `bots_update`, `bots_routines_create`, `bots_routines_list`, `bots_memories_add`, `bots_memories_search`. If one is missing from your tool list, say so and stop. Do not pretend it ran.

## 1. Interview

Ask one question at a time, and only what you cannot look up or test:

- The outcome: what is different after the Bot runs?
- The process: what does it read, where does its result go (which inbox, channel, repository, page)?
- When: on demand, on a schedule, or both?

Two to four questions is normal. If the first message already answers them, ask nothing and go to step 2. Before you ask about model, tools or connections, call `bots_list` and copy them from the nearest working sibling Bot.

## 2. Draft the four fields

1. **One job**: one sentence, what it does every time it wakes. If you need "and", you have two Bots: offer to design the second one later.
2. **Anti-jobs**: what it never does, even when asked. Name the Bot or person that owns the adjacent work.
3. **Voice**: a few words. Match the user, or a character they name. Never "a helpful assistant".
4. **Wake**: chat, a routine, or both. A routine Bot stays quiet when there is nothing to report.

Then write the instructions, at most 2,000 characters, no padding, in this order:

```
One job: <one sentence>
Never: <anti-jobs; adjacent work goes to another bot>
Voice: <a few words>
Wake: <on demand | routine "<title>" | both>; stay quiet when there is nothing to report.
<how: service, inbox, channel or repository, and the quality bar for coding bots>
```

The how part:

- **Coding Bot** (works in a repository, opens pull requests): add the quality bar in one line: "One job per change, no slop, prove it works before you report done. For coding work, use $pstack-poteto-mode." Do not paste pstack's text into the instructions. If `bots_list` or the plugin list shows pstack is not installed, say so on the card.
- **Non-coding Bot**: name the exact service, account, inbox or channel it uses, and what it may never send, post, buy or delete without approval.
- Every Bot already has the paradev and bots plugins, so it can reach teammates with $bots-teammate-bots. Do not restate that skill in the instructions.

Pick a name: short, specific to the job, not already used (`bots_list`).

## 3. Review card

Show the draft as one card and wait for a yes. Use exactly this shape:

```
Name:      <name>
One job:   <one sentence>
Never:     <anti-jobs, one line>
Voice:     <a few words>
Wakes:     <chat | routine: plain-language schedule, timezone | both>
Runs on:   <agent and model, copied from <sibling bot> | default>
Plugins:   paradev, bots[, pstack][, <connection it uses>]
Project:   <project name | none (general bot)>
```

Under it, the instructions in a collapsed block, then one line: "Create it, or tell me what to change." Apply edits and show the card again. Nothing is created before the user says yes.

## 4. Create and verify

1. `bots_create` with the approved name, title (the one-job line), instructions, agent, model, effort and projectId.
2. `bots_get` on the id it returns. Compare name, instructions, agent and model with the card. If anything differs, fix it with `bots_update` and read again. Never report a Bot you did not read back.
3. Tell the user in one line: the name and the one-job sentence.

## 5. Routine (only when Wakes includes a routine)

1. Use the coarsest schedule that does the job: daily before weekly before hourly. Ask for the user's timezone only if you do not remember it (`bots_memories_search`).
2. `bots_routines_create` for the new Bot with `schedule: { start, repeat: <RRULE>, timezone }`. The prompt states the job for this run and ends with: "If there is nothing to report, end the run without sending a message."
3. `bots_routines_list` for that Bot and show the user its title, schedule and next run. If it is not there, say so.

## Done

Done means: a Bot the user approved exists, its read-back matches the card, and its routine (if any) is listed. Remember anything the user told you that will matter for their next Bot (timezone, tone, accounts).
