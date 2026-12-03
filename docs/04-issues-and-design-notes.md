# Known issues, ambiguities and redesign notes

This is a working list to settle while porting. Each item is tagged with whether it's a bug (the
code doesn't match the intent), an ambiguity (the rules don't say), or a design note (a possible
improvement). Decisions are recorded here as they're made.

## A. Bugs in the legacy engine (don't port these)

| #   | Card / area            | Problem                                                                                                                                                                                                                                                                                                                                  |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Wings                  | ✅ Fixed in phase 2 (flying is granted while attached, computed, never written to the card). Never grants Flying. Its end-of-combat cleanup removes `Flying` from a `Types` list that is **shared by every copy** of that creature (shallow clone), so after Wings sits on a Falcon, all Falcons lose Flying for the rest of the process |
| A2  | Joan of Arc            | ✅ Fixed in phase 3. The `StartingCombat` listener is `OwnersTurnOnly`. It therefore fires only when the owner attacks, and the "+5 to defending creatures" bonus never applies                                                                                                                                                          |
| A3  | Moses                  | ✅ Fixed in phase 3. Its listener is registered under the name "Thomas Aquinas". Replacing Moses doesn't remove its effect, and replacing Thomas Aquinas does                                                                                                                                                                            |
| A4  | Flanking               | ✅ Fixed in phase 3. Damage goes to the non-active player. If the defender played Flanking, it damages the defender                                                                                                                                                                                                                      |
| A5  | Beethoven              | ✅ Fixed in phase 3. Lowers `card.Cost` in the shop and doesn't restore it on buy, so bought cards are permanently 2 cheaper. That also breaks cost checks (Barrage ≤ 4, Overwhelm ≤ 4, Einstein ≤ 4)                                                                                                                                    |
| A6  | Wisdom                 | ✅ Fixed in phase 3. The "Legendary −4/−4" option has no condition, so it hits all creatures. `OnRemove` removes listeners by modifier names, so it does nothing                                                                                                                                                                         |
| A7  | Thief                  | ✅ Fixed in phase 3. Crashes if the opponent's hand is empty                                                                                                                                                                                                                                                                             |
| A8  | Black market           | ✅ Fixed in phase 3. The on-buy exile loop indexes up to 3 currencies without a bounds check                                                                                                                                                                                                                                             |
| A9  | Pegasus                | ✅ Fixed in phase 3. The bonus is only applied if the owner holds priority when combat resolves                                                                                                                                                                                                                                          |
| A10 | Charlemagne            | ✅ Fixed in phase 3. Counts creatures played while defending too, and the counter persists oddly                                                                                                                                                                                                                                         |
| A11 | Win check              | ✅ Fixed in phase 1 (win checked after every life change). Only `DealDamage`, Fatigue, Eva and Sauron set a winner. Self-inflicted life loss (Sacrifice, Diamond, paid refresh) can leave a player at ≤ 0 without losing                                                                                                                 |
| A12 | Flying blocks          | ✅ Fixed in phase 2 (checked when the block is declared). Ineligible blockers can be assigned to a flyer and are silently ignored at resolution. Validate this at block time instead                                                                                                                                                     |
| A13 | Lifelink               | ✅ Fixed in phase 2 (attach rules are card data). "Friendly non-siege" isn't enforced                                                                                                                                                                                                                                                    |
| A14 | Free refresh           | ✅ Fixed in phase 1. Neither player gets a free refresh on their first turn (it's granted when a turn ends)                                                                                                                                                                                                                              |
| A15 | Cobalt                 | ✅ Fixed in phase 3 (values are computed, and each played value is recorded for Black market). `CurrencyValue` stays 0, which is wrong for anything that inspects value                                                                                                                                                                  |
| A16 | Market                 | ✅ Decided (card change 2026-12-03): Market looks at any pile, whatever your shop level, and then offers an optional normal refresh (a pile at or below your level). Can look at any pile, ignoring shop level. Possibly intended                                                                                                        |
| A17 | Socrates               | ✅ Fixed in phase 3: every "draw" written on a card goes through one helper that applies Socrates. Moses's extra card is part of the normal end-of-turn draw, so Socrates doesn't add to it. Only some draw effects raise the event (Alexander, Gandhi and Moses don't)                                                                  |
| A18 | Ring of power + Sauron | The Ring's end-of-combat trigger exiles the creature it's on before Sauron's win check runs, so Ring on Sauron gives you a new Sauron instead of the win. ✅ Fixed in phase 3: Ring on Sauron at end of combat wins.                                                                                                                     |

## B. Rule ambiguities to decide

1. **Starting life.** 20 in code, not stated in the rulebook.
2. ✅ **Refresh pile choice.** Decided: the pile is chosen at refresh time, so the engine's
   `RefreshShop` action carries the tier. The client keeps a **preferred refresh tier** as a
   per-player setting and uses it by default. If the preference equals the current shop level
   (the highest available) when you upgrade, it moves up to the new level. Otherwise it stays.
   This preference is client/UI state, not engine state.
3. ✅ **Paid refresh payment.** Decided: if both 1 currency and 3 life are affordable, the player
   chooses. If only one is affordable, that one is used.
4. ✅ **Archer.** Decided: the double damage when unblocked is **intended**. It deals its normal
   unblocked damage plus its end-of-combat damage, which is always dealt. Keep this, and make the
   card text say so clearly.
5. **Instant supports starting combat.** The code forbids it: Rout and Snipe can't open combat,
   but Wall and Blacksmith can. Confirm.
6. **Defending creatures after combat** go to the defender's discard, so blocking costs you the
   card for this cycle. Confirm this is intended. It's an important tension.
7. **Combat with no attacking creatures.** Opening with a permanent support and then passing
   resolves an empty combat that still uses up your attack. Fine, but make it explicit.
8. **"Dealt damage"** (Thief, Wololo) is only tracked for attackers.
9. **Resolution order between end-of-combat triggers** (Ring/Sauron, Wololo, Copy) is
   LIFO by registration. Keep LIFO but make it visible in the UI and log. Vigilance no longer
   takes part (2026-12-02): its creature returns to hand at cleanup, after every end-of-combat
   effect, so an Archer with Vigilance still deals its damage. Lifelink now triggers just before
   combat resolves, so its life comes before any combat damage.
10. **Upgrade cap.** Shop level 7 is the maximum (code).
11. **Draw on the first turn.** The starting player draws 2. Is that enough compensation? Revisit
    with playtesting.
12. ✅ **Paying life for a refresh** (default chosen in phase 1): only allowed while you have
    _more_ than 3 life, so a refresh can't kill you. The legacy code allowed paying down to 0.
13. ✅ **Free refresh timing** (phase 1): granted at the start of each turn, so both players get
    one on their first turn (fixes A14).
14. ✅ **Conceding** (phase 1): either player can concede at any time, including on the
    opponent's turn.
15. ✅ **No shopping during combat** (phase 2): buying, refreshing and upgrading are only allowed
    outside combat. The legacy engine didn't forbid it, but the legacy UI hid the shop during
    combat.
16. ✅ **An attacking creature that leaves the battlefield takes its blockers with it** (phase 2,
    legacy behaviour): they go to the defender's discard pile.
17. ✅ **Attached supports can go on either side's creatures** unless the card says friendly or
    enemy (phase 2, legacy behaviour). For example, the defender may put Rage on an attacker.
18. ✅ **Taunt only forces blocks the blocker can legally make** (phase 2). If an unblocked taunt
    attacker has Flying and your blocker can't block flyers, you may block something else.
19. ✅ **Combat with no attacking creatures** (phase 2): if the attacker opens with a permanent
    support and never adds a creature, the defender can't play creatures (there's nothing to
    block). They can still play supports.

**Card rulings made while porting (phase 3).** Each is tested; change any of them freely.

20. ✅ **The game ends the moment a player wins**, even mid-combat. Remaining triggers and
    cleanup don't run.
21. ✅ **Simultaneous triggers resolve last-in-play first** (rulebook 4.6). That includes Julius
    Caesar when both players have one: whichever leader was played later chooses first.
22. ✅ **"Its owner discards it"** (Snipe, Scorpion, Barrage, Cancel, Great eagle) sends the card
    to the discard pile, even for the attacker, whose cards would otherwise go to "played this
    turn".
23. ✅ **Optional targets can't be the card itself** (Squire says "another"; also applied to
    Scorpion and Paladin).
