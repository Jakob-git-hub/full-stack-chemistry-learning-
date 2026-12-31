// ---------------------------------------------------------------------------
// Übersetzt der Browser die Seite, tauscht er Textknoten aus, die React noch
// kennt. Beim nächsten Umbau findet React sie nicht wieder, und die ganze App
// stürzt ab. Hier wird daraus ein Schritt, der einfach entfällt.
// ---------------------------------------------------------------------------
if (typeof Node === "function" && !Node.prototype.chemvibeGuarded) {
  const { removeChild, insertBefore } = Node.prototype;
  Object.defineProperty(Node.prototype, "chemvibeGuarded", { value: true });

  Node.prototype.removeChild = function guardedRemove(child) {
    return child && child.parentNode !== this ? child : removeChild.call(this, child);
  };
  Node.prototype.insertBefore = function guardedInsert(node, before) {
    return insertBefore.call(this, node, before && before.parentNode !== this ? null : before);
  };
}
