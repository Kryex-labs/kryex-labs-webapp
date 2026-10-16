import Link from "next/link";

/* Facts: Kryex Server gateway — RS256 license, 24-hour lifetime; every
   gateway call re-checks account status, block list and device (revoked /
   signed out) in one database read; suspended → refused on the next call;
   model access and quota refusals carry a code, reset time and up to five
   alternative models. Verified against kryex-cloud gateway.py / quota.py,
   16 Oct 2026. No invented incidents or latency numbers. */
export default function Post() {
  return (
    <>
      <p className="bl-lead">
        Every request from Kryex Code to a model carries a signed license. We could trust it: check the
        signature, read the claims inside, let the call through. We decided not to rely on that alone.
        Every call through the Kryex Model Gateway also checks the live account. Here&apos;s why.
      </p>

      <h2 id="the-problem">The gap in token-based access</h2>
      <p>
        Signed tokens are a good way to prove who someone is without asking a database every time. The
        catch is in the word &ldquo;every&rdquo;. A token&apos;s claims are true at the moment it was
        issued. If an administrator suspends a person five minutes later, the token doesn&apos;t know.
        It stays valid until it expires.
      </p>
      <p>
        Kryex licenses are RS256-signed and last 24 hours. Trusting the token alone would mean a
        suspension could take up to a day to bite. For a contractor whose engagement just ended, or a
        laptop that was just reported lost, that&apos;s the wrong answer.
      </p>

      <h2 id="what-we-check">What the gateway checks, every call</h2>
      <p>
        The signature still matters — an expired or invalid license is refused outright. But on top of
        it, each call reads the current state of the caller in a single database query:
      </p>
      <ul>
        <li><strong>Is the account active?</strong> A suspended account is refused on its very next call.</li>
        <li><strong>Is it on the block list?</strong> Blocked accounts are refused.</li>
        <li><strong>Is this device still trusted?</strong> A device an admin revoked, or one signed out after the license was issued, is refused.</li>
      </ul>
      <p>
        Only then does the gateway resolve whether the person may use this model and whether they have
        quota left, and only then does the call go to the provider — whose key the client never sees.
      </p>

      <h2 id="the-cost">The cost, and why it&apos;s worth it</h2>
      <p>
        A database read on every model call isn&apos;t free. Pure token validation is cheaper, and at
        very high volume the difference is real. We think it&apos;s the right trade for this product,
        for a simple reason: the whole point of an administrator&apos;s decision is that it takes
        effect. A control that works &ldquo;eventually&rdquo; is a control you can&apos;t rely on during
        the one hour it matters.
      </p>
      <p>
        It&apos;s the same principle as the rest of Kryex: the decision is made where the authority is,
        at the moment of the action — not cached somewhere it can go stale.
      </p>

      <h2 id="clear-answers">Refusals that explain themselves</h2>
      <p>
        Live checks shouldn&apos;t mean mysterious failures. When the gateway refuses a call, it says
        why. A person without access to a model gets a clear model-access error. A person over their
        token limit is told exactly when it resets and which other models they can still use, and they
        can request more from inside the app — a request that resolves itself the moment an admin
        grants it.
      </p>

      <h2 id="takeaways">The principle</h2>
      <p>
        Prove identity with a token; decide access with live state. If you&apos;re evaluating any AI
        gateway, ask one question: <strong>if I suspend someone right now, when does their next call
        fail?</strong> The answer tells you whether the admin console is a control or a suggestion.
      </p>
      <p>
        More on the gateway in <Link href="/docs/en/model-gateway">Model Gateway for AI Coding Agents</Link>.
      </p>
    </>
  );
}
