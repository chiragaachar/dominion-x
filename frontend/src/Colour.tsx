import {
  useLayoutEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Check, Plus } from "lucide-react";

const swatches = [
  "ffffff e0e0e0 bdbdbd 9e9e9e 808080 616161 424242 303030 171717 000000",
  "ef4444 ff8a21 ffd027 7cb342 00b890 00bcd4 3684fc 5654db 9c45df e50077",
  "ffcccc ffdfbc fff5bc e1f4be bceee0 b6f3fa bcdcff d1ccff eac9ff f9c5dd",
  "ffa6a6 ffc48d ffe684 ccea92 84e3c9 82e6f6 90c4ff aea6ff d69fff fa92bf",
  "fc7777 ffa755 ffda58 a8d46a 50cda6 46cfed 5fa7fd 847cf9 bc77ec f34e97",
  "d32929 e66f08 e4b100 5c951e 009977 0094ac 1367dc 4234bd 8121bf c20064",
  "a31b1b b44e07 b78400 417316 006652 007285 0a49a9 302790 611794 93034b",
  "6f0e0e 803405 7e5e00 2c4f0c 004836 004c59 093378 221b63 430f66 660034",
].flatMap((row) => row.split(" ").map((x) => "#" + x));
type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange"
> & {
  value: string;
  onChange: (event: { target: { value: string } }) => void;
  alpha?: number;
  setAlpha?: (v: number) => void;
};
export function Colour({ alpha, setAlpha, value, onChange, ...attrs }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<Element | null>(null);
  const [hex, setHex] = useState(value);
  const [recent, remember] = useState<string[]>([]);
  useLayoutEffect(() => {
    if (!host) return;
    const el = panel.current!,
      anchor = ref.current!;
    // Use the top layer so a dragged dialog or a scrolling strip never clips the palette.
    el.showPopover?.();
    function place() {
      const b = anchor.getBoundingClientRect();
      const x = Math.min(innerWidth - el.offsetWidth - 6, b.left - 6);
      const y =
        b.bottom + el.offsetHeight + 8 < innerHeight
          ? b.bottom + 5
          : b.top - el.offsetHeight - 5;
      el.style.left = Math.max(6, x) + "px";
      el.style.top = Math.max(6, y) + "px";
    }
    place();
    function outside(e: Event) {
      if (!el.contains(e.target as Node) && e.target !== anchor) setHost(null);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setHost(null);
        anchor.focus();
      }
    }
    window.addEventListener("pointerdown", outside, true);
    window.addEventListener("keydown", key, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [host]);
  function pick(c: string) {
    setHex(c);
    if (/^#[0-9a-f]{6}$/i.test(c)) onChange({ target: { value: c } });
  }
  function save(c: string) {
    if (/^#[0-9a-f]{6}$/i.test(c)) {
      pick(c);
      remember((prev) => [c, ...prev.filter((v) => v !== c)].slice(0, 6));
    }
  }
  const button = (c: string) => (
    <button
      key={c}
      type="button"
      title={c}
      aria-label={"Use " + c}
      aria-pressed={value === c}
      style={{ backgroundColor: c }}
      onClick={() => pick(c)}
    >
      {value === c && <Check />}
    </button>
  );
  return (
    <>
      <input
        {...attrs}
        ref={ref}
        type="color"
        className="dxColour"
        value={value}
        onChange={onChange}
        data-open={!!host}
        aria-haspopup="dialog"
        onClick={(e) => {
          e.preventDefault();
          setHex(value);
          setHost(
            host
              ? null
              : (e.currentTarget.closest("dialog,.terminal") ?? document.body),
          );
        }}
      />
      {host &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label="Colour palette"
            popover="manual"
            className="dxPalette"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="dxSwatches">{swatches.map(button)}</div>
            <div className="dxCustom">
              <input
                aria-label="Custom colour"
                type="color"
                value={value}
                onChange={(e) => pick(e.target.value)}
              />
              <input
                aria-label="Hex colour"
                spellCheck={false}
                maxLength={7}
                value={hex}
                aria-invalid={!/^#[0-9a-f]{6}$/i.test(hex)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    save(hex);
                  }
                }}
                onChange={(e) =>
                  pick("#" + e.target.value.replace(/^#/, "").slice(0, 6))
                }
              />
              <button
                type="button"
                title="Add custom colour"
                disabled={!/^#[0-9a-f]{6}$/i.test(hex)}
                onClick={() => save(hex)}
              >
                <Plus />
              </button>
              <button
                type="button"
                title="Done"
                onClick={() => {
                  setHost(null);
                  ref.current?.focus();
                }}
              >
                Done
              </button>
            </div>
            {recent.length > 0 && (
              <div className="dxSwatches">{recent.map(button)}</div>
            )}
            {setAlpha && (
              <div className="dxAlpha">
                <span>Opacity</span>
                <output>{alpha ?? 100}%</output>
                <input
                  aria-label="Colour opacity"
                  type="range"
                  min={0}
                  max={100}
                  value={alpha ?? 100}
                  onChange={(e) => setAlpha(+e.target.value)}
                  style={{
                    backgroundImage:
                      "linear-gradient(to right,transparent," + value + ")",
                  }}
                />
              </div>
            )}
          </div>,
          host,
        )}
    </>
  );
}
