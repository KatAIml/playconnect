import type { AuthProvider, VerifiedIdentity } from "./auth-provider.js";
import { AppError } from "../../../domain/errors.js";

/**
 * Adapter for AUI Microsoft accounts (Entra ID / Azure AD, OpenID Connect).
 * It adapts the ID token's claims ("preferred_username", "name") to VerifiedIdentity.
 * Planned work: it needs a tenant id and client id from AUI IT, so it is not
 * enabled in the deployed demo (see README, "Future work").
 */
export class AzureAdAuthAdapter implements AuthProvider {
  readonly name = "azure-ad";

  constructor(private validateIdToken?: (token: string) => Promise<Record<string, unknown>>) {}

  async verify({ idToken }: Record<string, string>): Promise<VerifiedIdentity> {
    if (!this.validateIdToken) throw new AppError(501, "AUI single sign-on is not configured yet", "NOT_CONFIGURED");
    const claims = await this.validateIdToken(idToken);
    return {
      email: String(claims.preferred_username ?? claims.email).toLowerCase(),
      name: claims.name ? String(claims.name) : undefined,
    };
  }
}
