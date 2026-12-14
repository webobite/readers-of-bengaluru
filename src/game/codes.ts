// What a typed code looks like, without asking the server (no imports, so tests can load it).

/**
 * The six-digit code from a sign-in email, typed into the invite box (which adds the BLR- prefix).
 * Invite codes mix letters and digits and never use 0 or 1 (gen_invite_code in supabase/schema.sql),
 * so a code of six digits is almost always a sign-in code. Only used once the server says the code
 * doesn't exist, so a real all-digit invite still works.
 */
export function looksLikeSignInCode(code: string): boolean {
  return /^(BLR-)?\d{6}$/.test(code.trim().toUpperCase())
}
