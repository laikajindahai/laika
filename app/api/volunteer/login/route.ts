import { checkVolunteerLogin } from "@/lib/accounts";
import { login } from "@/lib/server/login";

// Volunteer login: the phone and PIN are checked here on the server against the hashed PIN.
export async function POST(request: Request) {
  return login(request, "volunteer", (data, b) =>
    typeof b.phone === "string" && typeof b.pin === "string" && b.pin.length <= 20 ? checkVolunteerLogin(data, b.phone, b.pin) : Promise.resolve(null),
  );
}
