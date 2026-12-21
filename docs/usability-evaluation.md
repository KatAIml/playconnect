# PlayConnect usability evaluation

We evaluated PlayConnect's usability with three methods from the course and from HCI practice. We then fixed what we found and measured again.

| Method | What it checks | Result |
|---|---|---|
| 1. Heuristic evaluation (Nielsen's 10 heuristics) | Design problems an expert can see, rated by severity | 7 heuristics fully met, 3 with minor issues. The fixes and the remaining issues are listed below |
| 2. Scripted task walkthrough + Keystroke-Level Model | Whether every scenario task can be finished, and its cost in taps, typing and expert time | 6 of 6 tasks finished. Booking takes **7 taps, about 19 s**, against our target of under 60 s (NFR-03) |
| 3. Touch-target audit (WCAG 2.2, 2.5.8) | Whether every control on a phone is at least 24 × 24 px | **26** controls were too small before the fixes, **0** after |

The walkthrough and the audit are automated, so anyone can run them again: [`docs/usability/walkthrough.py`](usability/walkthrough.py). The raw data is in [`results-before-fixes.json`](usability/results-before-fixes.json) and [`results.json`](usability/results.json).

## 1. Heuristic evaluation

Each heuristic was checked on every screen: Home, Book, Games, Game, Inbox, Profile, Leaderboard and Staff. Severity uses Nielsen's scale: 0 = no problem, 1 = cosmetic, 2 = minor, 3 = major, 4 = catastrophe.

| # | Heuristic | What PlayConnect does | Issue found | Severity | Action |
|---|---|---|---|---|---|
| H1 | Visibility of system status | The slot grid updates live over WebSocket. Each game shows its roster count (3/4), an unread badge on Inbox, toasts after each action and the weekly quota ("1/2 left") | Some lists show plain "Loading…" text | 1 | Kept; skeleton screens are future work |
| H2 | Match between system and the real world | Words the campus already uses: court, slot, MAD prices, official team periods. Smart search understands English, French and Darija ("foot ce soir", "tennis ghedda") | "Mixed game" is not a word students use | 2 | **Fixed:** each game type now has a one-line explanation in the booking form |
| H3 | User control and freedom | Change the sport or time between booking steps, cancel a booking, leave a game, decline an invitation | Cancelling cannot be undone | 2 | **Mitigated:** a confirmation dialog shows the refund rule first |
| H4 | Consistency and standards | The same game card, time tile and chips on every list, one primary green button and one tab bar | None | 0 | |
| H5 | Error prevention | Past, team-reserved and closed hours cannot be tapped. The quota is shown before booking. The database refuses double bookings | None | 0 | |
| H6 | Recognition rather than recall | Example requests appear under the search box, filters are chips, and the reasons for each suggestion are written out | None | 0 | |
| H7 | Flexibility and efficiency of use | Experts can type one sentence in smart search, and hosts can use "Fill my team" instead of inviting players one by one | None | 0 | |
| H8 | Aesthetic and minimalist design | A clean card layout and one accent colour | Cards repeated "Newcomers welcome" both as a badge and as a reason | 1 | **Fixed:** the duplicate is removed |
| H9 | Help users recognise, diagnose and recover from errors | Errors in plain words that suggest the next step, for example "Sorry, someone just booked this slot. Please pick another time." The grid then refreshes | None | 0 | |
| H10 | Help and documentation | Hint text on every form, and demo accounts on the sign-in page | No first-visit tour | 1 | Future work: a short onboarding |

## 2. Scripted task walkthrough (Keystroke-Level Model)

A Playwright script carried out each task on a phone-sized screen (390 × 844) as the newcomer persona, Lukas. Staff used a desktop screen. The script counted the taps, the typed characters and the screens visited for each task. Expert time is estimated with the Keystroke-Level Model (Card, Moran & Newell). Each tap counts as mental preparation 1.35 s + pointing 1.1 s + tap 0.2 s, and each character typed as 0.28 s.

| Task (from our scenarios) | Completed | Taps | Typed | Screens | KLM time |
|---|---|---|---|---|---|
| T1 Set sports, level and free evenings | ✓ | 4 | 0 | 2 | 10.6 s |
| T2 Book a court tomorrow as an open (Mixed) game | ✓ | 7 | 0 | 3 | **18.6 s** |
| T3 Find an open game and ask to join | ✓ | 2 | 0 | 2 | 5.3 s |
| T4 Ask the assistant for padel tomorrow evening, open a free court | ✓ | 3 | 22 | 2 | 14.1 s |
| T5 Cancel a booking | ✓ | 3 | 0 | 2 | 8.0 s |
| T6 Staff: close a slot for maintenance | ✓ | 5 | 0 | 1 | 13.3 s |

**What it shows.** Booking takes 3 steps (FR-06: at most 3 screens) and about 19 s of expert time. This is well below the 60 s target of NFR-03. The old process meant walking to the gymnasium and waiting in line. Joining a game takes 2 taps. Smart search (T4) needs typing, so it is slower than tapping through the menus for a simple request, but it saves time when the student is unsure of the sport, day or hour.

## 3. Touch-target audit

The script measured every button, link, input and tab on each screen. WCAG 2.2 success criterion 2.5.8 (level AA) asks for at least 24 × 24 px, and 2.5.5 (level AAA) recommends 44 × 44 px.

| Screen | Interactive elements | Below 24 px, before | Below 24 px, after | Below 44 px, after |
|---|---|---|---|---|
| Home | 23 | 10 | **0** | 13 |
| Book | 11 | 0 | 0 | 5 |
| Games | 44 | 7 | **0** | 21 |
| Inbox | 6 | 0 | 0 | 0 |
| Profile | 40 | 9 | **0** | 13 |
| Leaderboard | 14 | 0 | 0 | 8 |

The undersized controls were text links ("See all", "All bookings"), the game titles used as links, and the availability checkboxes. The fix gives these links a 36 px tap area, adds padding to the title links, and makes checkboxes 24 px (`apps/web/src/styles.css`, "Usability fixes"). The controls still below 44 px are filter chips and small secondary buttons. They meet level AA, and level AAA is future work.

## 4. Next step: testing with students

These three methods find design problems and measure how much effort each task takes, but they don't replace real users. Before the pilot, the next step is a think-aloud test with 5 to 8 AUI students on their own phones. They would do tasks T1 to T6 and then fill in the System Usability Scale questionnaire, with a target SUS score above 68.
