import { checkNgoLogin } from "@/lib/accounts";
import { login } from "@/lib/server/login";

// Organization login: the email and password are checked here on the server against the hashed password.
export async function POST(request: Request) {
  return login(request, "ngo", (data, b) =>
    typeof b.email === "string" && typeof b.password === "string" && b.password.length <= 200 ? checkNgoLogin(data, b.email, b.password) : Promise.resolve(null),
  );
}
