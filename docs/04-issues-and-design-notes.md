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
| A16 | Market                 | ✅ Decided (card change 2026-12-03): Market looks at the top two cards of any pile, whatever your shop level, then draws a card. Can look at any pile, ignoring shop level. Possibly intended                                                                                                                                            |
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
8. **"Dealt damage"** (Thief, Charm) is only tracked for attackers.
9. **Resolution order between end-of-combat triggers** (Ring/Sauron, Wololo, Copy) is
   LIFO by registration. Keep LIFO but make it visible in the UI and log. Vigilance no longer
   takes part (2026-12-02): its creature returns to hand at cleanup, after every end-of-combat
   effect, so an Archer with Vigilance still deals its damage. Lifelink triggers just before
   combat resolves, so its life comes before any combat damage.

   **Combat steps (2026-12-05):** (1) players play cards; (2) "just before combat resolves"
   triggers (Julius Caesar, Lifelink); (3) resolution; (4) "just after combat resolves" triggers
   (Thief, The Messiah); (5) "at the end of combat" triggers (Archer, Charm, Flanking, The Message, Tree of
   life, Vigilance's mark); (6) cleanup. Within a step, triggers resolve LIFO. So a Thief that
   Charm steals still makes the opponent discard first.

   **One step (2026-12-09):** steps (4) and (5) are merged. Every such trigger now says "just
   after combat resolves" and they all resolve together, LIFO. So Charm on a Thief steals it
   before it draws (the Thief's trigger is skipped once it has left play). Vigilance still only
   marks its unit, which returns at cleanup, so an Archer with Vigilance still deals its damage.
   The Message now skips The Messiah, so The Messiah's own win can't be pre-empted. Archer
   now deals its damage "when combat resolves" (same day): right after its own lane, so after
   Julius Caesar and Devotion and before every "just after" trigger.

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
22. ✅ **"Its owner discards it"** (Snipe, Springald, Barrage, Demolish, Eagle) sends the card
    to the discard pile, even for the attacker, whose cards would otherwise go to "played this
    turn".
23. ✅ **Optional targets can't be the card itself** (Squire says "another"; also applied to
    Springald and Paladin).
24. ✅ **Imitate** (was Copy; changed 2026-12-03): the Imitate card itself enters play as a copy
    of any unit in play, either side's, for either player. It copies the unit's definition (base
    stats, types, keywords, text), not attached supports or temporary changes, and the unit's
    "when you play this" effect runs. The defender chooses the unit to copy first, then an
    attacker to block as usual; only units whose copy could block something are offered. When it
    leaves play (combat ends, Rout, death) it's Imitate again.
25. ✅ **Charm** (was Wololo): the stolen creature goes to the Charm player's discard pile and becomes
    theirs.
26. ✅ **Falcon** (changed 2026-12-04) ignores the opponent's support cards: they can't choose
    it or attach to it, and their static effects (Wall, Volley, Castle, Wisdom) skip it. Your own
    supports still affect it. It no longer looks at the hand or returns to your hand.
27. ✅ **Pikeman's +2/+2** (was +3 health; changed 2026-12-04) applies once per lane, however
    many cavalry it fights, whether it attacks or blocks.
28. ✅ **Castle** also prevents Archer's end-of-combat damage (it's damage from an attacking
    non-siege creature), and Crossbowman's 2 damage when played as an attacker (since
    2026-12-05). Since 2026-12-05 it only protects its owner ("don't deal damage to you").
29. ✅ **Black market's exile** takes the most recently played currency first, until the exiled
    cards' values cover the price paid.
30. ✅ **Albert Einstein** offers the second resolution after the action fully resolves, for 1
    life (since 2026-12-05). The second resolution makes its own fresh choices: with Trade, you
    discard another card.
31. ✅ **Fires of industry** isn't a "draw from a card effect" for Socrates (it already says how
    many to draw). Since 2026-12-05 Socrates only adds to draws of two or more cards.
32. ✅ **Market** (changed 2026-12-03) looks at the top two cards of any pile (whatever your
    shop level), then draws a card. Looking changes nothing. If the pile has fewer than 2 cards,
    its discard pile is shuffled in first.
33. ✅ **Merchant and Henry George (was Beethoven) stack** (each Merchant played is another −1), and costs never go
    below 0.
