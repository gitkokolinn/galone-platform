import { useEffect, useRef, useState } from "react";
import { Camera, Video, Square, RefreshCw, AlertTriangle } from "lucide-react";
const LIMIT = 20 * 1024 * 1024,
  MAX_MS = 300000;
const formats = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4",
  "video/webm;codecs=vp8",
  "video/webm",
];
export default function CameraRecorder({ roundId, busy, onClip, onActive }) {
  const [phase, setPhase] = useState("idle"),
    [error, setError] = useState(""),
    [elapsed, setElapsed] = useState(0),
    [limited, setLimited] = useState(false);
  const preview = useRef(null),
    stream = useRef(null),
    recorder = useRef(null),
    chunks = useRef([]),
    bytes = useRef(0),
    clock = useRef(null),
    mounted = useRef(true),
    started = useRef(0),
    discard = useRef(false),
    opening = useRef(false),
    recording = useRef(false),
    generation = useRef(0);
  function release() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (preview.current) preview.current.srcObject = null;
  }
  useEffect(() => {
    mounted.current = true;
    generation.current++;
    setPhase("idle");
    setError("");
    setElapsed(0);
    return () => {
      mounted.current = false;
      generation.current++;
      opening.current = false;
      recording.current = false;
      discard.current = true;
      clearInterval(clock.current);
      if (recorder.current?.state !== "inactive")
        try {
          recorder.current?.stop();
        } catch {}
      release();
    };
  }, [roundId]);
  useEffect(() => {
    onActive(["opening", "ready", "recording", "finishing"].includes(phase));
    return () => onActive(false);
  }, [phase, onActive]);
  async function open() {
    if (opening.current || recording.current) return;
    opening.current = true;
    const requestGeneration = generation.current;
    setError("");
    setLimited(false);
    setPhase("opening");
    discard.current = false;
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder ||
      typeof MediaRecorder.isTypeSupported !== "function"
    ) {
      setError(
        "ဒီ ဘရောက်ဇာ မှာ ကင်မရာနဲ့ တိုက်ရိုက်ရိုက်မရပါ။ Chrome / Safari အသစ်ဖြင့် ဖွင့်ပါ သို့မဟုတ် အောက်က အရန်နည်းကို သုံးပါ။",
      );
      setPhase("idle");
      opening.current = false;
      return;
    }
    try {
      if (!formats.some((type) => MediaRecorder.isTypeSupported(type)))
        throw Object.assign(new Error(), { name: "NotSupportedError" });
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280, max: 1280 },
          height: { ideal: 720, max: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
      });
      if (
        !mounted.current ||
        discard.current ||
        requestGeneration !== generation.current
      ) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      release();
      stream.current = media;
      setPhase("ready");
      if (preview.current) {
        preview.current.srcObject = media;
        await preview.current.play();
      }
      media.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (requestGeneration !== generation.current) return;
          if (recording.current) stop();
          else if (mounted.current) {
            setError("ကင်မရာ ချိတ်ဆက်မှု ပြတ်သွားပါတယ်။ ပြန်ဖွင့်ပေးပါ။");
            setPhase("idle");
            release();
          }
        };
      });
    } catch (reason) {
      if (!mounted.current || requestGeneration !== generation.current) return;
      release();
      setPhase("idle");
      setError(
        {
          NotAllowedError:
            "ကင်မရာသုံးခွင့် မရသေးပါ။ ဘရောက်ဇာ ဆက်တင်မှာ Camera ကို ခွင့်ပြု ပေးပြီး ပြန်ဖွင့်ပါ။",
          NotFoundError:
            "ကင်မရာ မတွေ့ပါ။ ကင်မရာပါသည့် စက်ဖြင့် ပြန်ဖွင့်ပေးပါ။",
          NotReadableError:
            "ကင်မရာကို အခြား app တစ်ခု သုံးနေပါတယ်။ အဲဒီ app ကို ပိတ်ပြီး ပြန်ဖွင့်ပါ။",
          NotSupportedError:
            "ဒီ ဘရောက်ဇာ မှာ ဗီဒီယိုရိုက်မရပါ။ အောက်က အရန်နည်းကို သုံးပေးပါ။",
        }[reason.name] ||
          "ကင်မရာ ဖွင့်မရပါ။ ခွင့်ပြုချက်နှင့် ကင်မရာကို ပြန်စစ်ပေးပါ။",
      );
    } finally {
      if (requestGeneration === generation.current) opening.current = false;
    }
  }
  function stop() {
    if (!recording.current) return;
    recording.current = false;
    clearInterval(clock.current);
    setPhase("finishing");
    if (recorder.current?.state !== "inactive") recorder.current.stop();
  }
  function start() {
    if (recording.current || !stream.current) return;
    try {
      const takeGeneration = generation.current;
      const mimeType = formats.find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const capture = new MediaRecorder(stream.current, {
        mimeType,
        videoBitsPerSecond: 1200000,
      });
      recorder.current = capture;
      chunks.current = [];
      bytes.current = 0;
      discard.current = false;
      started.current = Date.now();
      setElapsed(0);
      setLimited(false);
      setError("");
      capture.ondataavailable = (event) => {
        if (takeGeneration !== generation.current) return;
        if (event.data.size) {
          chunks.current.push(event.data);
          bytes.current += event.data.size;
          if (bytes.current >= 18 * 1024 * 1024 && recording.current) {
            setLimited(true);
            stop();
          }
        }
      };
      capture.onerror = () => {
        if (takeGeneration !== generation.current) return;
        discard.current = true;
        recording.current = false;
        clearInterval(clock.current);
        release();
        if (mounted.current) {
          setPhase("idle");
          setError("ရိုက်ကူးမှု ရပ်သွားပါတယ်။ ပြန်ရိုက်ပေးပါ။");
        }
        if (capture.state !== "inactive")
          try {
            capture.stop();
          } catch {}
      };
      capture.onstop = () => {
        if (takeGeneration !== generation.current) return;
        recording.current = false;
        clearInterval(clock.current);
        release();
        if (!mounted.current || discard.current) return;
        const actualType = capture.mimeType || mimeType,
          blob = new Blob(chunks.current, { type: actualType });
        chunks.current = [];
        if (blob.size < 32 || blob.size > LIMIT) {
          setPhase("idle");
          setError(
            blob.size > LIMIT
              ? "ဗီဒီယို 20 မီဂါဘိုက် ကျော်သွားပါတယ်။ ပိုတိုအောင် ပြန်ရိုက်ပေးပါ။"
              : "ဗီဒီယို မရလိုက်ပါ။ ပြန်ရိုက်ပေးပါ။",
          );
          return;
        }
        const extension = actualType.startsWith("video/mp4") ? "mp4" : "webm";
        onClip(
          new File([blob], `camera-round-${roundId}.${extension}`, {
            type: actualType,
          }),
        );
        setPhase("captured");
      };
      capture.start(1000);
      onClip(null);
      recording.current = true;
      setPhase("recording");
      clock.current = setInterval(() => {
        if (takeGeneration !== generation.current) return;
        const ms = Date.now() - started.current;
        setElapsed(Math.floor(ms / 1000));
        if (ms >= MAX_MS) {
          setLimited(true);
          stop();
        }
      }, 250);
    } catch {
      release();
      setPhase("idle");
      setError("ဗီဒီယိုရိုက်ကူးမှု စမရပါ။ ကင်မရာကို ပြန်ဖွင့်ပြီး ထပ်စမ်းပါ။");
    }
  }
  return (
    <section
      className="camera-recorder"
      aria-label="ကင်မရာဖြင့် ဗီဒီယိုရိုက်ရန်"
    >
      {error && (
        <div className="camera-error" role="alert">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}
      <video
        ref={preview}
        autoPlay
        muted
        playsInline
        className={
          ["ready", "recording", "opening", "finishing"].includes(phase)
            ? "camera-preview"
            : "camera-preview hidden"
        }
        aria-label="ကင်မရာမြင်ကွင်း"
      />
      {phase === "recording" && (
        <p className="recording-status" role="status">
          <span />
          ရိုက်နေပါသည် · {String(Math.floor(elapsed / 60)).padStart(2, "0")}:
          {String(elapsed % 60).padStart(2, "0")}
        </p>
      )}
      {["idle", "captured"].includes(phase) && (
        <button className="primary camera-open" disabled={busy} onClick={open}>
          {phase === "captured" ? (
            <RefreshCw size={19} />
          ) : (
            <Camera size={20} />
          )}{" "}
          {phase === "captured" ? "ထပ်ရိုက်မည်" : "ကင်မရာဖွင့်မည်"}
        </button>
      )}
      {phase === "opening" && (
        <p className="help" role="status">
          ကင်မရာဖွင့်နေပါသည်… ခွင့်ပြုချက်တောင်းလျှင် ခွင့်ပြု ပေးပါ။
        </p>
      )}
      {phase === "ready" && (
        <>
          <p className="help">အံစောင်းနေရာကို မြင်သာအောင် ချိန်ပြီး ရိုက်ပါ။</p>
          <button
            className="primary camera-start"
            disabled={busy}
            onClick={start}
          >
            <Video size={20} />
            ရိုက်မည်
          </button>
          <button
            className="quiet"
            onClick={() => {
              release();
              setPhase("idle");
            }}
          >
            ကင်မရာပိတ်မည်
          </button>
        </>
      )}
      {phase === "recording" && (
        <button className="camera-stop" onClick={stop}>
          <Square size={20} />
          ရပ်ပြီး ပြန်ကြည့်မည်
        </button>
      )}
      {phase === "finishing" && (
        <p className="help" role="status">
          ရိုက်ထားသော ဗီဒီယိုကို ပြင်ဆင်နေပါသည်…
        </p>
      )}
      {limited && phase === "captured" && (
        <p className="help">
          ကန့်သတ်ချက် ပြည့်လို့ ရိုက်ကူးမှု ရပ်ထားပါတယ်။ ပြန်ကြည့်ပြီး
          ပို့နိုင်ပါတယ်။
        </p>
      )}
      <p className="camera-help">
        ကင်မရာဗီဒီယိုသာ ရိုက်ပါမည်။ အများဆုံး 5 မိနစ် / 20 မီဂါဘိုက်။ မပို့ခင်
        ပြန်ကြည့်စစ်နိုင်ပါတယ်။
      </p>
    </section>
  );
}
