/**
 * Who processes personal data for MovenRun, and where.
 *
 * One list, used by the account data report (accountData.ts) and mirrored by
 * docs/play-launch/PROCESSOR_REGISTER.md and the privacy policy's "Service
 * providers" section. `accountData.test.ts` fails if the doc and this
 * list name different providers, so a new vendor cannot be added to one and
 * forgotten in the other.
 *
 * `role` follows the DPDP Act's terms: a "processor" handles data on
 * MovenRun's behalf under a contract; an "independent" party also uses the
 * data for its own purposes under its own terms (Google says the Maps SDK
 * does), so it is disclosed but MovenRun cannot answer for its processing.
 * Whether a party is a processor or independent is a legal reading, recorded
 * in the register as needing sign-off.
 */

export interface DataProcessor {
  /** Stable key, also used as the register row id. */
  key: string;
  name: string;
  role: "processor" | "independent";
  purpose: string;
  data: string;
  /** Where the data is processed. Every entry today is outside India. */
  location: string;
}

export const DATA_PROCESSORS: readonly DataProcessor[] = Object.freeze([
  {
    key: "supabase",
    name: "Supabase, Inc.",
    role: "processor",
    purpose: "Sign-in (Supabase Auth) and the database that stores account data",
    data: "Account, sign-in methods and email address or wallet address, sign-in sessions, verified session summaries, security events",
    location: "United States (AWS us-east-1)",
  },
  {
    key: "render",
    name: "Render Services, Inc.",
    role: "processor",
    purpose: "Runs the MovenRun account service (API)",
    data: "Requests in transit, including the route points of a session being verified (held in memory only) and the network address",
    location: "United States",
  },
  {
    key: "vercel",
    name: "Vercel Inc.",
    role: "processor",
    purpose: "Hosts the movenrun.xyz website, including the sign-in and account deletion pages",
    data: "Standard request information such as network address and browser type",
    location: "Global edge network; United States company",
  },
  {
    key: "google-sign-in",
    name: "Google LLC (Google Sign-In)",
    role: "independent",
    purpose: "Authenticates Continue with Google",
    data: "Google account email address, name, profile picture link and Google account id, shared with Supabase Auth",
    location: "United States and Google's global infrastructure",
  },
  {
    key: "google-maps",
    name: "Google LLC (Google Maps SDK for Android)",
    role: "independent",
    purpose: "Displays the map",
    data: "Map area shown, device and SDK details, network address, SDK crash data, a Maps SDK identifier, map interactions",
    location: "United States and Google's global infrastructure",
  },
  {
    key: "google-play",
    name: "Google LLC (Google Play)",
    role: "independent",
    purpose: "Distributes the app; provides aggregated crash and performance statistics",
    data: "Install and Android vitals data under Google's terms",
    location: "United States and Google's global infrastructure",
  },
  {
    key: "expo",
    name: "650 Industries, Inc. (Expo)",
    role: "processor",
    purpose: "Builds the Android app (EAS Build); receives no player data from the app",
    data: "None about players. Build configuration and the app signing keystore (EAS-managed credentials)",
    location: "United States",
  },
]);

/** Personal data MovenRun holds or causes to be held that is not in its own database. */
export const DATA_HELD_ELSEWHERE: readonly string[] = Object.freeze([
  "On your phone: game progress (XP, streak, quests, zones), saved route reviews without coordinates, and any session waiting to be sent (at most 7 days). Not readable by our server; removed by Delete account in the app or by uninstalling.",
  "At our sign-in provider (Supabase Auth): your sign-in record, with your Google email, name and picture link, or your public wallet address. Removed when your account deletion completes.",
  "Provider logs: our sign-in, hosting and website providers keep their own operational logs for the periods their terms set.",
]);

export const PRIVACY_CONTACT = Object.freeze({
  email: "info@movenrun.xyz",
  signedAs: "Team MovenRun",
  /** The DPDP Rules cap a published grievance response period at 90 days. The published period is an owner decision. */
  maxResponseDays: 90,
});
