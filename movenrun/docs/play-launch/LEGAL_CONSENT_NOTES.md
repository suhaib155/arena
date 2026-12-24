# Terms, privacy and consent: how it works and what to check (12 Dec 2026)

Draft. Not legal advice. A lawyer licensed in India should review the terms,
the privacy policy and the consent flow before launch.

## What the app does

1. **Welcome screen (everyone, guest or not):** the existing checkbox, "I agree
   to the Terms and acknowledge the Privacy Policy", stored on the phone. Nothing
   starts before it is ticked.
2. **Consent screen (signed-in players, once):** after sign-in, the app asks the
   server whether this account has accepted the current version
   (`v2-2026-12-12`). If not, it shows a short notice on its own screen with
   two boxes the player ticks themselves (terms and privacy; "I am 18 or
   older") and one optional choice (motion sensors). "Agree and continue" saves
   the record on the server (`legal_consents`, backend PR #208). "Not now,
   sign out" keeps the player as a guest. Existing accounts see it at their next
   start because the version changed.
3. **Account security:** the motion sensor choice can be switched on or off at
   any time. Deleting the account erases the consent record with everything else.
4. **Changing the terms later:** bump `LEGAL_VERSION` in the app and
   `CURRENT_LEGAL_VERSION` on the server together. Every account is asked again.

If the server cannot answer, the game is never blocked; the app asks again at
the next start.

## How professional apps handle consent (what we copied, in our own words)

- **Strava:** terms and privacy policy accepted at sign-up, minimum age stated in
  the terms, health data as a separate setting the user can switch off at any
  time, and an email plus in-app notice when the terms change.
- **Google Play rules:** a prominent in-app disclosure right before a sensitive
  permission, separate from the privacy policy, and consent only by an
  affirmative tap. Closing the screen is not consent.
- **India, DPDP Act 2023 and Rules 2025:** a standalone, plain-language notice
  that lists the data and purposes; withdrawal as easy as giving consent
  (s.6(4)); the app must be able to prove consent (s.6(10)); a grievance
  contact; a link to complain to the Data Protection Board. Most duties apply
  from 13 May 2027.
- **Research:** short notices on their own screen are read and remembered far
  better than a link to a long policy (Ebert, Ackermann and Scheppler, "Bolder
  is Better", 2021, arXiv 2101.08021). Only about 2.5% of people opened a
  link-only notice.

## For a lawyer to check

- The terms as a whole, especially the liability cap, governing law and courts,
  and the Consumer Protection Act, 2019 wording.
- Whether self-declared 18+ is enough, or age verification is needed.
- Whether one combined box for terms and privacy is acceptable, or each needs
  its own box.
- Processing in the United States (Supabase, Render) and the DPDP s.16 wording.
- Whether the fair play data (risk flags, route code) needs consent or falls
  under legitimate uses, and how long it is kept.
- Whether the motion sensor step total is health data, and the Play Data safety
  answer for it.
- The 90 day reply time for complaints and rights requests (owner's choice on
  2026-12-13, which settles D-2). It is the longest the DPDP Rules allow. If a
  lawyer finds the IT Rules 2021 grievance timelines apply (for example because
  players can post names or other content), those are shorter.
- Naming an unregistered sole developer, Suhaib Ashraf, as the party to the
  terms and the person responsible for data, and whether a postal address is
  also needed (none is published for now).

## Blanks only the owner can fill

Filled on 2026-12-13 from the owner's answers: run by Suhaib Ashraf (not a
registered company), Grievance Officer Suhaib Ashraf at info@movenrun.xyz,
effective 13 December 2026 (change it to the actual publish day if later),
replies within 90 days.

Courts: Sambhal, Uttar Pradesh (owner's choice). A lawyer should confirm a small district court suits the operator and players. Liability cap: INR 1,000 or 12 months of fees, whichever is higher (owner asked for the lowest cap; India sets no fixed minimum, and a lawyer should confirm a cap this low holds up). No blanks remain.
They appear in `mobile/app/legal.tsx`, `website/terms/index.html` and
`website/privacy/index.html`.

## Web3 wording (added 2026-12-13)

Compared with STEPN's terms (read on agreement.stepn.com on 2026-12-13) and
Sweatcoin's US terms (sweatco.in/tnc-us): both say the operator can change how
rewards are earned and take back rewards gained by cheating, which MovenRun's
fair play section already does. STEPN also says wallet security is the user's
job and that tokens may have no value. MovenRun now adds a "Wallets and web3"
section: wallet and keys stay with the player, no recovery phrase is ever asked
for, sign-in is a message signature with no transaction or fee, nothing is an
investment or a promise of a future token or airdrop, and a sanctions line.

Not copied on purpose: STEPN runs from the British Virgin Islands under BVI law
and courts, and its terms bar residents of India, the US, mainland China and
others. Sweatcoin uses US arbitration with a class action waiver. Neither fits
an individual developer in India serving Indian players, so Indian law, Sambhal
courts and the consumer forum carve-out stay.

For a lawyer, before any token or on-chain reward ships: a separate legal
entity, FIU-IND registration under the PMLA for virtual digital asset services,
TDS under section 194S and the 30 percent tax on VDA gains, whether a reward is
a "scheme" under the Banning of Unregulated Deposit Schemes Act or a prize
competition, and the Play policy on blockchain content. The terms promise
separate terms and fresh consent at that point.

## Test tokens (owner's note, 2026-12-13)

Update, 2026-12-23: the app's terms no longer mention test tokens, because this
version sends none and the store form says so. If test tokens are ever sent, the
wording below goes back in first, with a new version number, and the website
says the same.

The owner plans to send players test tokens on a test network now, with a
real token launch later. The terms, privacy page and in-app text now say test
tokens may be sent on Base Sepolia, have no value, cannot be exchanged, may be
reset, carry no right to a future token, and that on-chain transfers are public
and cannot be deleted. The app itself still offers no minting or payouts; the
backend blockchain layer is read only.

For a lawyer and the Play listing: whether sending test tokens brings the app
under Google Play's blockchain-based content policy (tokenized assets) and needs
a declaration; whether any public talk of a future token or airdrop to players
could be read as a promise of value; and the Data safety answer for wallet
address use in transfers.

