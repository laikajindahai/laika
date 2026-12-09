// Names of the environment variables the app needs. Never values.
export const REQUIRED_ENV = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"] as const;

export function missingEnv(): string[] {
  return REQUIRED_ENV.filter((n) => !process.env[n]);
}
