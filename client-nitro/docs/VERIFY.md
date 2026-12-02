# Verification V: NitroUI (feat/nitro-ui @ 563e105) vs Expo client

Verifier V. Release build on simulator BChat-V (A67365A8-5077-46C2-ABEC-38563DA8F3EA, iPhone 18 Pro), fixture backend on :3112, driven with axe. Evidence dir: `/private/tmp/claude-501/-Users-aravind-Projects-BruinChat/106cdead-3074-4e20-8d8a-ebab31e39591/scratchpad/evidence/V`. Expo source cited as `../client/<file>:<line>`. Nothing was fixed. Machine load was very high (load avg >100, other workers building), so no timing conclusions are drawn.

Coverage is a breadth sweep, not exhaustive. Items in "Not verified" were not exercised.

## Findings

| # | Sev | Screen / file | Expo behavior | NitroUI behavior | Evidence | Repro |
|---|---|---|---|---|---|---|
| 1 | major | Tab bar, dark mode (`src/navigation` tabs) | Active label brand orange, inactive muted gray on `colors.tabBar`, Quicksand 11 medium (`../client/app/tabs/_layout.tsx:77-84`) | Native iOS 26 tab bar. In dark mode the selected pill is solid black and the active label/icon is a dark red-brown that is barely legible; inactive labels (Home/Profile/Admin/Settings) are near-invisible dark gray. Label font is the system font, not Quicksand. | 31-settings-dark.png, 70-admin-launch.png, 71-admin.png | Settings > Appearance > Dark; look at the tab bar |
| 2 | minor | Native launch screen / splash | Splash is the themed gradient (`app/auth/logo/logo.tsx:30`, dark backdrop `context/ThemeContext.tsx:103`) | With a saved Dark theme, the first frame after launch is a flat light cream screen with the logo (and home indicator), then it flips to the dark gradient splash: a light flash in dark mode. | 97-splash.png then 98-trans1.png | Set Dark, relaunch, screenshot at 0.5 s and 1.4 s |
| 3 | minor | Accessibility tree (all screens, `src/ui`) | `accessibilityLabel/Role` set, e.g. unread chat label "<title>, unread" (`components/conversation/ConversationInbox.tsx:226`), "Back", "Open direct messages" (:157), header role | None of these are exposed: back arrows are unlabeled Images or "←" text, tabs/rows have no labels, unread state is visual only, About link "bchatucla.com" is not in the a11y tree. VoiceOver would be unusable. Known gap (renderer has no a11y props). | describe-ui dumps on every screen, e.g. 19-unread.png | `axe describe-ui` on home with an unread chat: no "unread" label |
| 4 | minor | Push registration (`../client/app/_layout.tsx:19`) | Returns early on simulators (`!Device.isDevice`), so no prompt in simulator | The system notification permission prompt appears on first launch in the simulator. On a device both prompt; this is a simulator-only difference and cannot be compared to Expo here. | first screenshot of run (welcome with sheet) | Fresh install, launch |
| 5 | cosmetic | Notification switches (`settings`, admin "Remove this message") | RN Switch with `trackColor` | Custom switch: white thumb with a visible blue outline in light mode, thumb looks heavier than UIKit/RN. Functional. | 30-settings.png, 74-resolve.png | Settings tab |
| 6 | cosmetic | Welcome review form keyboard | No keyboard avoidance, fields sit under the keyboard | Same (not a regression): after typing the email, the Password field and Sign in button are under the keyboard. Return does not move focus to password; user must dismiss the keyboard first. | 05-review-filled.png | Welcome > App Review sign in > type email |
| 7 | minor | Cross-user sign-in (partially verified) | Sign out clears inbox cache and read state (`ConversationInbox.tsx:41-45`) | Sign out lands on Welcome and the reviewer account afterward showed only its own chat (no ana data). Could not test sign-in as a second real user without relaunch because Google sign-in is the only non-review path; see Not verified. | 61-after-signout.png, 62-reviewer-home.png | Settings > Sign out > review login |

No blocker found. No data-loss or crash was observed in any flow exercised.

## Verified as matching (one line each)

