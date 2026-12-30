import { useId, useState } from "react";
import Icon from "./Icon";

/** Feld mit sichtbarem Namen darüber. as: input, select oder textarea. */
export function Field({ label, hint, as: Tag = "input", className = "", children, ...props }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      <Tag id={id} className="field" aria-describedby={hint ? `${id}-hint` : undefined} {...props}>
        {children}
      </Tag>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-caption text-mute">{hint}</p>}
    </div>
  );
}

/** Passwort, das sich zeigen lässt: Wer sieht, was er tippt, muss es nicht zweimal tippen. */
export function PasswordField({ label, hint, className = "", ...props }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          className="field !pr-14"
          autoCapitalize="none"
          spellCheck={false}
          aria-describedby={hint ? `${id}-hint` : undefined}
          {...props}
        />
        <button
          type="button"
          className="btn-quiet absolute right-0.5 top-1/2 -translate-y-1/2"
          aria-label={shown ? "Eingabe verbergen" : "Eingabe anzeigen"}
          onClick={() => setShown((on) => !on)}
        >
          <Icon name={shown ? "eye-off" : "eye"} />
        </button>
      </div>
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-caption text-mute">{hint}</p>}
    </div>
  );
}

/** Was schiefging, direkt über dem Knopf, der es ausgelöst hat. */
export function FormError({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex gap-2.5 font-[600] text-bad">
      <Icon name="alert" className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** Eine von wenigen Möglichkeiten, alle sichtbar. bare lässt den Namen nur vorlesen. */
export function Segments({ label, bare = false, options, value, onChange }) {
  const id = useId();
  return (
    <div>
      <p id={id} className={bare ? "sr-only" : "label"}>{label}</p>
      <div role="group" aria-labelledby={id} className="recess flex rounded-[16px] p-1">
        {options.map(([key, text]) => (
          <button key={key} type="button" className="tab grow !px-3" aria-pressed={value === key} onClick={() => onChange(key)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
