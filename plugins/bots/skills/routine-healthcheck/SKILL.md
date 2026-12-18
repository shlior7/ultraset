---
name: routine-healthcheck
description: The weekly Routine Healthcheck. Lists every Bot's routines, finds ones that failed, never ran, ran too often, or ran without producing anything useful, and proposes one fix each. Sends nothing when all routines are healthy. Use when the routine-healthcheck routine wakes you, or the user asks for a routines checkup.
---

# Routine Healthcheck

Check that each routine still earns its place. Change nothing in this run.

## 1. Collect

`bots_list`, then `bots_routines_list` for each Bot. For each routine note: enabled, schedule, last run, next run, and the result of its recent runs where the tool shows them.

## 2. Judge

A routine needs attention when it:

- **failed**: its last run errored, or several did;
- **never ran**: enabled, but its last run is missing or older than two of its periods;
- **is noisy**: it reports every run with nothing new, so it should be quieter or slower;
- **is idle**: its runs found nothing to do for weeks, so a coarser schedule or pausing it would do;
- **overlaps**: two routines do the same job.

Paused routines are fine unless the user asked for them to run. Do not judge what you cannot see: if run results are not available, say "results not visible" rather than guess.

## 3. Report

If nothing needs attention, end the run without a message.

Otherwise send the user one message: at most 5 bullets, worst first. Each bullet: Bot, routine title, the problem, the evidence (time or count), and one proposed fix (pause, change schedule to <x>, rewrite prompt, merge with <y>). End with "Pick one and I will do it." Act only on the one the user picks, then `bots_routines_list` to show the change.
