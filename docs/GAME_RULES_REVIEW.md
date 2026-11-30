# Game rules and contribution review

APES QoL is an **unofficial** community-developed browser extension for Travian Kingdoms. It is not endorsed, certified, or approved by Travian Games. A clean code review or a passed GitHub Action does not make a tool permissible or guarantee that players will not be penalized.

Before proposing or installing functionality, read the current [Travian Kingdoms Game Rules](https://support.kingdoms.com/en/articles/174-game-rules) and [Travian Games Terms & Conditions](https://agb.traviangames.com/terms-en.pdf). The game operator's rules and enforcement decisions take precedence over this project policy.

## Contributions that will be rejected

No code that automates gameplay, simulates player activity, schedules unattended actions, or performs game actions on a player's behalf. Examples include:

- Automatically sending attacks, raids, reinforcements, merchants or resources.
- Automatically starting adventures, upgrades/construction, troop training, celebrations, auction bids, or other in-game commands.
- Bots, macros, auto-clickers, automated request sequences, or unattended recurring tasks.
- Hidden/background browser automation, scripted account activity, and attempts to evade game-rule enforcement.

**This is not an exhaustive list.** The current Kingdoms rules also expressly discuss automated map/statistics scanning and displaying village information using third-party software. Therefore, a tool that only *reads* game data, or is triggered manually, is **not automatically compliant**. Existing APES scanners and information tools need their own review; their presence in the repository is not an assertion that Travian permits them.

## Required feature review

Every PR affecting the game page, data collection, storage, navigation, or user inputs must explain:

1. What initiates the behavior (a deliberate user action, a timer, navigation event, or background task)?
2. Does it generate clicks, send commands/requests, navigate automatically, or change any in-game state?
3. Does it scrape, scan, poll or aggregate maps, statistics, village information, server responses, or data about other players?
4. Which game-rule provisions could apply? Has the game operator explicitly approved the behavior?
5. How does it protect account/server isolation, privacy, and performance?

Ambiguous or potentially prohibited proposals should be **held** until a reliable, written clarification from Travian Kingdoms support is available. Screenshots, coding conventions, or a checkbox cannot replace such a review. Contributors must never claim a feature is "ban-proof" or guaranteed safe.

## Official builds and third-party forks

Official APES QoL builds are identified only by releases linked from this repository's maintainer and/or its verified Chrome Web Store listing. Forks, user scripts, third-party installers and independently modified distributions are **not official APES QoL releases** and their behavior is not controlled by the maintainer.

A public GitHub repository does not prevent others from copying code or publishing a fork. Contributors remain responsible for their own changes, and players must judge the risk of using third-party software under the current game rules. APES maintainers may reject a contribution or suspend distribution if it appears to conflict with those rules.

## Compliance maintenance

Revisit this policy whenever Travian changes its Game Rules or a compliance concern is raised. Do not equate "non-automated" with "approved."
