import { z } from "zod";

const PHONE = /^\+?[\d\s-]{8,15}$/;

export const orgSchema = z
  .object({
    name: z.string().trim().min(2, "Enter the organization name"),
    type: z.enum(["NGO", "vet_hospital", "wildlife", "gaushala", "municipality", "snake_handler"], {
      message: "Pick a type",
    }),
    registrationNumber: z.string().trim().min(3, "Enter the registration number"),
    contactPerson: z.string().trim().min(2, "Enter a contact person"),
    phone: z.string().trim().regex(PHONE, "Enter a valid phone number"),
    email: z.email("Enter a valid email"),
    address: z.string().trim().min(5, "Enter the address"),
    serviceArea: z.string().trim().min(2, "Enter a city or pin codes"),
    species: z.array(z.string()).min(1, "Pick at least one species"),
    kennels: z.string().trim().regex(/^\d{1,4}$/, "Enter a whole number"),
    open24x7: z.boolean({ message: "Choose yes or no" }),
    password: z.string().min(8, "Use at least 8 characters"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const volunteerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  phone: z.string().trim().regex(PHONE, "Enter a valid phone number"),
  area: z.string().trim().min(2, "Enter your area or pin code"),
  skills: z.array(z.string()).min(1, "Pick at least one skill"),
  vehicle: z.enum(["none", "bike", "car", "van"], { message: "Pick a vehicle" }),
  days: z.array(z.string()).min(1, "Pick at least one day"),
  from: z.string().regex(/^\d{2}:\d{2}$/, "Pick a start time"),
  to: z.string().regex(/^\d{2}:\d{2}$/, "Pick an end time"),
  languages: z.array(z.string()).min(1, "Pick at least one language"),
});

// First error message per field, for showing next to each input.
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
