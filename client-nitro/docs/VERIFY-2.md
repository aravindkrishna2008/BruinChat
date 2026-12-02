# Verification V2: NitroUI (feat/nitro-ui @ 563e105) vs Expo client

Verifier V2. Release build, simulator BChat-V2 (3FA9D9B1-16D5-4AC7-B1F2-A56FA981BCF2, iPhone 18 Pro, light appearance), fixture backend on :3114, driven with axe. Evidence: `/private/tmp/claude-501/-Users-aravind-Projects-BruinChat/106cdead-3074-4e20-8d8a-ebab31e39591/scratchpad/evidence/V2` (88 files, numbered in order; `L*` are the light-mode pass). Scope is the "Not verified" list of VERIFY.md. Expo source cited as `../client/<file>:<line>`. Nothing was fixed. Tab bar/theme, splash, accessibility and Switch (F5's) are not re-reported.

## Findings

No blocker, major or cosmetic-regression found in the covered flows.

| # | Sev | Screen / file | Expo behavior | NitroUI behavior | Evidence | Repro |
|---|---|---|---|---|---|---|
| 1 | minor | Media viewer video bar (`src/components/conversation/MediaViewer.tsx` ProgressBar) | Bar's pan blocks the viewer's page-swipe (`MediaViewer.tsx:808` `blocksExternalGesture(viewerPan)`), so any horizontal drag on the bar scrubs | A tap on the bar seeks correctly (43) and a slow drag (2.5 s, 80 steps) scrubs without paging (45), but a fast flick or a 1 s drag starting on the bar pages the gallery (8/15 to 9/15 or 7/15) instead of scrubbing | 39-scrubbed, 42-after-drag, 44-drag-scrub vs 45-drag-scrub2 | Open the video in mo's DM, tap to show the bar, `axe swipe` from the knob leftward in 0.6 s |
| 2 | minor (fixture) | LING 20 history for ana | Load-older via `onEndReached` (`ConversationScreen.tsx:1025-1031`) | Works (ben: `GET .../messages?before=...75`, reaches #1). But for ana the first page is already complete (50 messages, `hasMore=false`) because ana blocked cam, so RUNNING.md's "LING 20 for load older" does not hold for `normal`. Use `second` | 02-ling20, 03-ling-oldest | Launch as normal, open LING 20, scroll up |
| 3 | cosmetic (not a regression) | Delete-account modal | No keyboard avoidance (`settings.tsx:246-260`) | Same: with the keyboard up, Cancel / Delete forever sit under it | 58-delete-enabled | Settings > Delete account > tap the field |

**Finding 1, resolved (port/F6).** It did not reproduce as a gesture bug. While a video plays, the bar hides after 2.5 s and stops taking touches, as in Expo. Under heavy machine load, this review's swipes landed after the bar had hidden, so they paged the video, which matches Expo. A drag that starts on the visible bar scrubbed in every F6 run on the unfixed build. F6 still made the scrubber block the viewer's pans explicitly, matching Expo's `blocksExternalGesture` (`Modules/BChatMedia/ios/HybridNativeGestureHost.swift`). Rechecked on the merged build: a 0.15 s flick on the bar stays on 8 / 15, and a swipe on the video still pages to 9 / 15.

## Verified as matching (one line each)

- Typing indicator: another socket (ana, joined to the chat) emitting `typing` shows "Ana Lopez is typing..." above the composer and clears after the stop event (`ConversationScreen.tsx:796-805`). 06-typing.
- Swipe-to-reply: rightward drag on another's message shows "Replying to Ana Lopez" with the ✕ (`SwipeToReply.tsx:21-42`). 09-swipe-reply.
- Unsend: long-press own message shows Reply/Unsend only; alert "Unsend message? / It will be removed for everyone in this chat."; DELETE 200; bubble becomes "Message deleted" (`:718-735`, `:1068`). 11, 12, 13.
- Report submit: profile sheet > Report, reason list, optional details, "Send report" disabled until a reason is picked; POST /api/reports 201; "Thanks for reporting" alert; admin API shows the new user report (`ReportModal.tsx:20-45`). 22-24.
- Block from profile sheet: sheet shows Message/Block/Report; alert "Block Cam Nguyen? / You won't see their messages..."; POST /block 200; messages disappear; Settings > Blocked users > Unblock > DELETE 200 and empty-state copy. 25, 26, L09.
- Thread: reply-count link opens "Thread" with the root pinned above and replies below; reply sends (POST 201); the "N replies" count on the root bumps live ("2 replies" to "3 replies"). 15, 17-20.
- Mentions: "@Cam Nguyen ..." renders as a bold run (`MessageBubble.tsx:169-171, 396`); Expo has no tap handler either.
- Load older messages (as ben): paged request with `before`, scroll reaches message #1. 03.
- Muted composer: with ana/ben muted mid-session, send gives 403 and the composer swaps to "You're muted / You can read this chat but can't post until <date> at <time>." (`:870-872, 1180-1188`). 27-muted.
- Banned (`banned` user): the token is rejected with 401, session.ts clears it and the app lands on Welcome with no message, same as `../client/lib/session.ts:22-26`. Sending from an open chat after banning gives "Failed to send / Please try again." (Expo has no 401 handling in api.ts either). 28, 29.
- Terms decline (`decline`): "Don't agree — sign out" clears the token and goes to Welcome, still signed out after relaunch (`terms.tsx:57-60`). 30, 31.
- Photo pick: Add media alert (Library/Camera/Cancel), photo permission prompt, PHPicker, pending tile with ✕, send; upload fails (no Cloudinary) with "Failed to send / Could not upload this file. Please try again." and the tile is kept (`cloudinary.ts:101`, `:865-871`). 48-54.
- Video viewer: opens on the tapped item (8 / 15), plays and loops, bar with pause button, scrub bar and duration fades after ~2.5 s, tap brings it back, second tap pauses (frame frozen), tap on track seeks, ✕ closes. Silent (fixture has no audio track; not audible-checked). 37-47.
- Inbox pagination (ben, 26+ class chats): `GET /api/chats?limit=20&kind=group` then `?before=...19&limit=20`, list ends at LING 20. 05-inbox-bottom.
- Pull to refresh: slow downward drag at the top refetches `/api/chats`. Spinner not captured (response is instant). 07-pull.
- Leave class: confirm "Leave MATH 32B? / You'll be removed from this class chat..." then PUT /users/me/courses 200, back to Home with the chat gone (`info.tsx:67-100`). 32, 33.
- Archive DM: info shows "Archive conversation", PUT /archive 200, returns to Direct messages without the row (`info.tsx:186-193`). 34, 35.
- Delete account: "Delete your account?" modal copy, DELETE-gated button, DELETE /api/users/me 204, lands on Welcome (`settings.tsx:108-124`). 57, 60.
- Admin unban: Reported user page shows Unban; "Unban Evan Banned?" alert; POST unban 200; status becomes "In good standing" with an "Unbanned" history row (`[targetId].tsx:154-166`). 55, 56.
- Light-mode pass (no mismatch vs Expo styles seen): welcome, review login, home, empty inbox (copy matches `ConversationInbox.tsx:194`), conversation, thread, long-press overlay, emoji picker, report modal, delete modal, feedback modal, profile (custom orange scrollbar thumb is Expo's own, `profile.tsx:219`), settings, blocked, your reports, archived, about, privacy policy, terms doc, chat info, search, step 1, admin home with badge. L01-L20 and 22, 25, 36, 57.

## Not verified

- Profile avatar change, start-DM submit, camera capture (no camera in the simulator).
- `TERMS_REQUIRED` and `BANNED` send-error redirects (`ConversationScreen.tsx:873-876`): the server answers a banned token with 401, so `BANNED` is unreachable with a real token, and terms was not toggled mid-session.
- Tabs gate redirect to /banned for `u6banned`: only screenshotted in light (L20-u6banned), not driven further; dark was covered by V.
- Cross-user stale inbox cache and real second-user sign-in (still only review login plus fixture relaunch; each relaunch showed the new user's own data).
- Gallery grid, step 2/3, add-class modal and admin detail in light were not re-screenshotted (covered in dark by V; same style objects).
- Pull-to-refresh spinner appearance; swipe-to-reply on own message; media audio (fixture has no audio, silence is by construction).
- Tab-bar badge refresh interval, splash transition (F5 / timing under load).
