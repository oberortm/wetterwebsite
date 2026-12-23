// Kleines Fenster mit Infos, das beim Drücken auf ein Symbol aufgeht
const FABRIC_INFO = {
  cotton: "Weich und luftdurchlässig. Nimmt Schweiß gut auf, trocknet aber langsam und wärmt nass kaum.",
  linen: "Kühlt angenehm und trocknet schnell. Ideal an heißen Tagen, knittert aber leicht.",
  wool: "Wärmt auch dann noch, wenn sie etwas feucht ist, und nimmt kaum Gerüche an.",
  fleece: "Leicht, warm und schnell trocken. Hält Wind kaum ab, bei Wind gehört eine Jacke darüber.",
  yarn: "Die Maschen halten warme Luft fest. Wind geht aber leicht durch.",
  feathers: "Sehr warm und dabei leicht. Nass wärmen Daunen kaum, bei Regen brauchst du etwas Dichtes darüber.",
};
const AIR_INFO = {
  carbon_monoxide: "Geruchloses Gas aus unvollständiger Verbrennung, zum Beispiel in Motoren und Öfen.",
  nitrogen_dioxide: "Entsteht beim Verbrennen, in Städten vor allem im Verkehr. Reizt die Atemwege.",
  ozone: "Bildet sich bei starker Sonne aus anderen Abgasen. Darum ist es an Sommernachmittagen am höchsten.",
  pm10: "Teilchen bis 10 Mikrometer, etwa Staub, Abrieb und Pollenstücke.",
  pm2_5: "Teilchen bis 2.5 Mikrometer, zum Beispiel aus Heizungen und Verkehr. Sie gelangen tief in die Lunge.",
  sulphur_dioxide: "Entsteht beim Verbrennen von Kohle und Öl und bei Vulkanausbrüchen. Reizt die Atemwege.",
};

// Macht aus einem Symbol einen Knopf. Jede Zeile von lines wird ein Absatz im Fenster.
const info = (title, lines, content, name = "") =>
  `<button type="button" class="info ${name}" data-title="${esc(title)}" data-lines="${esc(lines.filter(Boolean).join("\n"))}">${content}</button>`;

const popup = document.createElement("div");
popup.className = "popup";
popup.id = "popup";
popup.popover = "auto";
popup.tabIndex = -1;
popup.setAttribute("role", "dialog");
popup.setAttribute("aria-labelledby", "popup-title");
document.body.append(popup);

let popupButton;
let openedAt;
function openPopup(button) {
  popupButton = button;
  const title = document.createElement("b");
  title.id = "popup-title";
  title.textContent = button.dataset.title;
  const lines = button.dataset.lines.split("\n").map((text) => {
    const p = document.createElement("p");
    p.textContent = text;
    return p;
  });
  popup.replaceChildren(title, ...lines);
  popup.showPopover();
  const at = (button.querySelector(".icon, .bar") || button).getBoundingClientRect();
  openedAt = at.left;
  const gap = 10;
  const { offsetWidth: width, offsetHeight: height } = popup;
  const screen = document.documentElement.clientWidth;
  const above = at.bottom + gap + height > innerHeight - 80 && at.top - gap - height > 0;
  popup.style.left = `${Math.max(12, Math.min(screen - width - 12, at.left + at.width / 2 - width / 2))}px`;
  popup.style.top = `${scrollY + (above ? at.top - gap - height : at.bottom + gap)}px`;
  popup.focus({ preventScroll: true });
}

// Ein zweiter Druck auf dasselbe Symbol schließt das Fenster nur. Der Browser schließt es schon vor dem Klick.
let closing;
addEventListener("pointerdown", (e) => {
  closing = popup.matches(":popover-open") && e.target.closest?.(".info") === popupButton ? popupButton : null;
}, true);
addEventListener("click", (e) => {
  const button = e.target.closest(".info");
  if (button && button !== closing) openPopup(button);
  closing = null;
});
addEventListener("hashchange", () => popup.hidePopover());
// Wird eine Liste seitlich verschoben, passt die Position nicht mehr.
addEventListener("scroll", (e) => {
  if (e.target === document || !popup.matches(":popover-open")) return;
  const now = (popupButton.querySelector(".icon, .bar") || popupButton).getBoundingClientRect().left;
  if (Math.abs(now - openedAt) > 4) popup.hidePopover();
}, true);