24. ✅ **Imitate** (was Copy; changed 2026-12-03): the Imitate card itself enters play as a copy
    of any unit in play, either side's, for either player. It copies the unit's definition (base
    stats, types, keywords, text), not attached supports or temporary changes, and the unit's
    "when you play this" effect runs. The defender chooses the unit to copy first, then an
    attacker to block as usual; only units whose copy could block something are offered. When it
    leaves play (combat ends, Rout, Falcon, death) it's Imitate again.
25. ✅ **Wololo**: the stolen creature goes to the Wololo player's discard pile and becomes theirs.
26. ✅ **Falcon** can be played again after returning to your hand (no restriction, unlike Rout).
27. ✅ **Pikeman's +3 defense** applies once per lane, however many cavalry it fights.
28. ✅ **Castle** also prevents Archer's end-of-combat damage (it's damage from an attacking
    non-siege creature).
29. ✅ **Black market's exile** takes the most recently played currency first, until the exiled
    cards' values cover the price paid.
30. ✅ **Albert Einstein** offers the second resolution after the action fully resolves. The second
    resolution makes its own fresh choices.
31. ✅ **Fires of industry** isn't a "draw from a card effect" for Socrates (it already says how
    many to draw).
32. ✅ **Market** (changed 2026-12-03) looks at the top five cards of any pile, then offers an
    optional free refresh from a pile at or below your shop level. If the pile looked at has fewer
    than 5 cards, its discard pile is shuffled in first.
