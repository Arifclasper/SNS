/**
 * Courier selector limited to the companies managed in Admin → Settings.
 * There is no free-text "Other" field; a courier saved on an older order that
 * is no longer in the managed list is appended so it can still be kept.
 *
 * The tracking input lives beside this picker in the parent form, so tracking
 * stays visible at all times and is only required when a courier is selected
 * (enforced by the server action).
 */
export function CourierPicker({
  initialCourier,
  couriers,
  name = "courier_choice",
}: {
  initialCourier: string | null;
  couriers: string[];
  name?: string;
}) {
  const options: string[] = [];
  const seen = new Set<string>();

  for (const courier of couriers) {
    const clean = courier.replace(/\s+/g, " ").trim();
    if (!clean || clean.toLowerCase() === "other") continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    options.push(clean);
  }

  const initial = (initialCourier ?? "").replace(/\s+/g, " ").trim();
  let selected = "";
  if (initial && initial.toLowerCase() !== "other") {
    const known = options.find(
      (option) => option.toLowerCase() === initial.toLowerCase(),
    );
    if (known) {
      selected = known;
    } else {
      options.push(initial);
      selected = initial;
    }
  }

  return (
    <div>
      <label htmlFor={`courier_select_${name}`} className="label">
        Courier
      </label>
      <select
        id={`courier_select_${name}`}
        name={name}
        defaultValue={selected}
        className="input"
      >
        <option value="">Not assigned</option>
        {options.map((courier) => (
          <option key={courier} value={courier}>
            {courier}
          </option>
        ))}
      </select>
      <p className="mt-1 text-[11px] text-muted">
        Companies are managed in Admin → Settings.
      </p>
    </div>
  );
}
