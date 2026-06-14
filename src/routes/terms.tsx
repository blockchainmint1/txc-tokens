import { createFileRoute } from "@tanstack/react-router";
import { Layout } from "@/components/site/Layout";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Use · Omni TEXITcoin Explorer" },
      {
        name: "description",
        content:
          "Terms of use for the Omni TEXITcoin token explorer. Self-custodial, no warranties, use at your own risk.",
      },
      { property: "og:title", content: "Terms of Use · Omni TEXITcoin Explorer" },
      {
        property: "og:description",
        content: "Terms of use for the Omni TEXITcoin token explorer.",
      },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <Layout>
      <article className="prose prose-sm max-w-3xl font-mono text-foreground">
        <h1 className="text-2xl font-bold text-primary">Terms of Use</h1>
        <p className="text-xs text-muted-foreground">Last updated: June 14, 2026</p>

        <h2 className="mt-8 text-lg font-semibold"># 1. What this is</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          This site is a client-side explorer and transaction builder for Omni Layer
          (Class C) tokens on the TEXITcoin (TXC) blockchain. It is provided as a
          tool, not as a financial service. We do not custody funds, hold keys, or
          intermediate transactions.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 2. Self-custody, your responsibility</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Private keys (WIFs) you paste are used in your browser to sign transactions
          and are never transmitted to our servers. You are solely responsible for
          safeguarding your keys, verifying transaction details before signing, and
          for the consequences of any transaction you broadcast.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 3. No warranties</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The site is provided "as is" and "as available", without warranties of any
          kind. Blockchain transactions are irreversible. We make no guarantee of
          uptime, correctness of indexed data, or compatibility with any wallet or
          third-party service.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 4. Not financial advice</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Nothing on this site constitutes financial, investment, legal, or tax
          advice. Token listings are permissionless and do not imply endorsement.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 5. Acceptable use</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Do not use the site to violate any applicable law, infringe rights of
          others, or attempt to disrupt the service. We may rate-limit or block
          abusive traffic.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 6. Limitation of liability</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          To the maximum extent permitted by law, the operators of this site shall
          not be liable for any direct, indirect, incidental, or consequential
          damages — including loss of funds — arising from your use of the site.
        </p>

        <h2 className="mt-8 text-lg font-semibold"># 7. Changes</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          These terms may change. Continued use after an update constitutes
          acceptance of the new terms.
        </p>

        <p className="mt-10 text-xs text-muted-foreground">
          Part of the <span className="text-primary">honest.money</span> ecosystem.
        </p>
      </article>
    </Layout>
  );
}
