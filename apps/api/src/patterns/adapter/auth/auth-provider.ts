/**
 * DESIGN PATTERN: Adapter (structural) - sign-in
 *
 * The rest of the app only knows the AuthProvider interface (the "target").
 * AUI's real identity system is Microsoft Entra ID (Azure AD) over OpenID Connect,
 * which speaks in ID tokens and claims, not in our types. Each identity system
 * gets an adapter that converts its interface into ours.
 *
 * Today the deployed demo uses AuiEmailAuthAdapter (email + password, @aui.ma only),
 * because AUI IT has not yet approved SSO. Switching to SSO = configure the
 * Azure adapter; the controllers and services do not change.
 */
export interface VerifiedIdentity {
  email: string;
  name?: string;
}

export interface AuthProvider {
  readonly name: string;
  /** Checks the credentials and returns who the person is, or throws. */
  verify(credentials: Record<string, string>): Promise<VerifiedIdentity>;
}