33. ✅ **Merchant and Beethoven stack** (each Merchant played is another −1), and costs never go
    below 0.
34. ✅ **Breakthrough** only changes which piles you can refresh from and buy from with Free trade.
    Upgrading still works from your real shop level.
35. ✅ **Known cards in the opponent's hand** (from playtest feedback, as in MTG Arena). A card
    becomes known when it's revealed (Spy, Scout and Falcon reveal the whole hand) or returns to
    hand from a public zone (Recall, Storyteller, Redeploy, Rout, Vigilance, Falcon, Adam Smith,
    Victoria). Both starting hands (four Silvers) are known. Knowledge is tracked **by card name,
    not by copy**: when the opponent plays, discards or exiles a card with a known name, one known
    copy is forgotten, even if a different copy left the hand. Anything else would reveal which
    copy was which. Drawn cards are never known.
36. ✅ **Power below 0** (from playtest feedback). All of a creature's power modifiers are added
    up, so Wall can take it below 0 and a later buff only partly makes up for it (Archer 1, Wall
    −2, Rage +3 makes 2). The total then counts as at least 0, both on the card and in combat.
    Each blocker counts on its own: one below 0 doesn't reduce the other blockers' power.

## C. Theme notes

The current theme is "historical figures + medieval army + fantasy + references", and it isn't
coherent. It also has content you can't ship:

- **Third-party IP:** Sauron and Ring of power (Tolkien), Wololo (Age of Empires), Eva (likely
  Evangelion).
- **Real people**, including at least one who is clearly unacceptable (Osama Bin Laden). Having
  real historical figures as leaders at all is a choice to revisit.

A full retheme is planned. To support it, the new code keeps **mechanics** (stable card id, cost,
type, stats, abilities) separate from **presentation** (name, rules text, flavor, art, frame
colour) from day one.

**Renamed terms (2026-12-02):** players see **Unit** for creature and **Health** for a unit's
defense stat. Only the player-facing text changed (card texts, rules, glossary, prompts, log, UI,
the agent's state text). The code keeps `creature` and `defense` as internal names (for example
`type: 'creature'`, `defenseOf`, `view.derived.creatures`), as it does for card ids. Older notes
in these docs still use the old words.

**Card changes (2026-12-03):** "target" became "choose", and texts that choose a unit say "in
play" (Rout, Squire, Arrow runner, Scorpion, Paladin, Julius Caesar, Barrage, Imitate). Market,
Imitate (was Copy) and Tree of life work differently (see items 24 and 32; Tree of life gains life
equal to the blocked unit's power when it blocks). Thomas Aquinas gains 3 life. Captain 1/3,
Falcon 3/2, Storyteller 1/1 with +2/+2 per legendary unit you have in play. Scorpion is ranged.

## D. Design notes and opportunities (not committed)

- **Combat readability** is the biggest UX problem to solve. The "blocked if power < total defense
  OR defense ≤ total power" rule isn't intuitive. The UI should show a live outcome preview per
  lane ("Blocked", "3 gets through", "Trample: 2"). The wording could also be simplified in the
  redesign.
- **Rules text should come from data, not free text.** Generating it from mechanics (or at least
  keeping it next to them in a lint-checked table) avoids text/code mismatches like A1, A2 and A13.
- **Keyword glossary and tooltips** (Flying, Trample, Taunt, Exile, Legendary, …).
- **Balance tooling (deferred).** The bot is out of scope for now. Bot-vs-bot simulation could be
  revisited later for balancing.
- **Pacing.** Turn-1 buys, upgrade costs and the Silver price of 3 strongly shape the opening.
- **Hot-seat** is the early-testing mode. It needs a "pass the device" screen, because hands are
  hidden and the defender acts on the attacker's turn, so priority changes hands often during
  combat. Keep that screen quick, with an option to turn it off when testing alone. Online is the
  real mode for the first release.
