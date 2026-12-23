import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Screen } from "@/components/Screen";
import { ScreenHeader } from "@/components/ScreenHeader";
import { LegalLinks } from "@/components/LegalAcceptance";
import { LEGAL_VERSION } from "@/lib/education";
import { colors, spacing, type } from "@/theme";

/* Draft, not legal advice. Square brackets mark details only the owner can
   fill in. Keep these in step with the website's /privacy/ and /terms/ pages. */
const PRIVACY = [
  ["Who we are", "MovenRun is run by Suhaib Ashraf, an individual developer in India. MovenRun is not a registered company. Questions about your data go to info@movenrun.xyz. Our Grievance Officer is Suhaib Ashraf, info@movenrun.xyz."],
  ["Location and maps", "Location is used in the foreground during an active movement session or when you explicitly tap Locate me on a map. Locate me requests a single fix; it does not start workout tracking. MovenRun does not record background location. Map providers receive map-area requests to display real tiles; viewing a map is not an entirely offline activity."],
  ["Session verification", "When an account service is configured and you are signed in, saving a session can send its route to MovenRun for verification. Pending verification routes are account-scoped, kept on this device for up to seven days, and deleted on expiry, discard or sign-out. Without that service, progress remains on this device."],
  ["Unsaved walks", "While you record a walk, MovenRun keeps one copy of it on this device, with its route, so you don't lose it if the app closes. The copy is deleted when you save or discard the walk, record a new one, sign out, reset local progress, or sign in to an account it was not recorded with. It is also deleted if your sign-in ends. If none of these happens, it is deleted the first time you open the app after 24 hours. Keeping this copy does not send it to MovenRun."],
  ["Fair play checks", "When a session is verified, MovenRun checks it for signs of cheating, such as impossible speed, a mock location app or a route replayed from another session. It keeps the result as short risk flags and a one-way code made from the route, which cannot be turned back into the route. These are used only to keep the game fair."],
  ["Motion sensors (optional)", "Motion sensors are off unless you switch them on. If you do, an app version that supports it counts steps during a move and sends only the step total with the session, to check the distance was walked or run. You can switch this off at any time in Account security."],
  ["Progress and sharing", "Progress history, route reviews and passport summaries do not contain coordinates or a route path. A visual share image can show your route and recognizable places. Endpoint redaction is on by default. Sharing sends the image to the app you choose; review it before sharing."],
  ["Account data", "You can sign in with Google or with a crypto wallet. Sign-in runs through Supabase Auth. With Google, MovenRun receives your email address; with a wallet, only your public wallet address and a signed sign-in message. If we send you test tokens on a test network, we use that address, and the transfer is public and permanent on the blockchain. MovenRun also stores your sign-in sessions and a summary of each verified session: distance, time and the coarse map cells crossed. Raw GPS points are used to verify a session and are not stored on the server. There are no ads and no analytics or crash-reporting SDKs. We do not sell your data."],
  ["Your consent record", "When you agree with an account, MovenRun stores which version of these terms you accepted, your confirmation that you are 18 or older, your motion sensor choice and the time. This lets us show what you agreed to. It is deleted with your account."],
  ["Your choices", "Location permission is requested separately through your device. This acknowledgment does not replace OS permissions. You can stop or discard a move, sign out, or reset local progress. Help-guide choices and this policy acknowledgment are stored for this installation, without account or location details. If you sign in, your acceptance is also recorded with your account."],
  ["Your rights", "Under India's Digital Personal Data Protection Act, 2023, you can ask to see a summary of your data, correct or erase it, withdraw consent and name someone to act for you. Write to our Grievance Officer. We reply within 90 days. If you are not satisfied, you can complain to the Data Protection Board of India."],
  ["Age", "MovenRun is for people 18 or older, with or without an account. Guests play without an account, and their progress stays on the device."],
  ["Where data is processed", "Our sign-in provider (Supabase) and our server host (Render) keep account data in the United States, and Google processes map requests. We use them only to run MovenRun."],
  ["Deleting your account", "Request deletion of your account at any time in Account security. This starts removal of your account data, sign-in sessions and verified sessions from MovenRun and clears progress on this device. Removal of the Google or wallet sign-in record is requested at the same time and can take longer to finish. The app shows \"Deletion requested\" or \"Deletion pending\" until completion is confirmed. Your Google account and wallet themselves are not affected. You can also request deletion on the MovenRun website at movenrun.xyz/account-deletion."],
  ["Changes", "If this policy changes in a way that matters, we will show the new version in the app and ask again before it applies to your account."],
];
const TERMS = [
  ["About this version", "MovenRun is a movement game. XP, levels and badges are in-app progress with no cash value. This version offers no purchase, reward payout or minting, and has no real token. A wallet is used to sign in, and we may send test tokens to it. MovenRun never holds your wallet or asks it to approve a transaction or payment. Your ground on the map is a personal preview on this device. It is not ownership of any place."],
  ["Wallets and web3", "If you sign in with a wallet, it and its keys stay with you. MovenRun will never ask for your recovery phrase or private key. Signing in only signs a short message: it costs nothing, moves nothing and cannot approve a payment, and we cannot recover a lost wallet. Nothing in MovenRun is an investment or financial advice. While MovenRun is being tested, we may send test tokens to your wallet on a public test network (currently Base Sepolia). They have no value, cannot be exchanged for money or a real token, and may be reset or removed at any time. Your progress and test tokens are not a claim to a future token or airdrop. If we launch a real token later, it will have its own terms and we will ask you first. You may not use MovenRun if you are on a government sanctions list or where it would break the law."],
  ["Who can use MovenRun", "MovenRun is for people 18 or older, whether you play as a guest or with an account. By starting to play you confirm that you are. Keep your sign-in to yourself; you are responsible for what happens in your account."],
  ["Move with care", "Choose safe places and activities suitable for you. Pay attention to your surroundings and stop when you need to. Quest timers and GPS estimates are game features, not medical or navigation advice. MovenRun is not a medical device. Check with a doctor before starting a new exercise routine, and you take part at your own risk."],
  ["Fair play", "Record only moves you made yourself, on foot. Do not use a mock location app, change GPS data, record a ride as a run, share an account or automate the app. MovenRun checks sessions for cheating and may reject a session, remove progress or close an account that breaks these rules."],
  ["Respect people and places", "Follow local laws and traffic rules. Do not enter private or closed places. Do not use MovenRun to follow, harass or find anyone. Share images of other people only with their permission."],
  ["Accounts and availability", "You can explore without an account. Google and wallet sign-ins are separate accounts. New accounts are limited to 1,000 during the first release. Sign-in and session verification require an available account service. Local progress is not a promise of cloud backup or future rewards."],
  ["Permissions and sharing", "Use the device permission controls to manage location access. Share only images you are comfortable sending to the selected app, and retain the map provider attribution in shared map images."],
  ["Your content and ours", "Your routes and share images stay yours. You let MovenRun process your sessions to run the game, check fair play and show your progress. The MovenRun name, app and designs belong to Suhaib Ashraf."],
  ["Ending your use", "You can stop using MovenRun and delete your account at any time. We may suspend or close an account that breaks these terms, and we will say why unless the law or safety stops us."],
  ["Limits", "MovenRun is offered as it is, while in its first release, and may change or pause. As far as Indian law allows, we are not responsible for indirect losses. Nothing here limits rights you have under law that cannot be limited."],
  ["Changes, law and contact", "If these terms change in a way that matters, we will show the new version in the app and ask again before it applies to your account. These terms follow the laws of India, and the courts at Sambhal, Uttar Pradesh decide disputes. Contact info@movenrun.xyz. Grievance Officer: Suhaib Ashraf, info@movenrun.xyz."],
];

export default function LegalScreen() {
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  const privacy = kind === "privacy";
  return <Screen>
    <ScreenHeader title={privacy ? "Privacy Policy" : "Terms of Use"} />
    <ScrollView contentContainerStyle={styles.content}>
      {(privacy ? PRIVACY : TERMS).map(([title, body]) => <View key={title} style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </View>)}
      <Text style={styles.version}>Version {LEGAL_VERSION}</Text>
      <LegalLinks />
    </ScrollView>
  </Screen>;
}
const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingVertical: spacing.lg, paddingBottom: spacing.xxl }, section: { gap: spacing.sm },
  heading: { ...type.heading }, body: { ...type.body }, version: { ...type.caption, color: colors.textFaint },
});
