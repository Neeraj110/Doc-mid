import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { authenticateGoogleProfile } from "../modules/auth/authService.js";

let configured = false;

export function isGoogleAuthConfigured(): boolean {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return Boolean(
    clientId &&
      clientSecret &&
      clientId !== "your_google_client_id" &&
      clientSecret !== "your_google_client_secret"
  );
}

export function configurePassport(): void {
  if (configured) return;

  if (!isGoogleAuthConfigured()) {
    console.warn(
      "[Auth] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured; Google OAuth disabled."
    );
    configured = true;
    return;
  }

  const clientID = process.env.GOOGLE_CLIENT_ID as string;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET as string;
  const callbackURL =
    process.env.GOOGLE_CALLBACK_URL ||
    "http://localhost:5000/api/v1/auth/google/callback";

  passport.use(
    new GoogleStrategy(
      {
        clientID,
        clientSecret,
        callbackURL,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const primaryEmail = profile.emails?.[0];
          const email = primaryEmail?.value?.trim().toLowerCase();

          if (!email) {
            return done(
              new Error("Google account did not provide an email address.")
            );
          }

          if (primaryEmail?.verified === false) {
            return done(
              new Error("Google email address is not verified.")
            );
          }

          const displayName =
            profile.displayName?.trim() ||
            [profile.name?.givenName, profile.name?.familyName]
              .filter(Boolean)
              .join(" ")
              .trim() ||
            email.split("@")[0];

          const avatarUrl = profile.photos?.[0]?.value;

          const user = await authenticateGoogleProfile({
            googleId: profile.id,
            email,
            name: displayName,
            avatarUrl,
          });

          return done(null, user);
        } catch (error) {
          return done(error as Error);
        }
      }
    )
  );

  configured = true;
}
