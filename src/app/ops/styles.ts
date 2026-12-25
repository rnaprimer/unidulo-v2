// The console's button and input styles, as plain class names. They live in this
// ordinary file, not in ui.tsx, because ui.tsx is browser code: the server can't
// read a plain value exported from a browser file, and would print an error in
// its place.
export const opsButton =
  "rounded-[3px] bg-charcoal px-4 py-2.5 text-sm font-medium text-white hover:bg-charcoal-hover disabled:cursor-not-allowed disabled:opacity-60";
export const opsQuietButton =
  "rounded-[3px] border border-charcoal px-4 py-2.5 text-sm font-medium hover:bg-band disabled:opacity-60";
export const opsInput =
  "block w-full rounded-[3px] border border-edge bg-white px-3 py-2.5 text-base text-charcoal";