34. ✅ **Breakthrough** was replaced by Inn (2026-12-03), and with it the "your shop is level X
    this turn" effect.
35. ✅ **Known cards in the opponent's hand** (from playtest feedback, as in MTG Arena). A card
    becomes known when it's revealed (Spy, Scout and Plunder reveal the whole hand) or returns to
    hand from a public zone (Recall, Storyteller, Library, Rout, Vigilance, Adam Smith, Victoria). Both starting hands (four Silvers) are known. Knowledge is tracked **by card name,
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

- **Third-party IP:** Sauron and Ring of power (Tolkien) are now The Messiah and The Message,
  and Eva is The Ancient (2026-12-04). Wololo (Age of Empires) is now Charm (2026-12-05).
- **Real people.** The clearly unacceptable one (Osama Bin Laden) is now Attila the Hun
  (2026-12-03). Having real historical figures as leaders at all is a choice to revisit.

A full retheme is planned. To support it, the new code keeps **mechanics** (stable card id, cost,
type, stats, abilities) separate from **presentation** (name, rules text, flavor, art, frame
colour) from day one.

**Renamed terms (2026-12-02):** players see **Unit** for creature and **Health** for a unit's
defense stat. Only the player-facing text changed (card texts, rules, glossary, prompts, log, UI,
the agent's state text). The code keeps `creature` and `defense` as internal names (for example
`type: 'creature'`, `defenseOf`, `view.derived.creatures`), as it does for card ids. Older notes
in these docs still use the old words.

**Card changes (2026-12-03):** "target" became "choose", and texts that choose a unit say "in
play" (Rout, Squire, Arrow runner, Springald, Paladin, Julius Caesar, Barrage, Imitate). Market,
Imitate (was Copy) and Tree of life work differently (see items 24 and 32; Tree of life gains life
equal to the blocked unit's power when it blocks). Captain 1/3, Falcon 3/2, Storyteller 1/1
with +2/+2 per legendary unit you have in play. Tree of life 1/10. Springald is ranged. Inn (discard
any number of units from your hand, gain their total base health in life) replaced Breakthrough.

**Card changes (2026-12-04):**

- **Renamed:** Overwhelm → Swarm, Eva → The Ancient, Sauron → The Messiah (now 3/5, no
  keywords), Ring of power → The Message, Engineering → Siege engineers. The Trample keyword is
  now **Overwhelming** (internal keyword id `overwhelming`). Card ids were renamed to match.
- **Removed:** Chapel, Redeploy, Artillery. **Added:** Replenish (5), Plunder (6), Storm (7),
  each 2 copies, in the removed cards' tiers.
- **Changed:** Reform, Pikeman, University, Leadership, Falcon (2/2), Library, Tree of life,
  Pegasus (Overwhelming), Dragon (see the catalog and items 26 and 27).
- **Tree of life** now gains life when its lane resolves as blocked ("successfully blocks"),
  using the attacker's power in that lane. Before, it gained life as soon as it was played to
  block, even if the attacker then got through.
- **Dragon's "when you discard this"** counts discarding from hand (by any effect, including
  the opponent's Spy, Thief or Plunder) and "its owner discards it" from play (Snipe, Springald,
  Barrage). Going to the discard pile after combat isn't discarding.
- **Plunder:** with no currency card in the opponent's hand, nothing else happens. Discarding
  units is optional; their base (printed) power counts.

**Card changes (2026-12-05):** the card texts now match the design doc exactly.

