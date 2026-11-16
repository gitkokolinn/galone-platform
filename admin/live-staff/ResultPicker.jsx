import { Check, Undo2 } from "lucide-react";
export const animals = [
  ["ကျား", "老虎", "🐯"],
  ["ဆင်", "大象", "🐘"],
  ["ငါး", "鱼", "🐟"],
  ["လိပ်", "乌龟", "🐢"],
  ["ကြက်", "公鸡", "🐓"],
  ["ပုဇွန်", "虾", "🦐"],
];

export default function ResultPicker({
  t,
  lang,
  selected,
  setSelected,
  canUse,
  busy,
  ask,
}) {
  return (
    <div className="result-picker">
      <h3>{t.choose}</h3>
      <p className="help">{t.pick}</p>
      <div className="selected-results" aria-label={t.emptySelection}>
        {[0, 1, 2].map((slot) => (
          <div key={slot}>
            <small>{slot + 1}</small>
            <strong>
              {selected[slot]
                ? animals.find((a) => a[0] === selected[slot])?.[2]
                : "—"}
            </strong>
            <span>
              {selected[slot]
                ? lang === "my"
                  ? selected[slot]
                  : animals.find((a) => a[0] === selected[slot])?.[1]
                : ""}
            </span>
          </div>
        ))}
      </div>
      <div className="animal-grid">
        {animals.map((animal) => (
          <button
            key={animal[0]}
            disabled={!canUse || selected.length === 3}
            onClick={() => setSelected((old) => [...old, animal[0]])}
          >
            <span>{animal[2]}</span>
            {animal[lang === "my" ? 0 : 1]}
          </button>
        ))}
      </div>
      <button
        className="quiet undo"
        aria-label={t.undo}
        title={t.undo}
        disabled={!selected.length || busy}
        onClick={() => setSelected((v) => v.slice(0, -1))}
      >
        <Undo2 size={16} />
        <span aria-hidden="true">ပြန်ဖျက်</span>
      </button>
      <button
        className="primary"
        disabled={!canUse || selected.length !== 3}
        onClick={() =>
          ask(
            t.result,
            "result",
            { results: [...selected] },
            selected
              .map((a) => animals.find((v) => v[0] === a)?.[2])
              .join(" → "),
          )
        }
      >
        <Check size={20} />
        {t.result}
      </button>
    </div>
  );
}
