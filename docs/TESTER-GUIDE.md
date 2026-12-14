# Readers of Bengaluru: tester guide

Thanks for testing. Readers of Bengaluru is a 3D Cubbon Park you walk through in your browser, where every character is a real reader. This guide shows how to get in, what to try, and how to tell us what went wrong.

**Where:** https://readers-of-bengaluru.vercel.app

**What you need:** a laptop with an up-to-date Chrome, Edge, Firefox or Safari, or a recent phone. Nothing to install. Sound helps but isn't needed.

For the full list of features and how sure we are that each one works, see [FEATURES.md](FEATURES.md).

## Known issues right now

As of the evening of 14 December 2026:

- **The live game was reported to crash after you enter Cubbon Park.** Traffic, scenery and the Go to a place list (G) went missing along with it. A fix is under way. If the game crashes for you, note what you were doing and send it in (see [Reporting a problem](#reporting-a-problem)); the title screen, joining and the admin pages are still worth testing.
- **Sign-in emails may land in spam or Promotions.** The sender shows as Readers of Bengaluru, but the address after it may be a Brevo one. Mark it "Not spam".
- **The live city may not be on yet.** If you and a friend don't see each other move in real time, that's expected for now.
- **Most of the park hasn't been seen on screen yet.** Anything that looks wrong, from a building in the wrong place to a missing statue, is worth a screenshot.

## Two kinds of code

People mix these up, so here they are side by side.

| | **Invite code** | **Sign-in code** |
|---|---|---|
| Looks like | `BLR-` and six letters or numbers, like `BLR-7HQ2KD` | Six digits, like `482913` |
| Where it comes from | A person: the admin, or a reader who already joined | An email, sent by the game each time you sign in |
| How often | Once. It lets one person in, then it's used up | Every time you sign in. Use the newest email |
| Where it goes | The **ENTER YOUR CODE** box, after **I HAVE AN INVITE CODE** | The box on the **CHECK YOUR EMAIL** screen, after you've given your email |

The invite box already shows `BLR-`, so you type only the six characters after it. A six-digit sign-in code typed there won't work, and a `BLR-` code won't work as a sign-in code.

The sign-in email may carry a link instead of, or as well as, the code. If you use the link, open it in the same browser where you asked for the email.

## For the admin: making invite codes

1. Open https://readers-of-bengaluru.vercel.app/admin and sign in with your admin email and the six-digit code from the email.
2. Open the **INVITES** tab.
3. Set **HOW MANY** (1 to 200) and, if you like, **FOR** (who they're for, like "Weekend testers").
4. Press **MAKE N CODES**.
5. Copy a code, or its link, and send one to each tester. The link opens the game with the code already filled in.

Each code lets one person in, live straight away, with no review. Codes made here don't expire until used or revoked. The list shows which codes are unused, who joined with each, and which you revoked; **REVOKE** a code if it went to the wrong person. **EXPORT CSV** downloads the list.

Setting up the email sender itself (Brevo and Supabase) is in [EMAIL-SENDER.md](EMAIL-SENDER.md). Don't paste any key or password into a chat or a commit.

## For testers: getting in

### 1. Look around first

1. Open the address above, or the invite link you were sent.
2. Press **ENTER CUBBON PARK**. You arrive invisible: you can walk around, but nobody sees you yet.
3. Walk with **W A S D** (or the arrows), hold **Shift** to run, and move the mouse to look. On a phone, your left thumb moves and your right thumb looks.

### 2. Become visible with your invite code

1. Press **V** (or **BECOME VISIBLE** in the pause menu, **Esc**).
2. Choose **I HAVE AN INVITE CODE**.
3. Type the six characters of your `BLR-` code and press **CHECK**. If you opened an invite link, it's already filled in. You'll see who invited you.
4. **WHERE DO WE REACH YOU?** Enter your email. This is where your sign-in code will go.
5. **PICK YOUR LOOK:** choose your character.
6. **WHO ARE YOU?**, **WHAT ARE YOU READING?**, **WHERE CAN PEOPLE FIND YOU?** and **WHERE DO YOU HANG OUT?**: fill in your reader profile. Everything here is shown to other readers, so leave out anything private.
7. **GO LIVE.**
8. Open the email from Readers of Bengaluru (check spam and Promotions) and type the six-digit code into the game, or open its link in the same browser. You're live in the city.

No invite code? Choose **APPLY TO JOIN** instead. You fill in the same profile and answer one question; the admin reviews it, and the decision comes by email. Applying is free.

### 3. Coming back later

Press **L** (or **SIGN IN** in the pause menu), enter your email, then type the new six-digit code from the email. There are no passwords.

## Controls

| Key | What it does |
|---|---|
| W A S D or arrows | Walk |
| Shift | Run |
| Mouse | Look around |
| E | Talk to the reader in front of you |
| F | Find a reader by name, kind of reader or a book on their shelf |
| X | Stop following the guide line |
| G | Go to a place: jump to a meeting point |
| Z | Bigger or smaller mini map (or click the mini map) |
| B | Open the library card, near the State Central Library or the Children's Library |
| V | Become visible, or your profile once you've joined (SHELF is in here) |
| N | Your status |
| I | Your invite codes |
| J | Show or fold away the missions |
| C | Connections and chat |
| L | Sign in |
| H | Play in this tab, if the game is open somewhere else too |
| M | Mute |
| Esc | Pause menu |

The pause menu's CONTROLS list doesn't show G, Z, B, X or H yet; they work all the same.

On a phone: left thumb moves, right thumb looks, and tap a reader to talk. **Full screen** is in the pause menu; on iPhone, use Share → Add to Home Screen instead.

## Things to try

Tick off what works and send us anything that doesn't.

**Before joining**
- [ ] The title screen loads and ENTER CUBBON PARK takes you in.
- [ ] You can walk, run and look around without falling through the ground or getting stuck.
- [ ] Vidhana Soudha, the State Central Library and the metro entrances are where you'd expect them.
- [ ] Traffic moves on the roads and people walk the paths.
- [ ] Road signs and building boards read correctly, in Kannada and English.
- [ ] **G** lists meeting points and takes you to the one you pick.
- [ ] The mini map shows you as a red arrow, and **Z** makes it bigger.
- [ ] **B** near the State Central Library opens its library card.
- [ ] The portal takes you to Koramangala or HSR Layout, and back.
- [ ] Night falls on Bengaluru's real clock. Add `?time=19:30` or `?time=09:00` to the address to see night or morning.
- [ ] **E** near a reader opens their profile and shelf.
- [ ] **F** finds a reader and the guide line leads you there.

**Joining and after**
- [ ] Your invite code is accepted and shows who invited you.
- [ ] The sign-in email arrives, and the code (or link) gets you in.
- [ ] Your character and name plate appear, with the book you're reading.
- [ ] **N:** set a status; it shows over your head.
- [ ] **V → SHELF:** import a backup file from the [Personal Book Library](https://webobite.github.io/personal-book-library/). Up to 30 books come in.
- [ ] **J:** the FIRST CHAPTER missions tick off as you do them.
- [ ] **I:** your own invite codes are there, and copying one works.
- [ ] **C:** send another tester a connection request; once they accept, chat both ways.
- [ ] Open the game in a second tab: the first one pauses, and **H** brings it back.
- [ ] Sign out from the pause menu, then sign back in with **L**.

**On a phone**
- [ ] Thumb controls work, and the game stays smooth enough to walk around.
- [ ] Full screen (or Add to Home Screen on iPhone) works.

## Reporting a problem

Send your report to whoever invited you. A useful report has:

- **What you did**, step by step, and **what happened** instead of what you expected.
- **A screenshot or screen recording**, if you can.
- **Your device and browser**, like "MacBook, Chrome" or "Pixel 7, Chrome".
- **The time it happened**, and roughly where in the park you were (the nearest landmark helps).
- If the game crashed or showed an error page, a photo of the screen.

Don't include your sign-in code or anything private in a report.

## What other readers see

- Your character, your name plate, your status, and the profile you filled in.
- Your shelf, if you import one: only titles, first authors and whether you're reading, finished or want to read each book. Notes, ratings and progress stay on your device.
- The readers marked as samples are fictional, and step aside once 8 real readers have joined.
