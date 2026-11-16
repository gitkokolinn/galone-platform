import ffmpeg from "ffmpeg-static";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertTestingReplay,
  MAX_REPLAY_BYTES,
  mp4DurationMs,
  replayError,
} from "./tiltedVideo.js";
let converting = false;
// Only authenticated test staff may call this bounded, local-file-only converter.
export async function normalizeCameraRecording(buffer, mime) {
  assertTestingReplay();
  if (
    !Buffer.isBuffer(buffer) ||
    buffer.length < 32 ||
    buffer.length > MAX_REPLAY_BYTES
  )
    throw replayError("ဗီဒီယိုကို 20 MB အတွင်း ရိုက်ပို့ပေးပါ။", 400);
  const webm = buffer.readUInt32BE(0) === 0x1a45dfa3,
    mp4 = buffer.toString("ascii", 4, 8) === "ftyp";
  if (!["video/webm", "video/mp4"].includes(mime) || (!webm && !mp4))
    throw replayError("ကင်မရာဗီဒီယိုကို ဖတ်မရပါ။ ပြန်ရိုက်ပေးပါ။", 400);
  if (converting)
    throw replayError("ဗီဒီယိုတစ်ခု ပြင်ဆင်နေပါတယ်။ ခဏနေမှ ထပ်ပို့ပေးပါ။", 429);
  converting = true;
  let directory;
  try {
    directory = await mkdtemp(join(tmpdir(), "galone-camera-"));
    const input = join(directory, webm ? "capture.webm" : "capture.mp4"),
      output = join(directory, "ready.mp4");
    await writeFile(input, buffer, { mode: 0o600 });
    const args = [
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-max_alloc",
      "67108864",
      "-threads",
      "1",
      "-protocol_whitelist",
      "file",
      "-f",
      webm ? "matroska" : "mov",
      ...(mp4 ? ["-enable_drefs", "0"] : []),
      "-i",
      input,
      "-map",
      "0:v:0",
      "-an",
      "-sn",
      "-dn",
      "-t",
      "301",
      "-vf",
      "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=24",
      "-filter_threads",
      "1",
      "-c:v",
      "libx264",
      "-threads",
      "1",
      "-preset",
      "veryfast",
      "-profile:v",
      "baseline",
      "-level",
      "3.1",
      "-pix_fmt",
      "yuv420p",
      "-crf",
      "24",
      "-maxrate",
      "480k",
      "-bufsize",
      "960k",
      "-map_metadata",
      "-1",
      "-movflags",
      "+faststart",
      "-y",
      output,
    ];
    await new Promise((resolve, reject) => {
      const child = spawn(ffmpeg, args, {
        stdio: ["ignore", "ignore", "pipe"],
        windowsHide: true,
      });
      let timedOut = false;
      // Never expose decoder diagnostics or file paths in responses/logs.
      child.stderr.resume();
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill("SIGKILL");
      }, 90000);
      child.once("error", () => {
        clearTimeout(timer);
        reject(
          replayError(
            "ဗီဒီယိုပြင်ဆင်ခြင်းကို စတင်မရပါ။ ခဏနေမှ ထပ်ပို့ပေးပါ။",
            503,
          ),
        );
      });
      child.once("close", (code) => {
        clearTimeout(timer);
        code === 0
          ? resolve()
          : reject(
              replayError(
                timedOut
                  ? "ဗီဒီယိုပြင်ဆင်ချိန် ကြာနေပါတယ်။ ပိုတိုအောင် ပြန်ရိုက်ပေးပါ။"
                  : "ဗီဒီယိုကို ဖတ်မရပါ။ ကင်မရာကနေ ပြန်ရိုက်ပေးပါ။",
                400,
              ),
            );
      });
    });
    const ready = await readFile(output);
    mp4DurationMs(ready);
    return ready;
  } finally {
    if (directory) await rm(directory, { recursive: true, force: true });
    converting = false;
  }
}