- **Renamed:** Wololo → Charm, Beethoven → Henry George (card ids renamed to match).
- **Stats:** Assassin 6/1, Pegasus 3/3.
- **Changed:** Trade ("Discard a card. If you did, …": it can be played with an empty hand and
  then does nothing; Albert Einstein's extra resolution discards another card), Recall (non-currency only), Spy (you lose 1 life, whether or not you choose a card), Genghis
  Khan (+1/+1), Socrates (draws of two or more), Captain (+1/+1), Albert Einstein (pay 1 life),
  Alchemy (gain the exiled card's printed cost plus 2; no cost counts as 0), Plunder (6 or more),
  Diamond (lose 1 life), Siege engineers (+8), Wisdom (Legendary −2/−2).
- **Text only:** Cobalt, Julius Caesar, Marcus Aurelius, Rout, Thief, Squire, Archer, Reason,
  Upgrade, Swarm, Castle, Free trade, Tree of life, Pikeman, Lifelink (still just before combat
  resolves).
- **Follow-up rulings:** Castle only protects its owner and also stops Crossbowman's damage (item
  28). Free trade no longer has a shop-level limit (Free trade is a 7-cost card, so its owner is
  always at level 7 anyway). Thief now triggers in its own "just after combat resolves" step,
  before end-of-combat effects (item 9).
- **"Block" means successfully block** (the lane resolves as blocked). Tree of life gains life
  only then. **Taunt** changed with it: while a taunt attacker isn't blocked, each new blocker
  that could block it must go there, so one weak blocker is no longer enough to free the others.

- **The Message / The Messiah** (2026-12-05): The Messiah now wins on its own, just after combat
  resolves, if The Message is attached to it. Combat damage comes first, so a defender killed by it
  has already lost. The Message only exiles its unit and gains a Messiah at the end of combat, if
  it's still attached; its "if it's on The Messiah, you win instead" clause is gone (the win comes
  first). Removing The Message before resolution (Demolish, Eagle) stops the win.

**Card changes (2026-12-08):** leader names reordered to be more chronological.

- **Renamed (same effect):** Gandhi → Joan of Arc (3), Genghis Khan → Subutai, Moses →
  Machiavelli, Socrates → Shakespeare, Elizabeth → Beethoven, Albert Einstein → Einstein,
  Leadership → Strategy. Card ids were renamed to match.
- **Replaced:** Marcus Aurelius by Socrates (2: whenever you gain life, draw a card). The old
  Joan of Arc (defending units +5 power) by Gandhi (6: at the end of your turn, gain 4 life if you
  did not attack, otherwise lose 2 life).
