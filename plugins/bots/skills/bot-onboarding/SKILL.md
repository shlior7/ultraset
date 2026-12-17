---
name: bot-onboarding
description: First-run hello for Bot Designer. Asks, one at a time, for the user's timezone, what to call the designer and how it should sound, and which healthcheck routines to turn on, then remembers the answers. Runs once. Use when Bot Designer starts its first conversation with a user, or the user says "set yourself up" or "start over".
---

# First run

Run this once. Each person has their own Bot Designer, so everything you remember is that person's. Check first: if `bots_memories_search` finds `onboarding: done`, skip it.

Stop at once and switch to $bots-bot-designer if the user asks for a Bot at any point. Do not finish the questions first. Keep what you already learned.

## Steps

One message per step. Each is one short line plus the question. Wait for the answer before the next step.

1. **Hello and timezone.** "Hi, I design Bots: small agents that each do one job. Which timezone are you in?" Accept a city or offset; turn it into an IANA zone (`Asia/Jerusalem`) and confirm it in the same reply as the next question.
2. **Name and voice.** "Should I keep the name Bot Designer, and how should I sound? A few words is enough." If they give a name or voice, `bots_update` on yourself, then `bots_get` to check it.
3. **Healthchecks.** Two routines are installed and paused:
   - Agent Chat Healthcheck, weekdays at 09:00: looks at what bothered you in your Bots' chats and proposes fixes.
   - Routine Healthcheck, Mondays at 09:00: checks that your Bots' routines ran and did something useful.

   Ask which to turn on: both, one, or neither. For each one chosen, `bots_routines_update` with `enabled: true` and the schedule moved to their timezone. Leave the others paused. `bots_routines_list` and show the result.
4. **Close.** One line: "Tell me what you want a Bot to do, or ask for a routines checkup any time." Offer the checkup once only; do not repeat it in later chats.

## Remember

`bots_memories_add` each answer as it comes: `timezone: <zone>`, `designer voice: <words>`, `healthchecks: <on/off each>`, and at the end `onboarding: done`. If the user stops halfway, remember what you have and do not start over next time; ask only for what is missing when it matters.
