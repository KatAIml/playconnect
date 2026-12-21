import bcrypt from "bcryptjs";
import type { AuthProvider, VerifiedIdentity } from "./auth-provider.js";
import { userRepo } from "../../../repositories/user.repository.js";
import { unauthorized } from "../../../domain/errors.js";

/** Adapter for the demo: checks a bcrypt-hashed password stored in our own database. */
export class AuiEmailAuthAdapter implements AuthProvider {
  readonly name = "aui-email";

  async verify({ email, password }: Record<string, string>): Promise<VerifiedIdentity> {
    const user = await userRepo.findByEmail((email ?? "").toLowerCase().trim());
    if (!user || !(await bcrypt.compare(password ?? "", user.passwordHash))) {
      throw unauthorized("Wrong email or password");
    }
    return { email: user.email, name: user.name };
  }
}
