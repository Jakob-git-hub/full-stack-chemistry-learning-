import Dialog from "../kit/Dialog";

/** Rückfrage vor dem Löschen: Das lässt sich nicht zurückholen. */
export default function ConfirmDelete({ noun = "Lektion", lesson, busy, onCancel, onConfirm }) {
  return (
    <Dialog open={Boolean(lesson)} onClose={onCancel} labelledBy="delete-title" className="max-w-md p-6 sm:p-8">
      <h2 id="delete-title" className="title">{noun} löschen?</h2>
      <p className="mt-2 text-lead text-mute">„{lesson?.title || `Unbenannte ${noun}`}“ ist dann weg. Das lässt sich nicht rückgängig machen.</p>
      <div className="mt-8 grid gap-2 sm:grid-cols-2">
        <button type="button" className="btn btn-danger" disabled={busy} onClick={onConfirm}>
          {noun} löschen
        </button>
        <button type="button" data-autofocus className="btn-quiet sm:order-first" onClick={onCancel}>
          Abbrechen
        </button>
      </div>
    </Dialog>
  );
}