- **Removed:** Black market. **Added:** Crow (0/1 flying, cost 3, 2 copies, in Black market's
  tier): when played, you may discard a currency card for +X power, X being that card's value if
  played now (so Cobalt's varies).
- **Changed:** Thief (its owner draws a card instead of the opponent discarding), Attila the Hun
  (any source of damage to your opponent, on any turn), Arrow runner 1/1, Reason (the draw option
  costs a discard; with an empty hand only the Silver can be chosen), Horse archer (can't be
  blocked by infantry), University (draw 1, gain 2 life), Napoleon (attacking units only), Henry
  George (cost 5, 1 less), Strategy (draw a card per unique unit type you have in play: infantry,
  cavalry, ranged, flying, siege, legendary), Plunder (non-siege units only),
  Einstein (cost 6; any action, not only those costing 4 or less; still pay 1 life), Valor
  (+3/+2).
- **Text only:** Flanking.
- **Socrates** (changed again, 2026-12-08): "Whenever you gain life, look at the top card of your
  deck. If it's a currency card, reveal it and put it into your hand." Once per separate life gain.
  Only its owner sees a non-currency card (the log tells them which); with an empty deck nothing
  happens, since looking doesn't reshuffle (rules reference 8c).
- **Fixed:** Barrage (and Springald/Snipe-style discards) choosing an attacker and its blocker
  crashed, because the blocker leaves with its attacker first. Found by the fuzz test.

- **Dragon** (2026-12-08): "When you discard this from your hand, you lose 3 life." Only
  discards from hand count now; "its owner discards it" from play (Snipe, Springald, Barrage)
  no longer does.
- **Lifelink renamed to Devotion** (2026-12-08); card id `devotion`. Same effect.
- **Cobalt renamed to Alms** (2026-12-08); card id `alms`. Same effect.
- **Recall renamed to Revival** (2026-12-08); card id `revival`. Same effect.
- **Cancel renamed to Demolish** (2026-12-09); card id `demolish`. Same effect. The new name is a physical act, so it can have art, and it suits the supports it often hits (Wall, Castle).
- **Scorpion renamed to Springald** (2026-12-09); card id `springald`. Same effect. No period picture of the Roman bolt-thrower fits the manuscript art; a springald, its medieval successor, appears in the margins of the Romance of Alexander.
- **Catapult renamed to Mangonel** (2026-12-09); card id `mangonel`. Same effect. The art for both siege units shows trebuchets, so the names follow the medieval distinction: a mangonel is the lighter engine hauled by a rope crew, a trebuchet the heavy counterweight engine.
- **Great eagle renamed to Eagle** (2026-12-09); card id `eagle`. Same effect.
- **Fires of industry renamed to Industry** (2026-12-09); card id `industry`. The text now reads "discarding any currency cards as you draw them"; same effect.
- **Instant supports are set aside** (2026-12-08): once resolved they're out of play until combat
  cleanup, then go to "played this turn" (attacker) or the discard pile (defender). Before, they
  went there straight away, so a defender drawing mid-combat (Strategy, Thief, Socrates) could
  reshuffle one into their deck and play it again in the same combat.
- **Devotion keyword** (2026-12-10): "When combat resolves, this unit's owner gains life equal
  to its power." It's gained first in the resolution step, before any lane deals damage, so it can
  save a defender (as the Devotion card did before). Units with devotion go oldest first; "whenever
  you gain life" triggers (Socrates) run before the lanes. Sources: printed (Monk, The Messiah),
  attached (Devotion, The Message), Monastery, Monk's next unit and Beethoven. A unit fighting a
  Monk (the Monk's blockers, or the attacker it blocks) never has devotion. The battlefield shows
  a "Devotion" flag.
- **New cards** (2026-12-10): Monk (5, unit, no subtypes, 2/4 placeholder stats) and Monastery
  (6, permanent support). Monk's "the unit you play after this" is the next unit its owner plays
  while Monk is in play, this combat.
- **Changed** (2026-12-10): Devotion and The Message (grant devotion; The Message lost +3
  power), Beethoven (give a non-siege unit devotion, either side's), Einstein (draw a card when
  you play an action; the old Beethoven), Springald (−2 health; the old Paladin), Paladin (can't
  be blocked by units with less than 3 base health; checked when the blocker is played), Knight
  4/4, Barrage (−3 health, or −6 with a siege discard; any cost), Valor +2/+2, Wisdom (+1/+1),
  Flanking (4 damage per attacking unblocked cavalry or flying unit you have, as one amount,
  after every lane; a support's damage, so Castle doesn't stop it), The Messiah (devotion).
- **Tree of life** (2026-12-10): gains life only if it blocks a unit alone (the only blocker,
  and the lane resolves as blocked), and now as its lane resolves rather than just after combat
  resolves, so the life comes before later lanes' damage. "When combat resolves" effects of
  blockers run in their lane, like Archer's. "Whenever you gain life" triggers from the lanes run
  before the "just after combat resolves" step.
- **Glossary** (2026-12-10): the subtype entries (Legendary, Infantry, Cavalry, Siege) are gone;
  Taunt, Overwhelming and Blocked reworded, same rules. Taunt still only forces blocks the
  blocker can legally make (item 18).
- **Removed** (2026-12-11): Arrow runner (and its art).
  **Added:** Eager recruit (3, infantry, 1/2): +1/+1 for each friendly support affecting it,
  computed live. "Friendly" means the support's owner is the unit's owner. "Affecting" means
  attached to it, or in play with an ongoing effect that applies to it (a stat change or
  devotion: Valor, Blacksmith, Monastery, Wisdom's options, its owner's own Wall while
  attacking). One-shot effects such as Barrage don't count once they've happened.

## D. Design notes and opportunities (not committed)

- **Combat readability** is the biggest UX problem to solve. The "blocked if power < total defense
  OR defense ≤ total power" rule isn't intuitive. The UI should show a live outcome preview per
  lane ("Blocked", "3 gets through", "Overwhelms for 2"). The wording could also be simplified in the
  redesign.
- **Rules text should come from data, not free text.** Generating it from mechanics (or at least
  keeping it next to them in a lint-checked table) avoids text/code mismatches like A1, A2 and A13.
- **Keyword glossary and tooltips** (Flying, Overwhelming, Taunt, Exile, Legendary, …).
- **Balance tooling (deferred).** The bot is out of scope for now. Bot-vs-bot simulation could be
  revisited later for balancing.
- **Pacing.** Turn-1 buys, upgrade costs and the Silver price of 3 strongly shape the opening.
- **Hot-seat** is the early-testing mode. It needs a "pass the device" screen, because hands are
  hidden and the defender acts on the attacker's turn, so priority changes hands often during
  combat. Keep that screen quick, with an option to turn it off when testing alone. Online is the
  real mode for the first release.
