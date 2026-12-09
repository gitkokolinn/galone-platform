// Registration membership retains its selected dates. Financial columns use a
// valid report window through the observation time, capped at the API's 366 days.
export function cohortPlayerFilters(
  filters,
  observedAt = new Date().toISOString(),
) {
  const time = Date.parse(observedAt);
  if (!Number.isFinite(time)) throw Error("စာရင်းစစ်ဆေးချိန်ကို ပြန်ဖတ်ပေးပါ။");
  const to = new Date(time + 390 * 60000).toISOString().slice(0, 10);
  const earliest = new Date(Date.parse(to) - 365 * 86400000)
    .toISOString()
    .slice(0, 10);
  return {
    from: filters.from < earliest ? earliest : filters.from,
    to,
    as_of: observedAt,
    registered_from: filters.from,
    registered_to: filters.to,
  };
}
