import type { Metadata } from "next";
import { glassCard } from "@/lib/ui";

export const metadata: Metadata = {
  title: "Privacy Policy — plumes",
  description: "How plumes handles your recordings, location and account data.",
  alternates: { canonical: "/privacy" },
};

const EFFECTIVE_DATE = new Date("2026-05-20").toLocaleDateString("en-GB", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

export default function PrivacyPage() {
  return (
    <>
      <div
        aria-hidden
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          backgroundImage: "url(/backgrounds/credit-bg.svg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      />

      <div className="relative z-10 flex-1 flex flex-col items-center px-5 max-w-md mx-auto w-full gap-6 pt-4 pb-16 text-white">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Privacy Policy</h1>
          <p className="text-xs text-white/40 mt-1">Effective {EFFECTIVE_DATE}</p>
        </div>

        <div className="h-16" />

        <Section title="What we collect">
          <P>
            plumes stores the following data on your device: audio recordings you
            make, GPS coordinates tagged to each sighting, species identification
            results, badges earned, and your daily streak. None of this leaves
            your device unless you choose to sign in.
          </P>
          <P>
            If you sign in — with Google or with a sign-in link sent to your
            email — we also store your email address and your display name (and,
            with Google, your profile photo) so other users you follow can see
            your activity. With email sign-in, the display name is the one you
            choose, and your email is used only to send you sign-in links. Your sighting metadata (species, date, location — but{" "}
            <strong>not</strong> audio) is then mirrored to our cloud database.
          </P>
        </Section>

        <Section title="How we use your data">
          <P>
            Audio recordings are sent to our BirdNET server solely to identify
            the species. They are not stored after the request completes.
          </P>
          <P>
            GPS coordinates are used to look up which birds are expected in your
            area and to tag sightings on your personal map. They are never sold
            or shared with advertisers.
          </P>
          <P>
            We use Vercel Analytics to measure page performance and basic usage
            patterns. This data is anonymous and aggregated — no individual
            profiles are built.
          </P>
        </Section>

        <Section title="Third-party services">
          <ul className="space-y-2 text-sm text-white/80">
            <li><Pill>Firebase / Google</Pill> Authentication and cloud data sync</li>
            <li><Pill>BirdNET</Pill> Cornell Lab of Ornithology — audio identification</li>
            <li><Pill>eBird</Pill> Cornell Lab of Ornithology — regional species data</li>
            <li><Pill>xeno-canto</Pill> Bird sound recordings</li>
            <li><Pill>Wikipedia</Pill> Species descriptions and images</li>
            <li><Pill>OpenStreetMap / Nominatim</Pill> Reverse geocoding (location → city name)</li>
            <li><Pill>Vercel</Pill> Hosting and anonymous analytics</li>
          </ul>
          <P>
            Each of these services has its own privacy policy. We share only the
            minimum data required for the feature to work.
          </P>
        </Section>

        <Section title="Your rights (GDPR)">
          <P>
            If you are in the European Economic Area you have the right to access,
            correct, export, or delete your personal data at any time.
          </P>
          <ul className="space-y-1.5 text-sm text-white/80 list-disc list-inside">
            <li><strong>Access & export</strong> — coming soon via the profile page</li>
            <li><strong>Deletion</strong> — use "Delete account" in your profile to erase all data</li>
            <li><strong>Opt-out</strong> — you can use plumes without signing in; no cloud data is stored in that case</li>
          </ul>
        </Section>

        <Section title="Data retention">
          <P>
            Local data stays on your device until you delete it or uninstall the
            app. Cloud data is deleted immediately when you delete your account.
            Anonymous analytics data is retained for 90 days by Vercel.
          </P>
        </Section>

        <Section title="Children">
          <P>
            plumes is not directed at children under 16. We do not knowingly
            collect personal data from anyone under 16. If you believe a child
            has provided us with personal data, please contact us so we can
            delete it.
          </P>
        </Section>

        <Section title="Contact">
          <P>
            For any privacy-related questions or requests, email us at{" "}
            <a
              href="mailto:plumesapp@proton.me"
              className="underline underline-offset-2 text-white"
            >
              plumesapp@proton.me
            </a>
            .
          </P>
        </Section>

        <p className="text-xs text-white/30 text-center mt-4">
          Made with ♥ in Madrid
        </p>
      </div>
    </>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`w-full ${glassCard} p-5 space-y-3`}>
      <p className="text-xs uppercase tracking-widest text-white/50 font-medium">
        {title}
      </p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-white/80 leading-relaxed">{children}</p>;
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded-full bg-white/15 border border-white/25 px-2 py-0.5 text-xs font-medium text-white mr-1">
      {children}
    </span>
  );
}