- Launch, signed-out: native launch > splash > Welcome; copy, order, Google button with G icon, "App Review sign in" link all match `welcome.tsx:132-155`.
- Review login form: Email/Password fields, secure entry, disabled until filled; bad password shows "Incorrect email or password" in place; good password routes to tabs. Server logs 401/200 as expected.
- Google Sign-In button reaches the native Google "Wants to Use accounts.google.com" sheet; Cancel returns to Welcome with no error.
- Signed-in launch: splash then tabs (relaunch persistence of session and of Dark theme confirmed).
- Terms (user tess): all 4 rules, links, checkbox, disabled "Agree and continue" until checked, "Don't agree — sign out" copy; accepting PUTs terms and routes to step1 (not onboarded) as `terms.tsx:48`.
- Onboarding step1 (year list, Continue), step2 (major field, goals, "Continue to Courses"), step3 (Add Class dashed card, search modal, MATH 32B result, course card with remove, "Add More Classes", Continue in list footer) and final save routes to home; DB has year/major/goal/courses.
- Banned screen (u6banned): title, both body paragraphs, "Email bchatdevx@gmail.com", "Read the Terms of Service", "Sign out" match `banned.tsx`.
- Tabs: Home/Profile/Settings for a normal user; Admin tab appears for admin with red badge showing pending count (4); badge/list drop to 3 after resolving.
- Inbox: group chat rows with initials avatar, preview, time (HH:MM today, Yesterday, weekday), header icons; focus refresh reorders by last message.
- Unread: chat posted by another user while on another tab shows bold title, orange time and dot after tab switch; opening the chat and going back clears it (read state works with the conversation screen).
- Direct messages screen: title, back, "Message" starter, DM rows (media user).
- Conversation: header (back, title, search, "•••"), bubbles own/other with sender name and empty avatar circle as Expo, date separators, reaction pill, composer (+, input, send), opens at bottom.
- Send message: POST 201, appears right-aligned; keyboard lifts composer; live receive via socket of a message from another user appears without refresh.
- Long-press overlay: reaction row (thumb, heart, laugh, party, eyes, +) and actions Reply/Report/Block for others' messages; react POSTs and pill appears; Reply shows "Replying to <name>" bar with preview and ✕, reply sends.
- Chat info: course card (Subject/Number/Title), Members (n) with "(you)", Leave class button, Search messages button; search works (field autofocus, Search button, result card with sender/time/text, empty hint copy).
- Media (media user): grid tiles (single, pairs, wide, "+3" overflow), video tile with ▶ and 0:04 badge, viewer with "7 / 15" counter and ✕, horizontal swipe to next item, dismiss returns to chat, gallery "6 photos" grid with ✕.
- Settings: Appearance (System default/Light/Dark with ✓), Notifications switches and subtext, Privacy & safety rows + hint, Archive, Support (Send feedback, Contact us + email, About), Legal, Sign out, Delete account; copy and order match `settings.tsx:126-241`. Theme choice applies instantly and persists across relaunch.
- Feedback modal: placeholder, Submit POSTs /api/feedback 201, "Thanks! / Your feedback was submitted." alert.
- Sign-out confirm alert ("Sign out? / You'll be taken back to the sign-in screen.") then Welcome.
- Profile: name, "Junior · Computer Science", Courses/Chats/Messages stats, My Courses list, Edit Courses.
- Blocked users (Cam Nguyen + Unblock), Your reports (Under review / Action taken pills, previews, reason · date), Archived Classes (static placeholder rows identical to Expo's hard-coded list), About BChat (title, tagline, underlined link, "Made by UCLA DevX", "Version 1.1.0" pinned at bottom), Terms of Service (long text renders, bullets).
- Edge-swipe back from a pushed screen (Terms) returns to Settings.
- Admin list: header, "N waiting for review. Handle within 24 hours.", Pending/Resolved segmented control, rows with reason and Banned/Muted tags, "2 reports" chip.
- Admin detail: user card, moderation history, report list, message context, Take action options (Remove this message toggle, No violation/Warn/Mute/Ban hints), internal note, "Resolve N reports"; Warn > "Confirm action / This will warn Cam Nguyen." > POST /api/admin/reports/resolve 200 > returns to list with count decremented.
- Admin user report: "Muted until Dec 7, 2026" + Unmute button > "Unmute Dana Muted?" alert > POST unmute 200 > "In good standing"/"Unmuted" shown.
- Dark mode (viewed): settings, home, chat, overlay, info, reports, About, admin list/detail, terms, step3, add-class modal all use the Expo dark palette (except item 1).

## Not verified (honest gaps)

- Real in-app sign-in as a second user (only review login available), stale inbox cache/socket/read state across users beyond the review account.
- Typing indicator, swipe-to-reply gesture, unsend, report modal submit, block, thread screen, mentions highlight, load older, pagination (maya), pull to refresh, start-DM submit, muted-user composer state (dana has no chat in fixture), camera/photo picker and upload error UX, video playback (silent), leave class, archive conversation, delete account modal, profile avatar change, Unban, banned token, decline path, tabs gate redirect for banned/terms from tabs, light-mode pass of every screen, tab-bar badge refresh interval, splash to tabs transition animation (not measurable under load).
- Pixel-level comparison against a running Expo build was not done; comparison is against Expo source and its defined palette.
