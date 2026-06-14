import { createFileRoute } from "@tanstack/react-router";
import { Layout } from "@/components/site/Layout";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy · Omni TEXITcoin Explorer" },
      {
        name: "description",
        content:
          "Privacy policy for the Omni TEXITcoin token explorer. Keys never leave your browser.",
      },
      { property: "og:title", content: "Privacy · Omni TEXITcoin Explorer" },
      {
        property: "og:description",
        content: "Privacy policy for the Omni TEXITcoin token explorer.",
      },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <Layout>
      <article className="prose prose-sm max-w-3xl font-mono text-foreground">
        <h1 className="text-2xl font-bold text-primary">Privacy Policy</h1>
        <p className="text-xs text-muted-foreground">Last updated: June 14, 2026</p>

        <h2 className="mt-8 text-lg font-semibold"># 1. Keys never leave your browser</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          WIF private keys you paste to sign transactions or messages are processed
          entirely in your browser. They are not sent to our servers, not logged,
          and not stored.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 2. What we do see</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Standard web request metadata reaches our infrastructure (IP address,
          user-agent, requested path, timestamp). We use it to operate the site,
          debug errors, and prevent abuse.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 3. What we store</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A small backend registry stores optional token icon overrides: property
          id, icon URI, issuer address, and a signed proof from the issuer. All
          on-chain data shown in the explorer is fetched from the TEXITcoin
          blockchain via Omni Core RPC and is public by nature.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 4. Cookies & local storage</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          We use browser <code>localStorage</code> to remember your theme
          preference. No tracking cookies, no third-party advertising pixels.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 5. Third parties</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The explorer talks to a TEXITcoin Omni RPC endpoint and, for icons, to
          IPFS gateways. Those services see request metadata under their own
          policies.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 6. Contact</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Questions? Reach out through the honest.money channels.
        </p>

        <p className="mt-10 text-xs text-muted-foreground">
          Part of the <span className="text-primary">honest.money</span> ecosystem.
        </p>
      </article>
    </Layout>
  );
}
