type SupplierInput = {
  name?: unknown;
  contactName?: unknown;
  email?: unknown;
  phone?: unknown;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateSupplierInput(body: unknown) {
  const errors: string[] = [];
  const input = (body ?? {}) as SupplierInput;
  const asTrimmedString = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  const name = asTrimmedString(input.name);
  if (!name) errors.push("Name is required.");
  else if (name.length > 120) errors.push("Name must be 120 characters or fewer.");

  const contactName = asTrimmedString(input.contactName);
  if (contactName.length > 120) errors.push("Contact name must be 120 characters or fewer.");

  const email = asTrimmedString(input.email);
  if (email) {
    if (email.length > 200) errors.push("Email must be 200 characters or fewer.");
    else if (!EMAIL_PATTERN.test(email)) errors.push("Email address does not look valid.");
  }

  const phone = asTrimmedString(input.phone);
  if (phone.length > 40) errors.push("Phone must be 40 characters or fewer.");

  return {
    errors,
    data: {
      name,
      contactName: contactName || null,
      email: email || null,
      phone: phone || null,
    },
  };
}
