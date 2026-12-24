/** The errors without these fields' own: a problem stops showing once its field changes, and Save checks them all again. */
export function withoutErrors<E extends object>(errors: E, ...fields: PropertyKey[]): E {
  if (!fields.some((field) => field in errors)) return errors;
  return Object.fromEntries(Object.entries(errors).filter(([field]) => !fields.includes(field))) as E;
}
