import { type ReactNode, useEffect, useRef, useState } from "react";
import { play } from "../lib/sounds";

/** A dialog that's open for as long as it's on the page. */
export function Modal({ title, onClose, wide = false, children }: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    play("open");
    return () => {
      element.close();
      play("close");
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className={`taped ${wide ? "wide" : ""}`}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
      // Only the dimmed area around the card is the dialog itself
      onClick={(event) => event.target === dialog.current && onClose()}
    >
      <div className="modal paper">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/** Asks for a second tap before removing anything. */
export function RemoveButton({ onRemove, label = "Remove" }: { onRemove: () => void; label?: string }) {
  const [asked, setAsked] = useState(false);
  return (
    <button type="button" className="link remove" onBlur={() => setAsked(false)} onClick={() => (asked ? onRemove() : setAsked(true))}>
      {asked ? "Tap again to remove" : label}
    </button>
  );
}
