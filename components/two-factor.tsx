import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { Section } from "@/components/ui";
import { TwoFactorConfirm } from "@/components/two-factor-confirm";
import { disableTwoFactor, startTwoFactor } from "@/lib/actions/two-factor";
import { otpauthUri } from "@/lib/auth/totp";
import { openSecret } from "@/lib/credentials/store";
import { getDb } from "@/lib/db/client";
import { users } from "@/lib/db/schema";

export async function TwoFactor({ userId, email, required, returnTo = "/settings/account" }: { userId: string; email: string; required?: boolean; returnTo?: string }) {
  const [row] = await getDb()
    .select({ secret: users.totpSecretCiphertext, enabledAt: users.totpEnabledAt, recoveryCodes: users.recoveryCodes })
    .from(users)
    .where(eq(users.id, userId));
  const pending = row?.secret && !row.enabledAt ? (openSecret(row.secret).secret ?? "") : "";
  const qr = pending ? await QRCode.toDataURL(otpauthUri(pending, email), { margin: 1, width: 180 }) : "";

  return (
    <Section
      title="Two-factor sign-in"
      description={required ? "This instance requires an authenticator app for local accounts. Set it up to continue." : "Ask for a code from an authenticator app after your password."}
    >
      {row?.enabledAt ? (
        <div className="grid gap-3">
          <p className="text-[13px]">
            On since {row.enabledAt.toLocaleDateString()}. {row.recoveryCodes.length} recovery code{row.recoveryCodes.length === 1 ? "" : "s"} left.
          </p>
          <form action={disableTwoFactor} className="flex flex-wrap items-center gap-2">
            <input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" aria-label="Current code" required className="field w-32 font-mono" />
            <button type="submit" className="btn btn-sm">
              Turn off
            </button>
          </form>
        </div>
      ) : pending ? (
        <div className="grid gap-3">
          <p className="text-[13px]">Scan this with your authenticator app, then enter the code it shows.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR code for your authenticator app" width={180} height={180} className="rounded bg-white p-1" />
          <p className="font-mono text-xs break-all text-muted">Or enter this key: {pending}</p>
          <TwoFactorConfirm doneHref={returnTo} />
        </div>
      ) : (
        <form action={startTwoFactor}>
          <button type="submit" className="btn btn-primary btn-sm">
            Set up two-factor
          </button>
        </form>
      )}
    </Section>
  );
}
