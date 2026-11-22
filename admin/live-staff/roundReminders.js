// Read persisted server timestamps. Only the current overdue interval rings; never replay a backlog.
export function roundReminder(drawing, now) {
  if (
    !drawing ||
    drawing.status !== "closed" ||
    drawing.resultOne !== "none" ||
    drawing.result_publish_at ||
    drawing.game_paused ||
    drawing.operation === "break"
  )
    return null;
  const drawingStarted = !!drawing.draw_started_at,
    anchor = Date.parse(
      drawingStarted ? drawing.draw_started_at : drawing.closed_at,
    ),
    period = drawingStarted ? 20000 : 10000;
  if (!Number.isFinite(anchor) || now < anchor + period) return null;
  const bucket = Math.floor((now - anchor) / period),
    kind = drawingStarted ? "result" : "draw";
  return {
    kind,
    bucket,
    key: `${drawing.id}:${kind}:${bucket}`,
    seconds: Math.floor((now - anchor) / 1000),
  };
}
